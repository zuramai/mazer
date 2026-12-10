// Order details in a Bootstrap modal, shared by the Dashboard and Orders pages.
// Shows items, totals, customer and progress, and lets the user move the order
// to its next allowed status (see NEXT_STATUS in ui.js).

import { updateOrderStatus } from '../api.js'
import { html, money, dateTime } from '../format.js'
import { ORDER_STATUS, NEXT_STATUS, statusBadge, avatar, showToast } from '../ui.js'

const STEPS = ['pending', 'processing', 'shipped', 'delivered']
const DESTRUCTIVE = new Set(['cancelled', 'refunded'])
const ACTION_LABEL = {
    processing: 'Start processing',
    shipped: 'Mark as shipped',
    delivered: 'Mark as delivered',
    cancelled: 'Cancel order',
    refunded: 'Refund order',
}

let modalEl = null
let modal = null
let state = null // { order, context, onUpdated }

function ensureModal() {
    if (modalEl) return
    modalEl = document.createElement('div')
    modalEl.className = 'modal fade'
    modalEl.id = 'order-modal'
    modalEl.tabIndex = -1
    modalEl.setAttribute('aria-labelledby', 'order-modal-title')
    modalEl.setAttribute('aria-hidden', 'true')
    modalEl.innerHTML = `
        <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title d-flex align-items-center gap-2 flex-wrap" id="order-modal-title"></h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body"></div>
                <div class="modal-footer flex-wrap"></div>
            </div>
        </div>`
    document.body.appendChild(modalEl)
    modal = new window.bootstrap.Modal(modalEl)
    modalEl.querySelector('.modal-footer').addEventListener('click', onFooterClick)

    // Bootstrap 5.3 sets aria-hidden on the modal while a button inside it still
    // has focus, which hides the focused element from screen readers. Move focus
    // out first, then give it back to whatever opened the modal (e.g. the table row).
    modalEl.addEventListener('hide.bs.modal', () => {
        if (modalEl.contains(document.activeElement)) document.activeElement.blur()
    })
    modalEl.addEventListener('hidden.bs.modal', () => {
        if (!state) return
        // A status change re-renders the table, so the original row may be gone: find its replacement.
        const target = state.opener?.isConnected
            ? state.opener
            : document.querySelector(`tr[data-key="${CSS.escape(state.order.id)}"]`)
        target?.focus()
    })
}

function progress(order) {
    if (DESTRUCTIVE.has(order.status)) {
        const s = ORDER_STATUS[order.status]
        return html`<div class="alert alert-light-${s.color} py-2 mb-4"><i class="bi bi-${s.icon} me-1"></i>This order was ${s.label.toLowerCase()}. It is not counted as revenue.</div>`
    }
    const reached = STEPS.indexOf(order.status)
    return html`<ol class="status-steps mb-4" aria-label="Order progress">
        ${STEPS.map((step, i) => html`<li class="${i <= reached ? 'done' : ''}" ${i === reached ? html`aria-current="step"` : ''}>${ORDER_STATUS[step].label}</li>`)}
    </ol>`
}

