// Shared UI pieces built on Mazer/Bootstrap classes: status badges, avatars,
// trend chips, toasts, error and empty states.

import { html, raw, initials, colorFor, percent } from './format.js'

export const ORDER_STATUS = {
    pending: { label: 'Pending', color: 'warning', icon: 'hourglass-split' },
    processing: { label: 'Processing', color: 'info', icon: 'gear' },
    shipped: { label: 'Shipped', color: 'primary', icon: 'truck' },
    delivered: { label: 'Delivered', color: 'success', icon: 'check2-circle' },
    cancelled: { label: 'Cancelled', color: 'secondary', icon: 'x-circle' },
    refunded: { label: 'Refunded', color: 'danger', icon: 'arrow-counterclockwise' },
}

/** Which status an order may move to next. The order modal only offers these. */
export const NEXT_STATUS = {
    pending: ['processing', 'cancelled'],
    processing: ['shipped', 'cancelled'],
    shipped: ['delivered'],
    delivered: ['refunded'],
    cancelled: [],
    refunded: [],
}

export function statusBadge(status) {
    const s = ORDER_STATUS[status] || { label: status, color: 'secondary', icon: 'question-circle' }
    return html`<span class="badge bg-light-${s.color}"><i class="bi bi-${s.icon} me-1" aria-hidden="true"></i>${s.label}</span>`
}

export function avatar(name, size = '') {
    return html`<span class="initials-avatar ${size} bg-light-${colorFor(name)}" aria-hidden="true">${initials(name)}</span>`
}

/** Green/red chip with the % change, or a grey "n/a" when there is nothing fair to compare with. */
export function trendChip(change, { invert = false } = {}) {
    if (change === null || !Number.isFinite(change)) {
        return html`<span class="trend trend-flat" title="Not enough data for the previous period">n/a</span>`
    }
    const rounded = Math.round(change * 10) / 10
    if (rounded === 0) return html`<span class="trend trend-flat">0%</span>`
    const up = rounded > 0
    const good = invert ? !up : up
    return html`<span class="trend ${good ? 'trend-up' : 'trend-down'}">
        <i class="bi bi-arrow-${up ? 'up' : 'down'}-short" aria-hidden="true"></i>${percent(Math.abs(rounded))}
        <span class="visually-hidden">${up ? 'increase' : 'decrease'}</span></span>`
}

export function emptyState(message, icon = 'inbox') {
    return html`<div class="empty-state"><i class="bi bi-${icon}" aria-hidden="true"></i>${message}</div>`
}

/** Replace `el`'s content with an error box and an optional Retry button. */
export function renderError(el, { title = 'Could not load data', error, onRetry } = {}) {
    const isFile = window.location.protocol === 'file:'
    el.innerHTML = String(html`
        <div class="alert alert-light-danger mb-0" role="alert">
            <h6 class="alert-heading mb-1"><i class="bi bi-exclamation-triangle-fill me-1"></i>${title}</h6>
            <p class="mb-2 small">${error?.message || 'Unknown error'}</p>
            ${isFile ? html`<p class="mb-2 small">Pages opened straight from disk cannot load data. Run <code>npm run dev</code> and open the local URL.</p>` : ''}
            ${onRetry ? raw('<button type="button" class="btn btn-sm btn-danger" data-action="retry"><i class="bi bi-arrow-repeat me-1"></i>Retry</button>') : ''}
        </div>`)
    if (onRetry) el.querySelector('[data-action="retry"]').addEventListener('click', onRetry, { once: true })
}

/** Small Bootstrap toast in the bottom-right corner. */
export function showToast(message, variant = 'success') {
    let container = document.querySelector('.store-toasts')
    if (!container) {
        container = document.createElement('div')
        container.className = 'toast-container position-fixed bottom-0 end-0 p-3 store-toasts'
        document.body.appendChild(container)
    }
    const icon = { success: 'check-circle-fill', danger: 'exclamation-octagon-fill', info: 'info-circle-fill' }[variant] || 'info-circle-fill'
    const wrapper = document.createElement('div')
    wrapper.innerHTML = String(html`
        <div class="toast align-items-center text-bg-${variant} border-0" role="status" aria-live="polite" aria-atomic="true">
            <div class="d-flex">
                <div class="toast-body"><i class="bi bi-${icon} me-2" aria-hidden="true"></i>${message}</div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
            </div>
        </div>`)
    const toastEl = wrapper.firstElementChild
    container.appendChild(toastEl)
    toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove())
    new window.bootstrap.Toast(toastEl, { delay: 4000 }).show()
}

/** Keep the URL query in sync with filters, without adding history entries. */
export function updateQuery(params) {
    const url = new URL(window.location.href)
    for (const [key, value] of Object.entries(params)) {
        if (value === '' || value === null || value === undefined) url.searchParams.delete(key)
        else url.searchParams.set(key, value)
    }
    window.history.replaceState(null, '', url)
}

/** Run `fn` at most once every `wait` ms while the user is typing. */
export function debounce(fn, wait = 200) {
    let timer
    return (...args) => {
        clearTimeout(timer)
        timer = setTimeout(() => fn(...args), wait)
    }
}
