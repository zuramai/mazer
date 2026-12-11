// Formatting helpers and a small, safe HTML template tag.
//
// Every value that comes from data.json or the API goes through `html```,
// which escapes it. Only values wrapped in raw() are inserted as HTML, so a
// customer called "<img onerror=...>" is shown as text, never run as code.

const settings = { locale: 'en-US', currency: 'USD', timeZone: 'UTC' }

/** Use the store's locale, currency and time zone for all formatting. */
export function configureFormat({ locale, currency, timezone } = {}) {
    if (locale) settings.locale = locale
    if (currency) settings.currency = currency
    if (timezone) settings.timeZone = timezone
}

const numberFormat = (options) => new Intl.NumberFormat(settings.locale, options)
const dateFormat = (options) => new Intl.DateTimeFormat(settings.locale, { timeZone: settings.timeZone, ...options })

/** $1,234 — or $1,234.50 with { cents: true }. */
export function money(value, { cents = false } = {}) {
    const digits = cents ? 2 : 0
    return numberFormat({
        style: 'currency',
        currency: settings.currency,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    }).format(value)
}

/** $12.4K — for chart axes and tight spaces. */
export function compactMoney(value) {
    return numberFormat({ style: 'currency', currency: settings.currency, notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

export const number = (value) => numberFormat({ maximumFractionDigits: 0 }).format(value)
export const percent = (value, digits = 1) => numberFormat({ style: 'percent', maximumFractionDigits: digits }).format(value / 100)

export const date = (value) => dateFormat({ dateStyle: 'medium' }).format(new Date(value))
export const dateTime = (value) => dateFormat({ dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
export const shortDate = (value) => dateFormat({ month: 'short', day: 'numeric' }).format(new Date(value))
export const monthName = (value) => dateFormat({ month: 'short' }).format(new Date(value))

/** "5 minutes ago", "3 days ago". `now` is the data set's own "today". */
export function timeAgo(value, now) {
    const seconds = (new Date(value).getTime() - new Date(now).getTime()) / 1000
    const rtf = new Intl.RelativeTimeFormat(settings.locale, { numeric: 'auto' })
    const steps = [
        ['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60],
    ]
    for (const [unit, size] of steps) {
        if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit)
    }
    return 'just now'
}

/** "Maya Johnson" -> "MJ" */
export function initials(name = '') {
    return name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join('')
}

const AVATAR_COLORS = ['primary', 'success', 'info', 'warning', 'danger', 'secondary']

/** Same input -> same colour, so a customer keeps their avatar colour on every page. */
export function colorFor(key = '') {
    let hash = 0
    for (const ch of String(key)) hash = (hash * 31 + ch.charCodeAt(0)) | 0
    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

// ---- safe HTML ------------------------------------------------------------------

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (ch) => ESCAPES[ch])

class SafeHtml {
    constructor(value) {
        this.value = value
    }
    toString() {
        return this.value
    }
}

/** Mark a string as trusted HTML. Use only for markup you wrote, never for data. */
export const raw = (value) => new SafeHtml(String(value))

function renderValue(value) {
    if (value instanceof SafeHtml) return value.value
    if (Array.isArray(value)) return value.map(renderValue).join('')
    if (value === null || value === undefined || value === false) return ''
    return escapeHtml(value)
}

/**
 * Template tag: html`<td>${customer.name}</td>` escapes the name.
 * Nested html`` results and arrays of them are inserted as-is.
 */
export function html(strings, ...values) {
    let out = strings[0]
    values.forEach((value, i) => {
        out += renderValue(value) + strings[i + 1]
    })
    return new SafeHtml(out)
}
