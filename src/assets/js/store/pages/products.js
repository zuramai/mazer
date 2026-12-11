// Products page (products.html): inventory summary and a filterable product grid.
// Sales figures cover the last 12 months. Filters are kept in the URL
// (?q=, ?category=, ?stock=, ?sort=), so notification links can open a filtered view.

import { loadStoreData } from '../api.js'
import * as A from '../analytics.js'
import { configureFormat, html, money, number, colorFor } from '../format.js'
import { renderError, emptyState, updateQuery, debounce } from '../ui.js'

const $ = (selector) => document.querySelector(selector)
const params = new URLSearchParams(window.location.search)
const STOCK = {
    ok: { label: 'In stock', color: 'success' },
    low: { label: 'Low stock', color: 'warning' },
    out: { label: 'Out of stock', color: 'danger' },
}
const SORTS = {
    revenue: (a, b) => b.stats.revenue - a.stats.revenue,
    'price-asc': (a, b) => a.price - b.price,
    'price-desc': (a, b) => b.price - a.price,
    rating: (a, b) => b.rating - a.rating,
    stock: (a, b) => a.stock - b.stock,
    name: (a, b) => a.name.localeCompare(b.name),
}

const filters = {
    q: params.get('q') || '',
    category: params.get('category') || '',
    stock: STOCK[params.get('stock')] ? params.get('stock') : '',
    sort: SORTS[params.get('sort')] ? params.get('sort') : 'revenue',
}
let ctx = null
let rows = [] // products joined with their sales stats and stock level
let maxStock = 1 // largest stock in the catalogue; stock bars are relative to it

function renderSummary() {
    const threshold = ctx.meta.lowStockThreshold
    const low = rows.filter((p) => p.level === 'low').length
    const out = rows.filter((p) => p.level === 'out').length
    const value = rows.reduce((sum, p) => sum + p.price * p.stock, 0)
    const cards = {
        count: [number(rows.length), `${new Set(rows.map((p) => p.category)).size} categories`],
        value: [money(value), 'Stock × list price'],
        low: [number(low), html`<a href="?stock=low" data-stock-link="low">${threshold} or fewer left</a>`],
        out: [number(out), html`<a href="?stock=out" data-stock-link="out">Show these</a>`],
    }
    for (const [id, [valueText, foot]] of Object.entries(cards)) {
        const el = document.getElementById(`stat-${id}`)
        const valueEl = el.querySelector('[data-stat="value"]')
        valueEl.textContent = valueText
        valueEl.classList.remove('placeholder-glow')
        el.querySelector('[data-stat="foot"]').innerHTML = String(html`${foot}`)
    }
}

function productCard(p) {
    const stock = STOCK[p.level]
    return html`
        <div class="col-12 col-sm-6 col-lg-4 col-xxl-3">
            <article class="card product-card card-stretch" aria-label="${p.name}">
                <div class="card-body d-flex flex-column">
                    <div class="product-media tint-${colorFor(p.category)}">
                        ${p.level !== 'ok' ? html`<span class="badge bg-${stock.color}">${stock.label}</span>` : ''}
                        <i class="bi bi-${p.icon}" aria-hidden="true"></i>
                    </div>
                    <div class="mt-3">
                        <h5 class="product-name">${p.name}</h5>
                        <div class="cell-sub small text-muted">${p.sku} · ${p.category}</div>
                    </div>
                    <div class="d-flex justify-content-between align-items-center my-2">
                        <span class="product-price">${money(p.price, { cents: true })}</span>
                        <span class="rating" title="${p.reviews} reviews">
                            <i class="bi bi-star-fill" aria-hidden="true"></i> ${p.rating.toFixed(1)}
                            <span class="text-muted">(${number(p.reviews)})</span>
                            <span class="visually-hidden">out of 5 stars</span>
                        </span>
                    </div>
                    <div class="product-stats mt-auto">
                        <div title="Units sold in the last 12 months">Sold<strong>${number(p.stats.units)}</strong></div>
                        <div title="Product revenue in the last 12 months">Revenue<strong>${money(p.stats.revenue)}</strong></div>
                    </div>
                    <div class="mt-3">
                        <div class="d-flex justify-content-between small mb-1">
                            <span class="text-muted">Stock</span>
                            <span class="fw-semibold text-${stock.color}-emphasis">${p.stock ? `${number(p.stock)} left` : 'None left'}</span>
                        </div>
                        <div class="progress progress-thin" role="progressbar" aria-label="Stock level of ${p.name}"
                            aria-valuenow="${p.stock}" aria-valuemin="0" aria-valuemax="${maxStock}">
                            <div class="progress-bar bg-${stock.color}" style="width: ${Math.max(2, (p.stock / maxStock) * 100)}%"></div>
                        </div>
                    </div>
                </div>
            </article>
        </div>`
}

