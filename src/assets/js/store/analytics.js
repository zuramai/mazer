// Business logic for the dashboard: periods, KPIs, chart series, rankings and
// customer segments. Pure functions only (no DOM, no fetch), so every number on
// screen can be traced back to one function here.
//
// Rules used everywhere:
// - Revenue = sum of order totals, excluding cancelled and refunded orders.
// - "Orders" counts every order placed in the period, whatever its status.
// - Average order value = revenue / number of orders that count as revenue.
// - Periods are measured back from the data set's own "today" (meta.generatedAt),
//   in UTC, so the dashboard shows the same numbers on any day and in any time zone.

export const DAY = 86400000
const NOT_REVENUE = new Set(['cancelled', 'refunded'])
export const countsAsRevenue = (order) => !NOT_REVENUE.has(order.status)

const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0)

/** Midnight UTC of the given date, as a timestamp. */
export function dayStart(value) {
    const d = new Date(value)
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

export const PERIODS = {
    '7d': { label: 'Last 7 days', short: '7D', days: 7, bucket: 'day' },
    '30d': { label: 'Last 30 days', short: '30D', days: 30, bucket: 'day' },
    '90d': { label: 'Last 90 days', short: '90D', days: 90, bucket: 'week' },
    '12m': { label: 'Last 12 months', short: '12M', months: 12, bucket: 'month' },
}

/**
 * Start/end (end is exclusive) of a period ending "today", plus the previous
 * period to compare against. Day periods compare with the days just before;
 * the 12-month period compares with the same dates one year earlier.
 */
export function getRange(key, now) {
    const period = PERIODS[key] || PERIODS['30d']
    const end = dayStart(now) + DAY
    let start, prevStart, prevEnd
    if (period.days) {
        start = end - period.days * DAY
        prevEnd = start
        prevStart = start - period.days * DAY
    } else {
        const today = new Date(end - DAY)
        start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - (period.months - 1), 1)
        const s = new Date(start)
        const e = new Date(end)
        prevStart = Date.UTC(s.getUTCFullYear() - 1, s.getUTCMonth(), s.getUTCDate())
        prevEnd = Date.UTC(e.getUTCFullYear() - 1, e.getUTCMonth(), e.getUTCDate())
    }
    return { key, ...period, start, end, prevStart, prevEnd }
}

export const inRange = (value, start, end) => {
    const t = new Date(value).getTime()
    return t >= start && t < end
}

/** First day that has data. Comparisons before this day would be misleading. */
export const dataStart = (orders) => Math.min(...orders.map((o) => dayStart(o.date)))

function summarize(orders) {
    const paid = orders.filter(countsAsRevenue)
    const revenue = sum(paid, (o) => o.total)
    return { revenue, orders: orders.length, aov: paid.length ? revenue / paid.length : 0 }
}

/** % change, or null when there is no fair previous value to compare with. */
export function change(current, previous, comparable = true) {
    if (!comparable || !previous) return null
    return ((current - previous) / previous) * 100
}

/** The four KPI cards. Each has { value, previous, change }. */
export function computeKpis({ orders, customers, range, firstDay }) {
    const comparable = range.prevStart >= firstDay
    const current = summarize(orders.filter((o) => inRange(o.date, range.start, range.end)))
    const previous = summarize(orders.filter((o) => inRange(o.date, range.prevStart, range.prevEnd)))
    const newNow = customers.filter((c) => inRange(c.joinedAt, range.start, range.end)).length
    const newBefore = customers.filter((c) => inRange(c.joinedAt, range.prevStart, range.prevEnd)).length

    const kpi = (value, prev) => ({ value, previous: comparable ? prev : null, change: change(value, prev, comparable) })
    return {
        revenue: kpi(current.revenue, previous.revenue),
        orders: kpi(current.orders, previous.orders),
        aov: kpi(current.aov, previous.aov),
        newCustomers: kpi(newNow, newBefore),
    }
}

/** Revenue and order count per day, week or month across the period. */
export function salesSeries(orders, range) {
    const buckets = []
    if (range.bucket === 'month') {
        for (let d = new Date(range.start); d.getTime() < range.end; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
            buckets.push(d.getTime())
        }
    } else {
        const step = range.bucket === 'week' ? 7 * DAY : DAY
        for (let t = range.start; t < range.end; t += step) buckets.push(t)
    }

    const revenue = buckets.map(() => 0)
    const count = buckets.map(() => 0)
    for (const order of orders) {
        if (!inRange(order.date, range.start, range.end)) continue
        const t = new Date(order.date).getTime()
        // Last bucket whose start is <= the order time.
        let i = buckets.length - 1
        while (i > 0 && buckets[i] > t) i--
        count[i] += 1
        if (countsAsRevenue(order)) revenue[i] += order.total
    }
    return { buckets, revenue: revenue.map((v) => Math.round(v * 100) / 100), orders: count }
}

