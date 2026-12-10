// Dashboard (index.html): KPI cards, charts and lists for the chosen period.
// All numbers come from analytics.js; this file only wires data to the DOM.

import { loadStoreData } from '../api.js'
import * as A from '../analytics.js'
import { createChart, destroyChart, palette } from '../charts.js'
import { openOrderModal } from '../components/order-modal.js'
import { configureFormat, html, money, compactMoney, number, percent, date, shortDate, monthName, colorFor } from '../format.js'
import { statusBadge, avatar, trendChip, renderError, updateQuery, emptyState } from '../ui.js'

const $ = (selector) => document.querySelector(selector)
const charts = {}
let ctx = null
let periodKey = '30d'

// ---- KPI cards -----------------------------------------------------------------
function renderKpis(range) {
    const kpis = A.computeKpis({ orders: ctx.orders, customers: ctx.customers, range, firstDay: ctx.firstDay })
    const cards = {
        revenue: { value: money(kpis.revenue.value), kpi: kpis.revenue, previous: (v) => money(v) },
        orders: { value: number(kpis.orders.value), kpi: kpis.orders, previous: (v) => number(v) },
        aov: { value: money(kpis.aov.value, { cents: true }), kpi: kpis.aov, previous: (v) => money(v, { cents: true }) },
        newCustomers: { value: number(kpis.newCustomers.value), kpi: kpis.newCustomers, previous: (v) => number(v) },
    }
    for (const [id, card] of Object.entries(cards)) {
        const el = document.getElementById(`kpi-${id}`)
        el.querySelector('[data-kpi="value"]').textContent = card.value
        const foot = el.querySelector('[data-kpi="foot"]')
        foot.innerHTML = String(card.kpi.previous === null
            ? html`${trendChip(null)} <span class="ms-1">no earlier data</span>`
            : html`${trendChip(card.kpi.change)} <span class="ms-1">vs ${card.previous(card.kpi.previous)}</span>`)
        foot.title = card.kpi.previous === null
            ? 'The data set does not cover the previous period, so there is nothing fair to compare with.'
            : `Previous ${range.label.toLowerCase().replace('last ', '')}: ${card.previous(card.kpi.previous)}`
        el.querySelectorAll('.placeholder-glow').forEach((p) => p.classList.remove('placeholder-glow'))
    }
}

// ---- Revenue & orders chart ------------------------------------------------------
function bucketLabel(t, bucket) {
    if (bucket === 'month') return monthName(t)
    return shortDate(t)
}

function renderSalesChart(range) {
    const series = A.salesSeries(ctx.orders, range)
    const labels = series.buckets.map((t) => bucketLabel(t, range.bucket))
    const options = {
        series: [
            { name: 'Revenue', type: 'column', data: series.revenue },
            { name: 'Orders', type: 'line', data: series.orders },
        ],
        xaxis: {
            categories: labels,
            tickAmount: labels.length > 14 ? 10 : undefined,
            labels: { rotate: 0, hideOverlappingLabels: true },
            axisBorder: { show: false },
            axisTicks: { show: false },
        },
    }
    if (charts.sales) {
        charts.sales.updateOptions(options)
        return
    }
    const el = $('#chart-sales')
    el.innerHTML = ''
    el.classList.remove('placeholder-glow')
    const [brand, blue] = palette()
    charts.sales = createChart(el, {
        ...options,
        chart: { type: 'line', height: 320, zoom: { enabled: false } },
        colors: [brand, blue],
        stroke: { width: [0, 3], curve: 'smooth' },
        fill: { opacity: [0.9, 1] },
        markers: { size: 0, hover: { size: 5 } },
        plotOptions: { bar: { columnWidth: '55%', borderRadius: 3 } },
        dataLabels: { enabled: false },
        legend: { position: 'top', horizontalAlign: 'right' },
        yaxis: [
            { title: { text: 'Revenue' }, labels: { formatter: (v) => compactMoney(v) }, min: 0 },
            { opposite: true, title: { text: 'Orders' }, labels: { formatter: (v) => number(v) }, min: 0 },
        ],
        tooltip: { shared: true, intersect: false, y: { formatter: (v, { seriesIndex }) => (seriesIndex === 0 ? money(v) : number(v)) } },
        // Phones: fewer date labels so they do not overlap, and no axis titles.
        responsive: [{
            breakpoint: 576,
            options: {
                xaxis: { tickAmount: 3 },
                yaxis: [
                    { labels: { formatter: (v) => compactMoney(v) }, min: 0 },
                    { opposite: true, labels: { formatter: (v) => number(v) }, min: 0 },
                ],
            },
        }],
    })
}

