// Orders page (orders.html): status pills, search, period filter, paging,
// CSV export and the order details modal. Filters are kept in the URL
// (?q=, ?status=, ?period=, ?customer=) so a filtered view can be shared.

import { loadStoreData } from '../api.js'
import * as A from '../analytics.js'
import { DataTable } from '../components/data-table.js'
import { openOrderModal } from '../components/order-modal.js'
import { configureFormat, html, money, date, dateTime, number } from '../format.js'
import { ORDER_STATUS, statusBadge, avatar, renderError, updateQuery, debounce } from '../ui.js'

const $ = (selector) => document.querySelector(selector)
const STATUS_ORDER = Object.keys(ORDER_STATUS)
const params = new URLSearchParams(window.location.search)

const filters = {
    q: params.get('q') || '',
    status: ORDER_STATUS[params.get('status')] ? params.get('status') : '',
    period: A.PERIODS[params.get('period')] ? params.get('period') : '',
    customer: params.get('customer') || '',
}
let ctx = null
let table = null
let periodRange = null // computed once per filter change, not once per order

// ---- filtering --------------------------------------------------------------------
const itemCount = (order) => order.items.reduce((sum, item) => sum + item.quantity, 0)

/** Every filter except status. The status pills show counts for this set. */
function matchesBaseFilters(order) {
    if (filters.customer && order.customerId !== filters.customer) return false
    if (periodRange && !A.inRange(order.date, periodRange.start, periodRange.end)) return false
    const q = filters.q.trim().toLowerCase()
    if (q) {
        const customer = ctx.customersById.get(order.customerId)
        const haystack = `${order.id} ${customer?.name || ''} ${customer?.email || ''}`.toLowerCase()
        if (!haystack.includes(q)) return false
    }
    return true
}

const matchesAll = (order) => matchesBaseFilters(order) && (!filters.status || order.status === filters.status)

function applyFilters() {
    periodRange = filters.period ? A.getRange(filters.period, ctx.meta.generatedAt) : null
    updateQuery({ q: filters.q.trim(), status: filters.status, period: filters.period, customer: filters.customer })
    renderStatusPills()
    renderActiveFilters()
    table.setFilter(matchesAll)
    $('#export-csv').disabled = table.view.length === 0
}

// ---- status pills -------------------------------------------------------------------
function renderStatusPills() {
    const base = ctx.orders.filter(matchesBaseFilters)
    const counts = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0]))
    base.forEach((o) => (counts[o.status] += 1))
    const pill = (value, label, count) => {
        const active = filters.status === value
        return html`<button type="button" class="btn btn-sm ${active ? 'btn-primary' : 'btn-light'}" data-status="${value}" aria-pressed="${active}">
            ${label}<span class="count">${number(count)}</span></button>`
    }
    $('#status-filters').innerHTML = String(html`
        ${pill('', 'All', base.length)}
        ${STATUS_ORDER.map((s) => pill(s, ORDER_STATUS[s].label, counts[s]))}`)
}

function renderActiveFilters() {
    const customer = filters.customer && ctx.customersById.get(filters.customer)
    $('#active-filters').innerHTML = String(customer
        ? html`<span class="badge bg-light-primary fs-6 fw-semibold">
                Customer: ${customer.name}
                <button type="button" class="btn-close ms-2 align-middle" style="font-size: .55rem" data-clear="customer" aria-label="Remove customer filter"></button>
            </span>`
        : '')
}

