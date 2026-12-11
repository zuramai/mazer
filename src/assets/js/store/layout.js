// Fills the shared top bar (layouts/master.html) on every page:
// signed-in user, notifications, and a badge that says where the data came from.

import { getStore, getNotifications, getDataSource, SOURCE_LABELS } from './api.js'
import { configureFormat, html, initials, timeAgo } from './format.js'

const SEEN_KEY = 'acme:seen-notifications'
const NOTIFICATION_STYLE = {
    order: { color: 'primary', icon: 'cart-check' },
    customer: { color: 'success', icon: 'person-plus' },
    warning: { color: 'warning', icon: 'exclamation-triangle' },
    danger: { color: 'danger', icon: 'x-octagon' },
}

function renderUser(user) {
    for (const el of document.querySelectorAll('[data-user]')) {
        const field = el.dataset.user
        el.textContent = field === 'initials' ? initials(user.name) : user[field] || ''
    }
}

function renderNotifications(notifications, now) {
    const menu = document.getElementById('notification-menu')
    const badge = document.getElementById('notification-count')
    if (!menu) return

    const items = notifications.map((n) => {
        const style = NOTIFICATION_STYLE[n.type] || NOTIFICATION_STYLE.order
        return html`
            <li class="dropdown-item notification-item">
                <a class="d-flex align-items-center gap-3" href="${n.link || '#'}">
                    <span class="notification-icon text-bg-${style.color}"><i class="bi bi-${style.icon}" aria-hidden="true"></i></span>
                    <span class="notification-text">
                        <span class="d-block font-bold">${n.title}</span>
                        <span class="d-block text-sm text-muted">${n.text}</span>
                        <span class="d-block text-sm text-muted">${timeAgo(n.date, now)}</span>
                    </span>
                </a>
            </li>`
    })
    menu.innerHTML = String(html`
        <li class="dropdown-header d-flex justify-content-between align-items-center">
            <h6 class="mb-0">Notifications</h6>
            <span class="badge bg-light-primary">${notifications.length}</span>
        </li>
        ${items.length ? items : html`<li><span class="dropdown-item-text text-muted">You're all caught up.</span></li>`}`)

    // Unread = not yet seen in this browser. Opening the menu marks all as seen.
    const seen = new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'))
    const unread = notifications.filter((n) => !seen.has(n.id)).length
    if (badge && unread) {
        badge.textContent = unread
        badge.classList.remove('d-none')
        badge.parentElement.setAttribute('aria-label', `Notifications, ${unread} unread`)
    }
    menu.parentElement.addEventListener('shown.bs.dropdown', () => {
        localStorage.setItem(SEEN_KEY, JSON.stringify(notifications.map((n) => n.id)))
        badge?.classList.add('d-none')
        badge?.parentElement.setAttribute('aria-label', 'Notifications')
    })
}

function renderSource(source) {
    const badge = document.getElementById('data-source-badge')
    if (!badge) return
    badge.innerHTML = String(html`<i class="bi bi-${source === 'api' ? 'hdd-network' : 'filetype-json'} me-1" aria-hidden="true"></i>Data: ${SOURCE_LABELS[source]}`)
    badge.classList.remove('d-none')
}

async function init() {
    if (!document.querySelector('.store-topbar')) return

    // Keep the search box filled in when we land on a search result.
    const q = new URLSearchParams(window.location.search).get('q')
    const search = document.querySelector('.topbar-search input[name="q"]')
    if (q && search) search.value = q

    try {
        const [{ store, user, meta }, notifications, source] = await Promise.all([
            getStore(),
            getNotifications(),
            getDataSource(),
        ])
        configureFormat(store)
        renderUser(user)
        renderNotifications(notifications, meta.generatedAt)
        renderSource(source)
    } catch (err) {
        console.error('[top bar]', err)
        const menu = document.getElementById('notification-menu')
        if (menu) menu.innerHTML = '<li><span class="dropdown-item-text text-danger">Could not load notifications.</span></li>'
    }
}

init()