function renderGrid() {
    const q = filters.q.trim().toLowerCase()
    const visible = rows
        .filter((p) => !q || `${p.name} ${p.sku}`.toLowerCase().includes(q))
        .filter((p) => !filters.category || p.category === filters.category)
        .filter((p) => !filters.stock || p.level === filters.stock)
        .sort(SORTS[filters.sort])

    $('#product-count').textContent = `Showing ${visible.length} of ${rows.length} products`
    $('#product-grid').innerHTML = String(visible.length
        ? html`${visible.map(productCard)}`
        : html`<div class="col-12"><div class="card"><div class="card-body">${emptyState('No products match these filters.', 'search')}</div></div></div>`)
    updateQuery({ q: filters.q.trim(), category: filters.category, stock: filters.stock, sort: filters.sort === 'revenue' ? '' : filters.sort })
}

function syncControls() {
    $('#product-search').value = filters.q
    $('#product-category').value = filters.category
    $('#product-stock').value = filters.stock
    $('#product-sort').value = filters.sort
}

function bindEvents() {
    $('#product-filters').addEventListener('submit', (e) => e.preventDefault())
    $('#product-search').addEventListener('input', debounce((e) => {
        filters.q = e.target.value
        if (ctx) renderGrid()
    }, 150))
    for (const key of ['category', 'stock', 'sort']) {
        $(`#product-${key}`).addEventListener('change', (e) => {
            filters[key] = e.target.value
            if (ctx) renderGrid()
        })
    }
    // Summary links filter in place instead of reloading the page.
    document.addEventListener('click', (e) => {
        const link = e.target.closest('[data-stock-link]')
        if (!link || !ctx) return
        e.preventDefault()
        filters.stock = link.dataset.stockLink
        syncControls()
        renderGrid()
        $('#product-grid').scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
}

async function init() {
    const alertBox = $('#page-alert')
    alertBox.innerHTML = ''
    try {
        ctx = await loadStoreData()
    } catch (error) {
        console.error(error)
        renderError(alertBox, { error, onRetry: init })
        return
    }
    configureFormat(ctx.store)

    const range = A.getRange('12m', ctx.meta.generatedAt)
    const stats = A.productStats(ctx.orders.filter((o) => A.inRange(o.date, range.start, range.end)))
    rows = ctx.products.map((p) => ({
        ...p,
        stats: stats.get(p.id) || { units: 0, revenue: 0 },
        level: A.stockLevel(p, ctx.meta.lowStockThreshold),
    }))

    maxStock = Math.max(...rows.map((r) => r.stock), 1)

    const categories = [...new Set(rows.map((p) => p.category))].sort()
    $('#product-category').insertAdjacentHTML('beforeend', String(html`${categories.map((c) => html`<option value="${c}">${c}</option>`)}`))
    if (!categories.includes(filters.category)) filters.category = ''

    syncControls()
    renderSummary()
    renderGrid()
}

bindEvents()
init()
