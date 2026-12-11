// Customers page (customers.html): summary cards, segment filter, sortable
// table and a side panel with each customer's profile and recent orders.
// Order counts, spend and segments are computed from the orders data.

import { loadStoreData } from '../api.js'
import * as A from '../analytics.js'
import { DataTable } from '../components/data-table.js'
import { configureFormat, html, money, number, percent, date, timeAgo } from '../format.js'
import { avatar, statusBadge, renderError, updateQuery, debounce } from '../ui.js'

const $ = (selector) => document.querySelector(selector)
const params = new URLSearchParams(window.location.search)
const SEGMENT_KEYS = Object.keys(A.SEGMENTS)

const filters = {
    q: params.get('q') || '',
    segment: A.SEGMENTS[params.get('segment')] ? params.get('segment') : '',
    country: params.get('country') || '',
}
let ctx = null
let rows = [] // customers joined with their order stats and segment
let table = null

const segmentBadge = (key) => {
    const s = A.SEGMENTS[key]
    return html`<span class="badge bg-light-${s.color}">${s.label}</span>`
}

// ---- summary ---------------------------------------------------------------------
function renderSummary() {
    const now = ctx.meta.generatedAt
    const last30 = A.getRange('30d', now)
    const buyers = rows.filter((c) => c.stats.orders > 0)
    const repeaters = buyers.filter((c) => c.stats.orders > 1)
    const newCount = rows.filter((c) => A.inRange(c.joinedAt, last30.start, last30.end)).length
    const totalSpent = buyers.reduce((sum, c) => sum + c.stats.spent, 0)

    const cards = {
        total: [number(rows.length), `${number(buyers.length)} have ordered`],
        new: [number(newCount), 'Signed up in the last 30 days'],
        repeat: [percent(buyers.length ? (repeaters.length / buyers.length) * 100 : 0, 0), `${number(repeaters.length)} of ${number(buyers.length)} buyers ordered again`],
        ltv: [money(buyers.length ? totalSpent / buyers.length : 0), 'Spend per buying customer'],
    }
    for (const [id, [value, foot]] of Object.entries(cards)) {
        const el = document.getElementById(`stat-${id}`)
        const valueEl = el.querySelector('[data-stat="value"]')
        valueEl.textContent = value
        valueEl.classList.remove('placeholder-glow')
        el.querySelector('[data-stat="foot"]').textContent = foot
    }
}

// ---- filters ---------------------------------------------------------------------
function matchesBase(c) {
    if (filters.country && c.country !== filters.country) return false
    const q = filters.q.trim().toLowerCase()
    return !q || `${c.name} ${c.email} ${c.city}`.toLowerCase().includes(q)
}

function renderSegmentPills() {
    const base = rows.filter(matchesBase)
    const counts = Object.fromEntries(SEGMENT_KEYS.map((k) => [k, 0]))
    base.forEach((c) => (counts[c.segment] += 1))
    const pill = (value, label, count) => {
        const active = filters.segment === value
        return html`<button type="button" class="btn btn-sm ${active ? 'btn-primary' : 'btn-light'}" data-segment="${value}" aria-pressed="${active}">
            ${label}<span class="count">${number(count)}</span></button>`
    }
    $('#segment-filters').innerHTML = String(html`
        ${pill('', 'All', base.length)}
        ${SEGMENT_KEYS.map((k) => pill(k, A.SEGMENTS[k].label, counts[k]))}`)
    $('#segment-rule').textContent = filters.segment
        ? `${A.SEGMENTS[filters.segment].label}: ${A.SEGMENTS[filters.segment].rule}.`
        : 'Each customer is in exactly one segment. Pick a segment to see its rule.'
}

function applyFilters() {
    updateQuery({ q: filters.q.trim(), segment: filters.segment, country: filters.country })
    renderSegmentPills()
    table.setFilter((c) => matchesBase(c) && (!filters.segment || c.segment === filters.segment))
}