function body(order, { customersById, productsById }) {
    const customer = customersById.get(order.customerId) || { name: 'Unknown customer', email: '', city: '', country: '' }
    const lines = order.items.map((item) => {
        const product = productsById.get(item.productId) || { name: item.productId, sku: '', icon: 'box' }
        return html`<tr>
            <td>
                <div class="d-flex align-items-center gap-2">
                    <span class="icon-tile bg-light-primary"><i class="bi bi-${product.icon}" aria-hidden="true"></i></span>
                    <div><div class="fw-semibold">${product.name}</div><div class="cell-sub">${product.sku}</div></div>
                </div>
            </td>
            <td class="text-center">${item.quantity}</td>
            <td class="text-end d-none d-sm-table-cell">${money(item.unitPrice, { cents: true })}</td>
            <td class="text-end fw-semibold">${money(item.quantity * item.unitPrice, { cents: true })}</td>
        </tr>`
    })

    return html`
        ${progress(order)}
        <div class="row g-3 mb-3">
            <div class="col-12 col-md-6">
                <h6 class="text-muted text-uppercase small mb-2">Customer</h6>
                <div class="d-flex align-items-center gap-3">
                    ${avatar(customer.name)}
                    <div>
                        <div class="fw-bold">${customer.name}</div>
                        <div class="small text-muted text-break">${customer.email}</div>
                        <div class="small text-muted">${customer.city}, ${customer.country}</div>
                    </div>
                </div>
                <a class="small d-inline-block mt-2" href="customers.html?q=${encodeURIComponent(customer.name)}">View customer <i class="bi bi-arrow-right-short"></i></a>
            </div>
            <div class="col-12 col-md-6">
                <h6 class="text-muted text-uppercase small mb-2">Details</h6>
                <table class="order-summary-table w-100 small">
                    <tr><td class="text-muted">Placed</td><td class="text-end">${dateTime(order.date)}</td></tr>
                    <tr><td class="text-muted">Payment</td><td class="text-end">${order.paymentMethod}</td></tr>
                    <tr><td class="text-muted">Coupon</td><td class="text-end">${order.coupon || '—'}</td></tr>
                </table>
            </div>
        </div>
        <div class="table-responsive data-table">
            <table class="table table-sm align-middle mb-2">
                <caption class="visually-hidden">Items in order ${order.id}</caption>
                <thead><tr>
                    <th scope="col">Item</th><th scope="col" class="text-center">Qty</th>
                    <th scope="col" class="text-end d-none d-sm-table-cell">Price</th><th scope="col" class="text-end">Total</th>
                </tr></thead>
                <tbody>${lines}</tbody>
            </table>
        </div>
        <table class="order-summary-table ms-auto small" style="min-width: 14rem">
            <tr><td class="text-muted">Subtotal</td><td class="text-end">${money(order.subtotal, { cents: true })}</td></tr>
            <tr><td class="text-muted">Shipping</td><td class="text-end">${order.shipping ? money(order.shipping, { cents: true }) : 'Free'}</td></tr>
            ${order.discount ? html`<tr><td class="text-muted">Discount</td><td class="text-end text-success">−${money(order.discount, { cents: true })}</td></tr>` : ''}
            <tr class="fs-6"><td class="fw-bold pt-2">Total</td><td class="text-end fw-bold pt-2">${money(order.total, { cents: true })}</td></tr>
        </table>`
}

function footer(order) {
    const next = NEXT_STATUS[order.status] || []
    const buttons = next.map((status) => {
        const style = DESTRUCTIVE.has(status) ? 'btn-outline-danger' : 'btn-primary'
        return html`<button type="button" class="btn ${style}" data-status="${status}">${ACTION_LABEL[status]}</button>`
    })
    return html`
        <span class="me-auto small text-muted">${next.length ? 'Update status:' : 'No further status changes.'}</span>
        ${buttons}
        <button type="button" class="btn btn-light-secondary" data-bs-dismiss="modal">Close</button>`
}

function render() {
    const { order, context } = state
    modalEl.querySelector('.modal-title').innerHTML = String(html`Order ${order.id} ${statusBadge(order.status)}`)
    modalEl.querySelector('.modal-body').innerHTML = String(body(order, context))
    modalEl.querySelector('.modal-footer').innerHTML = String(footer(order))
}

async function onFooterClick(e) {
    const btn = e.target.closest('[data-status]')
    if (!btn || !state) return
    const status = btn.dataset.status

    // Cancelling and refunding need a second click to confirm.
    if (DESTRUCTIVE.has(status) && btn.dataset.confirm !== 'yes') {
        btn.dataset.confirm = 'yes'
        btn.classList.replace('btn-outline-danger', 'btn-danger')
        btn.textContent = `Click again to ${ACTION_LABEL[status].toLowerCase()}`
        setTimeout(() => {
            if (!btn.isConnected) return
            btn.dataset.confirm = ''
            btn.classList.replace('btn-danger', 'btn-outline-danger')
            btn.textContent = ACTION_LABEL[status]
        }, 4000)
        return
    }

    const buttons = modalEl.querySelectorAll('.modal-footer [data-status]')
    buttons.forEach((b) => (b.disabled = true))
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Saving…'
    try {
        const updated = await updateOrderStatus(state.order.id, status)
        state.order = updated
        render()
        state.onUpdated?.(updated)
        showToast(`Order ${updated.id} is now ${ORDER_STATUS[status].label.toLowerCase()}.`)
    } catch (err) {
        console.error(err)
        showToast(`Could not update order: ${err.message}`, 'danger')
        render()
    }
}

/**
 * @param {object} order
 * @param {{ customersById: Map, productsById: Map, onUpdated?: (order) => void }} options
 */
export function openOrderModal(order, { customersById, productsById, onUpdated } = {}) {
    ensureModal()
    state = { order, context: { customersById, productsById }, onUpdated, opener: document.activeElement }
    render()
    modal.show()
}
