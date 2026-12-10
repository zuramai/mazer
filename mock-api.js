// A small mock REST API for the dev server (`npm run dev`) and `npm run preview`.
//
// It serves the same records as src/assets/static/data/data.json, but through
// real HTTP endpoints, so the front end is written against an API contract and
// a real backend can replace this file without touching the pages.
//
//   GET   /api/store              -> { store, user, meta }
//   GET   /api/notifications      -> Notification[]
//   GET   /api/products           -> Product[]
//   GET   /api/customers          -> Customer[]
//   GET   /api/orders             -> Order[]
//   GET   /api/orders/:id         -> Order            (404 if unknown)
//   PATCH /api/orders/:id         -> Order            body: { "status": "shipped" }
//
// Changes made with PATCH live in memory only. They reset when the server
// restarts or when data.json changes on disk.

import fs from 'node:fs'

export const ORDER_STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded']

export default function mockApi({ dataFile, delayMs = 250 } = {}) {
    let db = null
    const load = () => {
        db = JSON.parse(fs.readFileSync(dataFile, 'utf8'))
    }

    const send = (res, status, body) => {
        res.statusCode = status
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(JSON.stringify(body))
    }

    const readBody = (req) =>
        new Promise((resolve, reject) => {
            let raw = ''
            req.on('data', (chunk) => (raw += chunk))
            req.on('end', () => {
                try {
                    resolve(raw ? JSON.parse(raw) : {})
                } catch {
                    reject(new Error('Body is not valid JSON'))
                }
            })
            req.on('error', reject)
        })

    // Connect strips the "/api" mount path, so req.url here is e.g. "/orders/ORD-10001?x=1".
    async function handle(req, res) {
        if (!db) load()
        const url = new URL(req.url, 'http://localhost')
        const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
        const [resource, id] = parts

        // Simulate network latency so loading states are visible.
        await new Promise((r) => setTimeout(r, delayMs))

        if (req.method === 'GET') {
            if (parts.length === 1) {
                if (resource === 'store') return send(res, 200, { store: db.store, user: db.user, meta: db.meta })
                if (['notifications', 'products', 'customers', 'orders'].includes(resource)) {
                    return send(res, 200, db[resource])
                }
            }
            if (parts.length === 2 && resource === 'orders') {
                const order = db.orders.find((o) => o.id === id)
                return order ? send(res, 200, order) : send(res, 404, { error: `Order ${id} not found` })
            }
        }

        if (req.method === 'PATCH' && parts.length === 2 && resource === 'orders') {
            const order = db.orders.find((o) => o.id === id)
            if (!order) return send(res, 404, { error: `Order ${id} not found` })
            let body
            try {
                body = await readBody(req)
            } catch (err) {
                return send(res, 400, { error: err.message })
            }
            if (!ORDER_STATUSES.includes(body.status)) {
                return send(res, 400, { error: `status must be one of: ${ORDER_STATUSES.join(', ')}` })
            }
            order.status = body.status
            return send(res, 200, order)
        }

        return send(res, 404, { error: `No route for ${req.method} /api${url.pathname}` })
    }

    const middleware = (req, res) => {
        handle(req, res).catch((err) => send(res, 500, { error: err.message }))
    }

    return {
        name: 'acme-mock-api',
        configureServer(server) {
            server.middlewares.use('/api', middleware)
            // Pick up a regenerated data.json without restarting the dev server.
            server.watcher.add(dataFile)
            server.watcher.on('change', (file) => {
                if (file.replace(/\\/g, '/') === dataFile.replace(/\\/g, '/')) db = null
            })
        },
        configurePreviewServer(server) {
            server.middlewares.use('/api', middleware)
        },
    }
}
