// Data access layer. Pages never call fetch() themselves; they call the
// functions below, which return Promises with plain objects.
//
// Two interchangeable sources give the same shapes:
//   "api"  -> REST endpoints under ./api/ (the mock server in mock-api.js
//             during `npm run dev`, or a real backend with the same contract)
//   "json" -> the static sample file assets/static/data/data.json
//
// Default is "auto": ask the API first, and if it is not there (for example on
// static hosting such as GitHub Pages) use data.json instead.
// A build can change the default with the VITE_DATA_SOURCE environment variable.
// The Netlify build sets it to "json" (see netlify.toml): a static host has no API,
// so there is no point in asking it first.
// Force a source with ?source=api, ?source=json or ?source=auto in the URL;
// the choice is kept for the rest of the browser session.

const JSON_URL = 'assets/static/data/data.json'
const API_BASE = 'api'
const SOURCES = ['auto', 'api', 'json']
const SOURCE_KEY = 'acme:data-source'
// Vite replaces import.meta.env.VITE_* with its value at build time.
const DEFAULT_SOURCE = SOURCES.includes(import.meta.env.VITE_DATA_SOURCE) ? import.meta.env.VITE_DATA_SOURCE : 'auto'

export const SOURCE_LABELS = { api: 'API', json: 'data.json' }

export class ApiError extends Error {
    constructor(message, status = 0) {
        super(message)
        this.name = 'ApiError'
        this.status = status
    }
}

function preferredSource() {
    const fromUrl = new URLSearchParams(window.location.search).get('source')
    if (SOURCES.includes(fromUrl)) {
        sessionStorage.setItem(SOURCE_KEY, fromUrl)
        return fromUrl
    }
    const saved = sessionStorage.getItem(SOURCE_KEY)
    return SOURCES.includes(saved) ? saved : DEFAULT_SOURCE
}

async function fetchJson(url, options = {}) {
    let response
    try {
        response = await fetch(url, {
            ...options,
            headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
        })
    } catch {
        throw new ApiError(`Network error while loading ${url}`)
    }
    // Static hosts often answer unknown paths with an HTML page, so check the type.
    if (!(response.headers.get('content-type') || '').includes('application/json')) {
        throw new ApiError(`${url} did not return JSON (HTTP ${response.status})`, response.status)
    }
    const body = await response.json()
    if (!response.ok) throw new ApiError(body.error || `Request failed (HTTP ${response.status})`, response.status)
    return body
}

// ---- which source? (decided once per page load) ----------------------------------
let sourcePromise = null
export function getDataSource() {
    if (!sourcePromise) {
        const preferred = preferredSource()
        if (preferred !== 'auto') {
            sourcePromise = Promise.resolve(preferred)
        } else {
            // Probe with a real request and keep its answer for getStore().
            const probe = fetchJson(`${API_BASE}/store`)
            apiCache.set('/store', probe)
            probe.catch(() => apiCache.delete('/store'))
            sourcePromise = probe.then(() => 'api', () => 'json')
        }
    }
    return sourcePromise
}

// ---- "json" source: load the file once, answer every call from memory -----------
let dbPromise = null
function loadDb() {
    if (!dbPromise) {
        dbPromise = fetchJson(JSON_URL).catch((err) => {
            dbPromise = null // allow a retry
            throw err
        })
    }
    return dbPromise
}

// ---- "api" source: small in-memory cache so several widgets can ask for the same list
const apiCache = new Map()
function apiGet(path) {
    if (!apiCache.has(path)) {
        const request = fetchJson(API_BASE + path).catch((err) => {
            apiCache.delete(path)
            throw err
        })
        apiCache.set(path, request)
    }
    return apiCache.get(path)
}

/** GET `path` from the API, or compute the same answer from data.json. */
async function get(path, fromJson) {
    const source = await getDataSource()
    return source === 'api' ? apiGet(path) : fromJson(await loadDb())
}

// ---- public API ------------------------------------------------------------------

/** { store, user, meta } — store settings, signed-in user, data set info. */
export const getStore = () => get('/store', (db) => ({ store: db.store, user: db.user, meta: db.meta }))
export const getNotifications = () => get('/notifications', (db) => db.notifications)
export const getProducts = () => get('/products', (db) => db.products)
export const getCustomers = () => get('/customers', (db) => db.customers)
export const getOrders = () => get('/orders', (db) => db.orders)

export const getOrder = (id) =>
    get(`/orders/${encodeURIComponent(id)}`, (db) => {
        const order = db.orders.find((o) => o.id === id)
        if (!order) throw new ApiError(`Order ${id} not found`, 404)
        return order
    })

/**
 * Change an order's status. Returns the updated order.
 * With data.json the change lives in memory until the page reloads.
 */
export async function updateOrderStatus(id, status) {
    const source = await getDataSource()
    if (source === 'api') {
        const updated = await fetchJson(`${API_BASE}/orders/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ status }),
        })
        apiCache.delete('/orders') // the cached list is now out of date
        return updated
    }
    const db = await loadDb()
    const order = db.orders.find((o) => o.id === id)
    if (!order) throw new ApiError(`Order ${id} not found`, 404)
    order.status = status
    return { ...order }
}

/** Everything most pages need, loaded in parallel, plus lookup maps by id. */
export async function loadStoreData() {
    const [{ store, user, meta }, orders, products, customers] = await Promise.all([
        getStore(),
        getOrders(),
        getProducts(),
        getCustomers(),
    ])
    return {
        store,
        user,
        meta,
        orders,
        products,
        customers,
        productsById: new Map(products.map((p) => [p.id, p])),
        customersById: new Map(customers.map((c) => [c.id, c])),
        source: await getDataSource(),
    }
}