// ---- table ---------------------------------------------------------------------------
function buildTable() {
    table = new DataTable($('#orders-table'), {
        caption: 'Orders',
        itemName: 'orders',
        pageSize: Number($('#order-page-size').value),
        sort: { key: 'date', dir: 'desc' },
        emptyMessage: 'No orders match these filters.',
        onRowClick: openOrder,
        columns: [
            {
                key: 'id',
                label: 'Order',
                sortable: true,
                render: (o) => html`<span class="fw-bold text-nowrap">${o.id}</span>
                    <div class="cell-sub">${itemCount(o)} item${itemCount(o) === 1 ? '' : 's'}<span class="d-sm-none"> · ${ctx.customersById.get(o.customerId)?.name}</span></div>`,
            },
            {
                key: 'customer',
                label: 'Customer',
                sortable: true,
                className: 'd-none d-sm-table-cell',
                sortValue: (o) => ctx.customersById.get(o.customerId)?.name,
                render: (o) => {
                    const c = ctx.customersById.get(o.customerId) || { name: 'Unknown', email: '' }
                    return html`<div class="d-flex align-items-center gap-2">${avatar(c.name, 'sm')}
                        <div><div class="text-nowrap">${c.name}</div><div class="cell-sub d-none d-xl-block">${c.email}</div></div></div>`
                },
            },
            {
                key: 'date',
                label: 'Placed',
                sortable: true,
                defaultDir: 'desc',
                className: 'd-none d-md-table-cell',
                render: (o) => html`<span class="text-nowrap" title="${dateTime(o.date)}">${date(o.date)}</span>`,
            },
            { key: 'paymentMethod', label: 'Payment', sortable: true, className: 'd-none d-lg-table-cell' },
            {
                key: 'status',
                label: 'Status',
                sortable: true,
                sortValue: (o) => STATUS_ORDER.indexOf(o.status),
                render: (o) => statusBadge(o.status),
            },
            {
                key: 'total',
                label: 'Total',
                sortable: true,
                defaultDir: 'desc',
                className: 'text-end',
                render: (o) => html`<span class="fw-semibold">${money(o.total, { cents: true })}</span>`,
            },
        ],
    })
    table.setRows(ctx.orders)
}

function openOrder(order) {
    openOrderModal(order, {
        customersById: ctx.customersById,
        productsById: ctx.productsById,
        onUpdated: (updated) => {
            ctx.orders = ctx.orders.map((o) => (o.id === updated.id ? updated : o))
            table.updateRow(updated)
            renderStatusPills()
        },
    })
}

// ---- CSV export ------------------------------------------------------------------------
/** Quote a CSV cell. Cells that start with = + - @ are prefixed with ' so spreadsheets do not run them as formulas. */
function csvCell(value) {
    let text = String(value ?? '')
    if (/^[=+\-@]/.test(text)) text = `'${text}`
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function exportCsv() {
    const header = ['Order ID', 'Placed (UTC)', 'Customer', 'Email', 'Country', 'Items', 'Subtotal', 'Shipping', 'Discount', 'Total', 'Status', 'Payment']
    const rows = table.view.map((o) => {
        const c = ctx.customersById.get(o.customerId) || {}
        return [o.id, o.date, c.name, c.email, c.country, itemCount(o), o.subtotal, o.shipping, o.discount, o.total, ORDER_STATUS[o.status]?.label, o.paymentMethod]
    })
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: `orders-${ctx.meta.generatedAt.slice(0, 10)}.csv` })
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
}

// ---- events -----------------------------------------------------------------------------
function bindEvents() {
    const search = $('#order-search')
    search.value = filters.q
    $('#order-period').value = filters.period
    $('#order-filters').addEventListener('submit', (e) => e.preventDefault())

    search.addEventListener('input', debounce(() => {
        filters.q = search.value
        if (table) applyFilters()
    }, 150))
    $('#order-period').addEventListener('change', (e) => {
        filters.period = e.target.value
        if (table) applyFilters()
    })
    $('#order-page-size').addEventListener('change', (e) => table?.setPageSize(Number(e.target.value)))
    $('#export-csv').addEventListener('click', exportCsv)

    $('#status-filters').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-status]')
        if (!btn || !table) return
        filters.status = btn.dataset.status
        applyFilters()
    })
    $('#active-filters').addEventListener('click', (e) => {
        if (!e.target.closest('[data-clear="customer"]')) return
        filters.customer = ''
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
    buildTable()
    applyFilters()
}

bindEvents()
init()
