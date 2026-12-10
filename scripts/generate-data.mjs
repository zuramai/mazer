// Generates src/assets/static/data/data.json — the sample data the dashboard binds to.
//
// The data is fake but realistic: sales grow over the year, peak in Nov/Dec,
// dip at weekends, and some customers buy again and again. A fixed seed makes
// the output the same on every run, so the committed file can be rebuilt.
//
// Usage: node scripts/generate-data.mjs

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/assets/static/data/data.json')

// "Today" for the data set. The dashboard measures every period from here,
// not from the real clock, so the numbers never go stale.
const NOW = new Date('2026-12-10T18:00:00Z')
const START = new Date('2025-11-01T00:00:00Z')
const DAY = 86400000
const LOW_STOCK_THRESHOLD = 10

// ---- seeded random helpers (mulberry32) --------------------------------------
let seed = Number(process.env.SEED) || 2024 // fixed seed -> same file every run
function rand() {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const randInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min
const pick = (list) => list[Math.floor(rand() * list.length)]
function weighted(entries) {
    const total = entries.reduce((sum, [, w]) => sum + w, 0)
    let r = rand() * total
    for (const [value, w] of entries) {
        if ((r -= w) <= 0) return value
    }
    return entries[entries.length - 1][0]
}
const round2 = (n) => Math.round(n * 100) / 100
const iso = (d) => d.toISOString().replace('.000Z', 'Z')

// ---- products ----------------------------------------------------------------
// [name, category, price, icon, popularity]
const PRODUCT_LIST = [
    ['Wireless Noise-Cancelling Headphones', 'Electronics', 189.0, 'headphones', 9],
    ['Fitness Smartwatch S2', 'Electronics', 149.0, 'smartwatch', 8],
    ['Portable Bluetooth Speaker', 'Electronics', 59.0, 'speaker', 7],
    ['Mechanical Keyboard TKL', 'Electronics', 99.0, 'keyboard', 5],
    ['Ergonomic Wireless Mouse', 'Electronics', 39.0, 'mouse', 6],
    ['USB-C Fast Charger 65W', 'Electronics', 35.0, 'plug', 7],
    ['Action Camera 4K', 'Electronics', 229.0, 'camera', 3],
    ['Ceramic Pour-Over Coffee Set', 'Home & Kitchen', 42.0, 'cup-hot', 6],
    ['Smart LED Desk Lamp', 'Home & Kitchen', 54.0, 'lamp', 5],
    ['Insulated Steel Water Bottle', 'Home & Kitchen', 24.0, 'droplet', 9],
    ['Cast Iron Skillet 10"', 'Home & Kitchen', 36.0, 'fire', 4],
    ['Aroma Diffuser', 'Home & Kitchen', 29.0, 'flower1', 4],
    ['Everyday Cotton Hoodie', 'Apparel', 48.0, 'person-standing', 8],
    ['Running Shoes Air Lite', 'Apparel', 89.0, 'lightning-charge', 7],
    ['Merino Wool Beanie', 'Apparel', 22.0, 'snow', 5],
    ['Rain Shell Jacket', 'Apparel', 119.0, 'umbrella', 4],
    ['Yoga Mat Pro 6mm', 'Fitness', 45.0, 'heart-pulse', 6],
    ['Adjustable Dumbbell Set', 'Fitness', 159.0, 'trophy', 3],
    ['Resistance Bands Kit', 'Fitness', 19.0, 'bezier2', 6],
    ['Foam Roller', 'Fitness', 27.0, 'record-circle', 4],
    ['Canvas Travel Backpack', 'Accessories', 69.0, 'backpack', 7],
    ['Polarized Sunglasses', 'Accessories', 79.0, 'sunglasses', 5],
    ['Leather Card Wallet', 'Accessories', 34.0, 'wallet2', 6],
    ['Minimalist Wrist Watch', 'Accessories', 129.0, 'watch', 4],
]
const CATEGORY_CODES = { Electronics: 'EL', 'Home & Kitchen': 'HK', Apparel: 'AP', Fitness: 'FT', Accessories: 'AC' }

const products = PRODUCT_LIST.map(([name, category, price, icon, popularity], i) => {
    const code = CATEGORY_CODES[category]
    // A few items are deliberately low or out of stock so the alerts have something to show.
    const stock = [4, 11, 17].includes(i) ? 0 : [2, 9, 13, 21].includes(i) ? randInt(2, LOW_STOCK_THRESHOLD) : randInt(18, 240)
    return {
        id: `P-${1001 + i}`,
        sku: `ACM-${code}-${String(i + 1).padStart(3, '0')}`,
        name,
        category,
        price,
        stock,
        rating: round2(3.6 + rand() * 1.3),
        reviews: randInt(12, 940),
        icon,
        popularity,
        createdAt: iso(new Date(START.getTime() - randInt(30, 400) * DAY)),
    }
})

// ---- customers ---------------------------------------------------------------
const FIRST = ['Aarav', 'Maya', 'Liam', 'Sofia', 'Noah', 'Ava', 'Ethan', 'Zara', 'Lucas', 'Emma', 'Kenji', 'Priya',
    'Mateo', 'Chloe', 'Omar', 'Hannah', 'Leo', 'Isla', 'Arjun', 'Mia', 'Daniel', 'Yuki', 'Felix', 'Nora', 'Samuel',
    'Aisha', 'Oliver', 'Lena', 'Ravi', 'Grace', 'Hugo', 'Elena', 'Jonas', 'Amara', 'Theo', 'Ines', 'Marcus', 'Ana']
const LAST = ['Sharma', 'Patel', 'Johnson', 'Garcia', 'Müller', 'Smith', 'Tanaka', 'Brown', 'Martin', 'Silva', 'Khan',
    'Wilson', 'Dubois', 'Nguyen', 'Lee', 'Fischer', 'Taylor', 'Rossi', 'Kumar', 'Clarke', 'Sato', 'Lopez', 'Walker',
    'Bauer', 'Evans', 'Iyer', 'Moreau', 'Hughes', 'Becker', 'Reyes']
const LOCATIONS = [
    ['United States', ['New York', 'Austin', 'Seattle', 'Chicago', 'Denver'], 34],
    ['India', ['Bengaluru', 'Mumbai', 'Delhi', 'Pune'], 13],
    ['United Kingdom', ['London', 'Manchester', 'Bristol'], 12],
    ['Germany', ['Berlin', 'Munich', 'Hamburg'], 10],
    ['Canada', ['Toronto', 'Vancouver', 'Montreal'], 9],
    ['Australia', ['Sydney', 'Melbourne'], 8],
    ['France', ['Paris', 'Lyon'], 7],
    ['Japan', ['Tokyo', 'Osaka'], 7],
]

const usedNames = new Set()
const customers = []
for (let i = 0; i < 150; i++) {
    let first, last
    do {
        first = pick(FIRST)
        last = pick(LAST)
    } while (usedNames.has(first + last))
    usedNames.add(first + last)
    const [country, cities] = weighted(LOCATIONS.map((loc) => [loc, loc[2]]))
    // About a quarter joined before the data window; the rest sign up over the year, faster later on.
    const joined = i < 38
        ? new Date(START.getTime() - randInt(20, 500) * DAY)
        : new Date(START.getTime() + Math.pow(rand(), 0.8) * (NOW.getTime() - START.getTime() - DAY))
    joined.setUTCHours(randInt(7, 21), randInt(0, 59), 0, 0)
    const emailName = `${first}.${last}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    customers.push({
        id: '', // set after sorting by join date
        name: `${first} ${last}`,
        email: `${emailName}@example.com`,
        city: pick(cities),
        country,
        joinedAt: iso(joined),
        // Hidden weight: how often this person buys. Not written to the file.
        _loyalty: Math.pow(rand(), 2.2) * 6 + 0.3,
    })
}
customers.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))
customers.forEach((c, i) => (c.id = `C-${1001 + i}`))

// ---- orders ------------------------------------------------------------------
const PAYMENTS = [['Credit card', 55], ['PayPal', 24], ['Bank transfer', 11], ['Cash on delivery', 10]]
const productWeights = products.map((p) => [p, p.popularity])

function statusForAge(ageDays) {
    if (ageDays < 1) return weighted([['pending', 60], ['processing', 40]])
    if (ageDays < 3) return weighted([['pending', 15], ['processing', 50], ['shipped', 30], ['cancelled', 5]])
    if (ageDays < 7) return weighted([['processing', 10], ['shipped', 55], ['delivered', 30], ['cancelled', 5]])
    if (ageDays < 12) return weighted([['shipped', 25], ['delivered', 68], ['cancelled', 4], ['refunded', 3]])
    return weighted([['delivered', 90], ['cancelled', 4], ['refunded', 6]])
}

const orders = []
for (let t = START.getTime(); t <= NOW.getTime(); t += DAY) {
    const day = new Date(t)
    const progress = (t - START.getTime()) / (NOW.getTime() - START.getTime())
    const month = day.getUTCMonth()
    const season = month === 10 ? 1.35 : month === 11 ? 1.5 : month === 0 ? 0.85 : 1
    const weekday = [0, 6].includes(day.getUTCDay()) ? 0.75 : 1.08
    const expected = (1.1 + progress * 1.4) * season * weekday
    let count = Math.floor(expected) + (rand() < expected % 1 ? 1 : 0)
    if (rand() < 0.15) count += 1

    for (let n = 0; n < count; n++) {
        const placed = new Date(t)
        placed.setUTCHours(randInt(6, 22), randInt(0, 59), randInt(0, 59), 0)
        if (placed > NOW) continue
        const eligible = customers.filter((c) => new Date(c.joinedAt) <= placed)
        if (!eligible.length) continue
        const customer = weighted(eligible.map((c) => [c, c._loyalty]))

        const lineCount = weighted([[1, 60], [2, 30], [3, 10]])
        const items = []
        for (let l = 0; l < lineCount; l++) {
            const product = weighted(productWeights)
            if (items.some((it) => it.productId === product.id)) continue
            items.push({ productId: product.id, quantity: weighted([[1, 75], [2, 20], [3, 5]]), unitPrice: product.price })
        }
        const subtotal = round2(items.reduce((sum, it) => sum + it.quantity * it.unitPrice, 0))
        const shipping = subtotal >= 75 ? 0 : 6.99
        const coupon = rand() < 0.14 ? pick(['WELCOME10', 'SAVE10']) : null
        const discount = coupon ? round2(subtotal * 0.1) : 0
        const ageDays = (NOW.getTime() - placed.getTime()) / DAY

        orders.push({
            id: '',
            customerId: customer.id,
            date: iso(placed),
            status: statusForAge(ageDays),
            paymentMethod: weighted(PAYMENTS),
            items,
            subtotal,
            shipping,
            discount,
            coupon,
            total: round2(subtotal + shipping - discount),
        })
    }
}
orders.sort((a, b) => a.date.localeCompare(b.date))
orders.forEach((o, i) => (o.id = `ORD-${10001 + i}`))

// ---- store, user, notifications ----------------------------------------------
const isRevenue = (o) => !['cancelled', 'refunded'].includes(o.status)
const revenueByMonth = {}
for (const o of orders.filter(isRevenue)) {
    const key = o.date.slice(0, 7)
    revenueByMonth[key] = (revenueByMonth[key] || 0) + o.total
}
// Target = average of the last 3 full months + 15%, rounded to 500.
const lastFullMonths = Object.entries(revenueByMonth).filter(([k]) => k !== NOW.toISOString().slice(0, 7)).slice(-3)
const avgMonth = lastFullMonths.reduce((s, [, v]) => s + v, 0) / lastFullMonths.length
const monthlyRevenueTarget = Math.round((avgMonth * 1.15) / 500) * 500

const customerById = Object.fromEntries(customers.map((c) => [c.id, c]))
const hoursAgo = (h) => iso(new Date(NOW.getTime() - h * 3600000))
const notifications = []
orders.filter((o) => o.status === 'pending').slice(-2).forEach((o) => notifications.push({
    id: `N-${o.id}`, type: 'order', title: `New order ${o.id}`,
    text: `${customerById[o.customerId].name} · ${o.items.length} item(s)`, link: `orders.html?q=${o.id}`, date: o.date,
}))
products.filter((p) => p.stock === 0).slice(0, 2).forEach((p, i) => notifications.push({
    id: `N-OOS-${p.id}`, type: 'danger', title: 'Out of stock', text: p.name, link: 'products.html?stock=out', date: hoursAgo(5 + i * 9),
}))
products.filter((p) => p.stock > 0 && p.stock <= LOW_STOCK_THRESHOLD).slice(0, 2).forEach((p, i) => notifications.push({
    id: `N-LOW-${p.id}`, type: 'warning', title: `Low stock: ${p.stock} left`, text: p.name, link: 'products.html?stock=low', date: hoursAgo(14 + i * 20),
}))
const newest = customers[customers.length - 1]
notifications.push({
    id: `N-${newest.id}`, type: 'customer', title: 'New customer', text: `${newest.name} joined from ${newest.city}`,
    link: `customers.html?q=${encodeURIComponent(newest.name)}`, date: newest.joinedAt,
})
notifications.sort((a, b) => b.date.localeCompare(a.date))

const data = {
    meta: {
        version: 1,
        generatedAt: iso(NOW),
        description: 'Sample data for the Acme Store admin dashboard. Generated by scripts/generate-data.mjs.',
        lowStockThreshold: LOW_STOCK_THRESHOLD,
    },
    store: {
        name: 'Acme Store',
        currency: 'USD',
        locale: 'en-US',
        timezone: 'UTC',
        monthlyRevenueTarget,
    },
    user: { name: 'Alex Morgan', role: 'Store Manager', email: 'alex.morgan@example.com' },
    notifications,
    products: products.map(({ popularity, ...p }) => p),
    customers: customers.map(({ _loyalty, ...c }) => c),
    orders,
}

// Pretty-print the top level, but keep each array entry on one line,
// so the file stays readable without being 20,000 lines long.
const lines = ['{']
const keys = Object.keys(data)
keys.forEach((key, k) => {
    const value = data[key]
    const comma = k < keys.length - 1 ? ',' : ''
    if (Array.isArray(value)) {
        lines.push(`  "${key}": [`)
        value.forEach((item, i) => lines.push(`    ${JSON.stringify(item)}${i < value.length - 1 ? ',' : ''}`))
        lines.push(`  ]${comma}`)
    } else {
        lines.push(`  "${key}": ${JSON.stringify(value, null, 2).replace(/\n/g, '\n  ')}${comma}`)
    }
})
lines.push('}')

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true })
fs.writeFileSync(OUT_FILE, lines.join('\n') + '\n')
JSON.parse(fs.readFileSync(OUT_FILE, 'utf8')) // fail loudly if the output is not valid JSON

console.log(`Wrote ${path.relative(process.cwd(), OUT_FILE)}`)
console.log(`  ${products.length} products, ${customers.length} customers, ${orders.length} orders, ${notifications.length} notifications`)
console.log(`  monthly revenue target: ${monthlyRevenueTarget}`)