// ---- Category donut ---------------------------------------------------------------
function renderCategoryChart(ordersInRange) {
    const rows = A.salesByCategory(ordersInRange, ctx.productsById)
    const el = $('#chart-category')
    if (!rows.length) {
        destroyChart(charts.category)
        charts.category = null
        el.innerHTML = String(emptyState('No sales in this period.', 'pie-chart'))
        return
    }
    const options = { series: rows.map((r) => Math.round(r.revenue)), labels: rows.map((r) => r.category) }
    if (charts.category) {
        charts.category.updateOptions(options)
        return
    }
    el.innerHTML = ''
    el.classList.remove('placeholder-glow')
    charts.category = createChart(el, {
        ...options,
        chart: { type: 'donut', height: 320 },
        colors: palette(),
        legend: { position: 'bottom' },
        dataLabels: { enabled: false },
        stroke: { width: 2, colors: ['transparent'] },
        tooltip: { y: { formatter: (v) => money(v) } },
        plotOptions: {
            pie: {
                donut: {
                    size: '68%',
                    labels: {
                        show: true,
                        value: { formatter: (v) => money(Number(v)) },
                        total: { show: true, label: 'Total', formatter: (w) => compactMoney(w.globals.seriesTotals.reduce((a, b) => a + b, 0)) },
                    },
                },
            },
        },
    })
}

// ---- Lists ---------------------------------------------------------------------------
function renderTopProducts(ordersInRange) {
    const rows = A.topProducts(ordersInRange, ctx.productsById, 5)
    $('#top-products').innerHTML = String(rows.length
        ? html`<ol class="rank-list">${rows.map(({ product, units, revenue }) => html`
            <li>
                <span class="icon-tile bg-light-${colorFor(product.category)}"><i class="bi bi-${product.icon}" aria-hidden="true"></i></span>
                <div class="rank-main">
                    <div class="rank-title" title="${product.name}">${product.name}</div>
                    <small class="text-muted">${number(units)} sold · ${product.category}</small>
                </div>
                <div class="rank-value">${money(revenue)}</div>
            </li>`)}</ol>`
        : emptyState('No sales in this period.'))
}

function renderCountries(ordersInRange) {
    const all = A.salesByCountry(ordersInRange, ctx.customersById)
    const total = all.reduce((s, r) => s + r.revenue, 0) || 1 // share of ALL countries, not just the top 5
    const rows = all.slice(0, 5)
    $('#top-countries').innerHTML = String(rows.length
        ? html`<ul class="rank-list">${rows.map((r) => html`
            <li class="d-block">
                <div class="d-flex justify-content-between mb-1">
                    <span class="rank-title">${r.country}</span>
                    <span class="rank-value">${money(r.revenue)} <small class="text-muted fw-normal">${percent((r.revenue / total) * 100, 0)}</small></span>
                </div>
                <div class="progress progress-thin" role="progressbar" aria-label="${r.country} share of revenue"
                    aria-valuenow="${Math.round((r.revenue / total) * 100)}" aria-valuemin="0" aria-valuemax="100">
                    <div class="progress-bar" style="width: ${(r.revenue / total) * 100}%"></div>
                </div>
            </li>`)}</ul>`
        : emptyState('No sales in this period.'))
}