// ---- table -----------------------------------------------------------------------
function buildTable() {
    table = new DataTable($('#customers-table'), {
        caption: 'Customers',
        itemName: 'customers',
        sort: { key: 'spent', dir: 'desc' },
        emptyMessage: 'No customers match these filters.',
        onRowClick: openCustomer,
        columns: [
            {
                key: 'name',
                label: 'Customer',
                sortable: true,
                render: (c) => html`<div class="d-flex align-items-center gap-2">${avatar(c.name, 'sm')}
                    <div><div class="fw-semibold text-nowrap">${c.name}</div><div class="cell-sub d-none d-sm-block">${c.email}</div>
                    <div class="d-sm-none mt-1">${segmentBadge(c.segment)}</div></div></div>`,
            },
            {
                key: 'country',
                label: 'Location',
                sortable: true,
                className: 'd-none d-md-table-cell',
                render: (c) => html`<span class="text-nowrap">${c.city}, ${c.country}</span>`,
            },
            { key: 'orders', label: 'Orders', sortable: true, defaultDir: 'desc', className: 'text-end d-none d-sm-table-cell', sortValue: (c) => c.stats.orders, render: (c) => number(c.stats.orders) },
            { key: 'spent', label: 'Spent', sortable: true, defaultDir: 'desc', className: 'text-end', sortValue: (c) => c.stats.spent, render: (c) => html`<span class="fw-semibold">${money(c.stats.spent)}</span>` },
            {
                key: 'lastOrder',
                label: 'Last order',
                sortable: true,
                defaultDir: 'desc',
                className: 'd-none d-lg-table-cell',
                sortValue: (c) => c.stats.lastOrder,
                render: (c) => (c.stats.lastOrder ? html`<span class="text-nowrap">${date(c.stats.lastOrder)}</span>` : html`<span class="text-muted">—</span>`),
            },
            { key: 'segment', label: 'Segment', sortable: true, className: 'd-none d-sm-table-cell', sortValue: (c) => SEGMENT_KEYS.indexOf(c.segment), render: (c) => segmentBadge(c.segment) },
        ],
    })
    table.setRows(rows)
}

// ---- detail panel ----------------------------------------------------------------
function openCustomer(c) {
    const now = ctx.meta.generatedAt
    const orders = ctx.orders.filter((o) => o.customerId === c.id).sort((a, b) => b.date.localeCompare(a.date))
    const paid = orders.filter(A.countsAsRevenue)
    $('#customer-panel-title').textContent = c.name
    $('#customer-panel-body').innerHTML = String(html`
        <div class="d-flex align-items-center gap-3 mb-3">
            ${avatar(c.name, 'lg')}
            <div>
                <div class="fw-bold fs-5">${c.name}</div>
                <div class="small text-muted text-break">${c.email}</div>
                <div class="small text-muted"><i class="bi bi-geo-alt me-1" aria-hidden="true"></i>${c.city}, ${c.country}</div>
            </div>
        </div>
        <p class="mb-3">${segmentBadge(c.segment)} <span class="small text-muted ms-1">${A.SEGMENTS[c.segment].rule}</span></p>
        <div class="product-card mb-4">
            <div class="product-stats">
                <div>Orders<strong>${number(c.stats.orders)}</strong></div>
                <div>Spent<strong>${money(c.stats.spent)}</strong></div>
                <div>Avg. order<strong>${money(paid.length ? c.stats.spent / paid.length : 0, { cents: true })}</strong></div>
                <div>Customer since<strong>${date(c.joinedAt)}</strong></div>
            </div>
        </div>
        <h6 class="mb-2">Recent orders</h6>
        ${orders.length
            ? html`<ul class="rank-list mb-3">${orders.slice(0, 5).map((o) => html`
                <li>
                    <div class="rank-main">
                        <a class="rank-title d-block" href="orders.html?q=${encodeURIComponent(o.id)}">${o.id}</a>
                        <small class="text-muted">${date(o.date)} · ${timeAgo(o.date, now)}</small>
                    </div>
                    <div class="text-end">
                        <div class="rank-value">${money(o.total, { cents: true })}</div>
                        ${statusBadge(o.status)}
                    </div>
                </li>`)}</ul>
              <a class="btn btn-primary w-100" href="orders.html?customer=${encodeURIComponent(c.id)}">View all ${number(orders.length)} orders</a>`
            : html`<p class="text-muted">No orders yet.</p>`}`)
    window.bootstrap.Offcanvas.getOrCreateInstance('#customer-panel').show()
}

// ---- events ----------------------------------------------------------------------
function bindEvents() {
    $('#customer-filters').addEventListener('submit', (e) => e.preventDefault())
    const search = $('#customer-search')
    search.value = filters.q
    search.addEventListener('input', debounce(() => {
        filters.q = search.value
        if (table) applyFilters()
    }, 150))
    $('#customer-country').addEventListener('change', (e) => {
        filters.country = e.target.value
        if (table) applyFilters()
    })
    $('#segment-filters').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-segment]')
        if (!btn || !table) return
        filters.segment = btn.dataset.segment
        applyFilters()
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

    const stats = A.customerStats(ctx.orders)
    const empty = { orders: 0, spent: 0, firstOrder: null, lastOrder: null }
    rows = ctx.customers.map((c) => {
        const s = stats.get(c.id) || empty
        return { ...c, stats: s, segment: A.segmentFor(s, ctx.meta.generatedAt) }
    })

    const countries = [...new Set(rows.map((c) => c.country))].sort()
    $('#customer-country').insertAdjacentHTML('beforeend', String(html`${countries.map((c) => html`<option value="${c}">${c}</option>`)}`))
    if (!countries.includes(filters.country)) filters.country = ''
    $('#customer-country').value = filters.country

    renderSummary()
    buildTable()
    applyFilters()
}

bindEvents()
init()