/** Product sales (item price x quantity) grouped by category, largest first. */
export function salesByCategory(orders, productsById) {
    const totals = new Map()
    for (const order of orders.filter(countsAsRevenue)) {
        for (const item of order.items) {
            const category = productsById.get(item.productId)?.category || 'Other'
            totals.set(category, (totals.get(category) || 0) + item.quantity * item.unitPrice)
        }
    }
    return [...totals].map(([category, revenue]) => ({ category, revenue })).sort((a, b) => b.revenue - a.revenue)
}

/** Units sold and product revenue for every product (paid orders only). */
export function productStats(orders) {
    const stats = new Map()
    for (const order of orders.filter(countsAsRevenue)) {
        for (const item of order.items) {
            const s = stats.get(item.productId) || { units: 0, revenue: 0 }
            s.units += item.quantity
            s.revenue += item.quantity * item.unitPrice
            stats.set(item.productId, s)
        }
    }
    return stats
}

export function topProducts(orders, productsById, limit = 5) {
    return [...productStats(orders)]
        .map(([id, s]) => ({ product: productsById.get(id), ...s }))
        .filter((row) => row.product)
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, limit)
}

/** Revenue by customer country, largest first. */
export function salesByCountry(orders, customersById) {
    const totals = new Map()
    for (const order of orders.filter(countsAsRevenue)) {
        const country = customersById.get(order.customerId)?.country || 'Unknown'
        totals.set(country, (totals.get(country) || 0) + order.total)
    }
    return [...totals].map(([country, revenue]) => ({ country, revenue })).sort((a, b) => b.revenue - a.revenue)
}

/** Revenue this calendar month against the monthly target, with a straight-line projection. */
export function monthToDate(orders, now, target) {
    const today = new Date(dayStart(now))
    const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)
    const end = today.getTime() + DAY
    const daysInMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)).getUTCDate()
    const daysElapsed = today.getUTCDate()
    const revenue = sum(orders.filter((o) => countsAsRevenue(o) && inRange(o.date, start, end)), (o) => o.total)
    const projected = (revenue / daysElapsed) * daysInMonth
    return {
        revenue,
        target,
        progress: target ? (revenue / target) * 100 : 0,
        projected,
        projectedProgress: target ? (projected / target) * 100 : 0,
        daysElapsed,
        daysInMonth,
        monthStart: start,
    }
}

/** Orders, spend and dates per customer id. Spend counts paid orders only. */
export function customerStats(orders) {
    const stats = new Map()
    for (const order of orders) {
        const s = stats.get(order.customerId) || { orders: 0, spent: 0, firstOrder: null, lastOrder: null }
        s.orders += 1
        if (countsAsRevenue(order)) s.spent += order.total
        if (!s.firstOrder || order.date < s.firstOrder) s.firstOrder = order.date
        if (!s.lastOrder || order.date > s.lastOrder) s.lastOrder = order.date
        stats.set(order.customerId, s)
    }
    return stats
}

export const SEGMENTS = {
    vip: { label: 'VIP', color: 'primary', rule: 'Spent $1,000 or more' },
    repeat: { label: 'Repeat', color: 'success', rule: '2 or more orders, ordered in the last 90 days' },
    new: { label: 'New', color: 'info', rule: 'Exactly 1 order, in the last 90 days' },
    'at-risk': { label: 'At risk', color: 'warning', rule: 'No order in the last 90 days' },
    prospect: { label: 'Prospect', color: 'secondary', rule: 'Signed up, no orders yet' },
}

/** Pick one segment per customer. Rules are checked in this order: prospect, VIP, at risk, repeat, new. */
export function segmentFor(stats, now) {
    if (!stats || stats.orders === 0) return 'prospect'
    if (stats.spent >= 1000) return 'vip'
    const daysSinceLast = (new Date(now) - new Date(stats.lastOrder)) / DAY
    if (daysSinceLast > 90) return 'at-risk'
    return stats.orders >= 2 ? 'repeat' : 'new'
}

/** Stock level of a product: "out", "low" or "ok". */
export function stockLevel(product, lowThreshold) {
    if (product.stock <= 0) return 'out'
    if (product.stock <= lowThreshold) return 'low'
    return 'ok'
}