function renderTarget() {
    const t = A.monthToDate(ctx.orders, ctx.meta.generatedAt, ctx.store.monthlyRevenueTarget)
    const onTrack = t.projectedProgress >= 100
    $('#target-month').textContent = new Intl.DateTimeFormat(ctx.store.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(t.monthStart)
    $('#target-status').innerHTML = String(html`<span class="badge bg-light-${onTrack ? 'success' : 'warning'}">${onTrack ? 'On track' : 'Behind target'}</span>`)

    // Drop the old chart (and its dark-mode listener) before replacing the card's HTML.
    destroyChart(charts.target)
    const el = $('#monthly-target')
    el.innerHTML = String(html`
        <div id="chart-target" role="img" aria-label="${percent(t.progress, 0)} of the monthly target reached"></div>
        <div class="row text-center g-2">
            <div class="col-4"><div class="small text-muted">Revenue</div><div class="fw-bold">${money(t.revenue)}</div></div>
            <div class="col-4"><div class="small text-muted">Target</div><div class="fw-bold">${money(t.target)}</div></div>
            <div class="col-4"><div class="small text-muted">Projected</div><div class="fw-bold">${money(t.projected)}</div></div>
        </div>
        <p class="small text-muted text-center mt-2 mb-0">Day ${t.daysElapsed} of ${t.daysInMonth}. Projection assumes the same daily pace.</p>`)

    charts.target = createChart($('#chart-target'), {
        series: [Math.min(100, Math.round(t.progress))],
        chart: { type: 'radialBar', height: 230, sparkline: { enabled: true } },
        colors: [palette()[0]],
        plotOptions: {
            radialBar: {
                hollow: { size: '62%' },
                track: { background: 'rgba(128,128,128,.15)' },
                dataLabels: {
                    name: { show: true, offsetY: 22, fontSize: '13px', color: undefined },
                    value: { offsetY: -12, fontSize: '28px', fontWeight: 800, formatter: () => percent(t.progress, 0) },
                },
            },
        },
        labels: ['of target'],
        stroke: { lineCap: 'round' },
    })
}

function renderRecentOrders() {
    const recent = [...ctx.orders].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6)
    $('#recent-orders').innerHTML = String(html`
        <div class="table-responsive data-table">
            <table class="table table-hover table-lg mb-0">
                <caption class="visually-hidden">Latest orders</caption>
                <thead><tr>
                    <th scope="col">Order</th><th scope="col" class="d-none d-sm-table-cell">Customer</th>
                    <th scope="col" class="d-none d-md-table-cell">Date</th>
                    <th scope="col" class="d-none d-lg-table-cell">Items</th>
                    <th scope="col">Status</th><th scope="col" class="text-end">Total</th>
                </tr></thead>
                <tbody>${recent.map((o) => {
                    const customer = ctx.customersById.get(o.customerId)
                    return html`<tr class="is-clickable" tabindex="0" data-key="${o.id}">
                        <td class="text-nowrap"><span class="fw-bold">${o.id}</span><div class="cell-sub d-sm-none">${customer.name}</div></td>
                        <td class="d-none d-sm-table-cell"><div class="d-flex align-items-center gap-2">${avatar(customer.name, 'sm')}<span class="text-nowrap">${customer.name}</span></div></td>
                        <td class="d-none d-md-table-cell text-nowrap">${date(o.date)}</td>
                        <td class="d-none d-lg-table-cell">${o.items.reduce((s, i) => s + i.quantity, 0)}</td>
                        <td>${statusBadge(o.status)}</td>
                        <td class="text-end fw-semibold">${money(o.total, { cents: true })}</td>
                    </tr>`
                })}</tbody>
            </table>
        </div>`)
}

function openOrder(id) {
    const order = ctx.orders.find((o) => o.id === id)
    if (!order) return
    openOrderModal(order, {
        customersById: ctx.customersById,
        productsById: ctx.productsById,
        onUpdated: (updated) => {
            ctx.orders = ctx.orders.map((o) => (o.id === updated.id ? updated : o))
            render() // a cancel or refund changes revenue, so redraw everything
        },
    })
}

// ---- Page ---------------------------------------------------------------------------
function render() {
    const range = A.getRange(periodKey, ctx.meta.generatedAt)
    const ordersInRange = ctx.orders.filter((o) => A.inRange(o.date, range.start, range.end))
    document.querySelectorAll('[data-period-label]').forEach((el) => (el.textContent = range.label))
    document.querySelectorAll('[data-period]').forEach((btn) => {
        const active = btn.dataset.period === periodKey
        btn.classList.toggle('btn-primary', active)
        btn.classList.toggle('btn-outline-primary', !active)
        btn.setAttribute('aria-pressed', String(active))
    })

    renderKpis(range)
    renderSalesChart(range)
    renderCategoryChart(ordersInRange)
    renderTopProducts(ordersInRange)
    renderCountries(ordersInRange)
    renderTarget()
    renderRecentOrders()
}

function bindEvents() {
    document.querySelectorAll('[data-period]').forEach((btn) =>
        btn.addEventListener('click', () => {
            periodKey = btn.dataset.period
            updateQuery({ period: periodKey === '30d' ? null : periodKey })
            if (ctx) render()
        }),
    )
    const recent = $('#recent-orders')
    recent.addEventListener('click', (e) => {
        const tr = e.target.closest('tr[data-key]')
        if (tr) openOrder(tr.dataset.key)
    })
    recent.addEventListener('keydown', (e) => {
        const tr = e.target.closest('tr[data-key]')
        if (tr && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            openOrder(tr.dataset.key)
        }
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
    ctx.firstDay = A.dataStart(ctx.orders)
    $('#as-of').textContent = date(ctx.meta.generatedAt)
    render()
}

const requested = new URLSearchParams(window.location.search).get('period')
if (A.PERIODS[requested]) periodKey = requested
bindEvents()
init()
