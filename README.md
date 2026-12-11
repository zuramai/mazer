# Acme Store Admin — a customised Mazer dashboard

Front-end assessment (Task 3). This repository is a fork of
[Mazer](https://github.com/zuramai/mazer), a free Bootstrap 5 admin template,
turned into a **sales dashboard for a fictional online shop, "Acme Store"**.

Every number on the store pages comes from external data: a sample
[`data.json`](src/assets/static/data/data.json), served either as a static file
or through a **mock REST API**. Nothing is hard-coded in the HTML.

**Live demo: <https://acme-store-admin.netlify.app/>**
(hosted on Netlify; there the data comes from `data.json`, because a static host
has no API. See [Deploy to Netlify](#deploy-to-netlify).)

![Dashboard](docs/screenshots/dashboard.png)

| Orders, with the order details modal | Products in dark mode |
|---|---|
| ![Order modal](docs/screenshots/order-modal.png) | ![Products, dark mode](docs/screenshots/products-dark.png) |

| Customers with the profile panel | Phone (390 px) |
|---|---|
| ![Customers](docs/screenshots/customers.png) | <img src="docs/screenshots/mobile.png" alt="Dashboard on a phone" width="260"> |

---

## Contents

1. [Quick start](#1-quick-start)
2. [What I changed](#2-what-i-changed)
3. [The four store pages](#3-the-four-store-pages)
4. [Data: `data.json` and the mock API](#4-data-datajson-and-the-mock-api)
5. [How the code works](#5-how-the-code-works)
6. [Business rules behind the numbers](#6-business-rules-behind-the-numbers)
7. [Quality: responsive, dark mode, accessibility, security](#7-quality-responsive-dark-mode-accessibility-security)
8. [How it was tested](#8-how-it-was-tested)
9. [Known limitations](#9-known-limitations)
10. [Credits](#10-credits)

---

## 1. Quick start

You need **Node.js 18 or newer** (Vite 5 needs it; 22 is tested, see
[`.nvmrc`](.nvmrc)) and **npm**. npm is the only package manager:
`package-lock.json` is committed, so every install gets the tested versions.

```bash
git clone https://github.com/nadeemshabir/mazer.git
cd mazer
npm install
npm run dev
```

Open <http://localhost:5173>. The store pages are at the top of the sidebar:
**Dashboard**, **Orders**, **Products**, **Customers**.

Other commands:

| Command | What it does |
|---|---|
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serves `dist/` locally, **with** the mock API |
| `npm run data` | Rebuilds `data.json` from `scripts/generate-data.mjs` (same output every time) |

> **Note:** do not open the HTML files straight from disk (`file://`).
> Browsers block `fetch()` there, so the pages show a "Could not load data"
> message. Use `npm run dev` or `npm run preview`.

### Deploy to Netlify

All settings are in [`netlify.toml`](netlify.toml), so nothing has to be typed
into the Netlify dashboard:

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Publish directory | `dist` |
| Node version | 22, from `.nvmrc` |
| `VITE_DATA_SOURCE` | `json`: Netlify only serves files, so the pages read `data.json` directly (see [4.1](#41-two-interchangeable-sources)) |
| Headers | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` |

Steps:

1. In Netlify: **Add new site → Import an existing project → GitHub**.
2. Pick this repository. Netlify fills in the settings from `netlify.toml`.
3. Click **Deploy**. The build takes a few minutes (Mazer has many demo pages).

Every push to `main` then deploys again.

---

## 2. What I changed

| Area | Change | Main files |
|---|---|---|
| **Install fix** | The original template did not install with npm 7+ (`ERESOLVE`, then a broken `husky install` script). Upgraded the two packages that caused it. Plain `npm install` now works. | `package.json` |
| **Theme** | New brand colour (violet `#6741d9`) from **one** SCSS variable. All "primary" shades and the hard-coded Mazer blues now derive from it, in light **and** dark mode. | `_variables.scss`, `themes/dark/_variables-dark.scss` |
| **Layout** | New top bar on every page: search, notifications, user menu, and a "Data: API / data.json" badge. Text logo that follows the theme. New sidebar section for the store pages. New footer. | `layouts/master.html`, `layouts/sidebar.html`, `sidebar-items.json`, `partials/footer.html` |
| **New components** | KPI cards with trend chips, reusable data table, order details modal, customer side panel (offcanvas), product cards, filter pills, toasts, loading skeletons, error and empty states. | `assets/scss/components/_store.scss`, `assets/js/store/` |
| **Pages** | Dashboard rebuilt; Orders, Products and Customers added. | `index.html`, `orders.html`, `products.html`, `customers.html` |
| **Data** | Sample `data.json`, its generator script, and a mock REST API (Vite plugin). | `src/assets/static/data/data.json`, `scripts/generate-data.mjs`, `mock-api.js` |
| **Deploy** | Netlify settings, a fixed Node version, and npm as the only package manager (`package-lock.json` committed, the old `yarn.lock` removed). | `netlify.toml`, `.nvmrc`, `package-lock.json` |

The original Mazer demo pages (components, forms, tables, charts…) are kept
under **"Mazer UI Kit"** in the sidebar. They pick up the new colours and top bar.

---

## 3. The four store pages

### Dashboard — `index.html`

- **Period switch** 7D / 30D / 90D / 12M. The choice is kept in the URL (`?period=90d`).
- **4 KPI cards:** revenue, orders, average order value, new customers.
  Each shows the % change against the previous period of the same length.
- **Revenue & orders chart** (bars + line, two axes). Daily, weekly or monthly
  buckets, depending on the period.
- **Sales by category** (donut), **top 5 products**, **sales by country**.
- **Monthly target:** this month's revenue against the target, plus a
  projection for the full month.
- **Recent orders:** click a row (or press Enter) to open the **order details
  modal**. There you can move the order to its next status.

### Orders — `orders.html`

- Status pills with live counts (they respect the other filters).
- Search by order id, customer name or email. Filter by date. Choose rows per page.
- Sortable columns and pagination (reusable `DataTable` component).
- **Export CSV** of exactly the rows that match the filters.
- Filters live in the URL (`?q=`, `?status=`, `?period=`, `?customer=`).
  So the top-bar search, the notification links and the customer panel can
  all link to a filtered view.

### Products — `products.html`

- Summary: number of products, inventory value, low stock, out of stock.
- Product cards: price, rating, units sold and revenue (last 12 months),
  and a stock bar.
- Search, category, stock level and sort. Kept in the URL
  (`?stock=low` is where the "Low stock" notification points).

### Customers — `customers.html`

- Summary: customers, new in 30 days, repeat rate, average lifetime value.
- Each customer is in **one segment**: VIP, Repeat, New, At risk or Prospect.
  The segment comes from their orders. The rule is shown when you pick a segment.
- Click a customer to open a **side panel** with their stats, recent orders
  and a link to all their orders.

---

## 4. Data: `data.json` and the mock API

### 4.1 Two interchangeable sources

The pages never call `fetch()` themselves. They call functions in
[`api.js`](src/assets/js/store/api.js), such as `getOrders()`. Those functions
return the **same shapes** from either source:

| Source | When it is used | How it works |
|---|---|---|
| **Mock REST API** (`/api/...`) | `npm run dev` and `npm run preview` | [`mock-api.js`](mock-api.js) is a Vite plugin. It reads `data.json` and answers HTTP requests. |
| **Static `data.json`** | Static hosting (Netlify, GitHub Pages…), where there is no API | `api.js` downloads the file once and answers every call from memory. |

**Which one is used?** By default `auto`: `api.js` tries the API first. If the
API is not there, it uses `data.json`. The badge in the top bar shows the
result.

A build can change the default with the `VITE_DATA_SOURCE` environment
variable (`auto`, `api` or `json`). The Netlify build sets `json`, because a
static host has no API, so asking it first would only fail.

You can also force a source in the URL:

- `?source=api` — API only (shows an error if the API is missing)
- `?source=json` — `data.json` only
- `?source=auto` — the default

The choice is remembered for the browser tab.

### 4.2 API endpoints

| Method | Endpoint | Returns |
|---|---|---|
| GET | `/api/store` | `{ store, user, meta }` |
| GET | `/api/notifications` | `Notification[]` |
| GET | `/api/products` | `Product[]` |
| GET | `/api/customers` | `Customer[]` |
| GET | `/api/orders` | `Order[]` |
| GET | `/api/orders/:id` | `Order`, or `404` |
| PATCH | `/api/orders/:id` | Body `{ "status": "shipped" }`. Returns the updated `Order`; `400` for a bad status or bad JSON; `404` for an unknown id. |

The mock API adds a 250 ms delay, so the loading states are visible.

**To use a real backend:** serve these endpoints under `/api` (or change
`API_BASE` in `api.js`). No page code needs to change.

### 4.3 Data shape

| Field | Contents |
|---|---|
| `meta` | `generatedAt` (the data set's "today"), `lowStockThreshold` |
| `store` | `name`, `currency`, `locale`, `timezone`, `monthlyRevenueTarget` |
| `user` | Signed-in user shown in the top bar |
| `notifications[]` | `id`, `type`, `title`, `text`, `link`, `date` |
| `products[]` | `id`, `sku`, `name`, `category`, `price`, `stock`, `rating`, `reviews`, `icon` |
| `customers[]` | `id`, `name`, `email`, `city`, `country`, `joinedAt` |
| `orders[]` | `id`, `customerId`, `date`, `status`, `paymentMethod`, `items[]` (`productId`, `quantity`, `unitPrice`), `subtotal`, `shipping`, `discount`, `coupon`, `total` |

The file holds 24 products, 150 customers and 854 orders from Nov 2025 to
Dec 2026. It is **made up**: all names are fictional and all emails use the
reserved `example.com` domain. [`generate-data.mjs`](scripts/generate-data.mjs)
uses a fixed random seed, so `npm run data` always writes the same file. The
data has growth, a November peak, quieter weekends and repeat buyers, so the
charts look realistic.

---

## 5. How the code works

### 5.1 Files

```
mock-api.js                      Mock REST API (Vite plugin)
scripts/generate-data.mjs        Builds data.json
src/
├── index.html, orders.html,     Page templates (Nunjucks, extend layouts/master.html)
│   products.html, customers.html
├── layouts/master.html          Top bar + loads layout.js on every page
├── assets/static/data/data.json Sample data
├── assets/scss/components/_store.scss   Styles for all new components
└── assets/js/store/
    ├── api.js            Data access: API or data.json, same shapes
    ├── analytics.js      Business rules, pure functions (no DOM)
    ├── format.js         Intl money/date helpers + escaping html`` template tag
    ├── ui.js             Badges, avatars, trend chips, toasts, errors
    ├── charts.js         ApexCharts wrapper, follows dark mode
    ├── layout.js         Fills the top bar (user, notifications, data badge)
    ├── components/
    │   ├── data-table.js     Sort / filter / paginate / row click
    │   └── order-modal.js    Order details + status changes
    └── pages/            One small module per page, only wiring
        ├── dashboard.js  ├── orders.js  ├── products.js  └── customers.js
```

### 5.2 Flow of one page

1. Nunjucks renders the HTML. It includes **loading skeletons**, so the layout
   does not jump when data arrives.
2. The page module calls `loadStoreData()`. This loads store, orders, products
   and customers **in parallel** and builds `Map`s by id for fast lookups.
3. It passes the data through `analytics.js` (for example `computeKpis()`).
4. It renders HTML with the `html` template tag, which escapes every value.
5. A user action (period, filter, status change) updates the state and
   re-renders only what changed. Filters are written back to the URL with
   `history.replaceState`.

### 5.3 Design choices

- **ES modules, no framework.** The task is about adapting an existing
  Bootstrap code base, so I kept Mazer's stack: Bootstrap 5, Vite, Nunjucks,
  ApexCharts. Vite bundles the modules for production; in the build they are
  turned into shared chunks.
- **Reuse Mazer before adding.** New UI uses Mazer's cards, `.stats-icon`,
  `.bg-light-*` badges, `.pagination-primary`, `.notification-item` and
  breadcrumb header markup. New CSS is in **one** partial,
  [`_store.scss`](src/assets/scss/components/_store.scss). It is imported in
  `_mazer.scss`, so it is compiled for the light and the dark theme like the rest of Mazer.
- **Logic separate from the DOM.** Every number can be traced to one function
  in `analytics.js`. Those functions can be tested in Node without a browser.
- **Progressive enhancement.** The top-bar search is a normal HTML form
  (`orders.html?q=…`), so it works even before the JavaScript loads.

---

## 6. Business rules behind the numbers

| Figure | Rule |
|---|---|
| Revenue | Sum of order `total`. **Cancelled and refunded orders are excluded.** |
| Orders | Every order placed in the period, whatever its status. |
| Avg. order value | Revenue ÷ number of orders that count as revenue. |
| New customers | Customers whose `joinedAt` falls in the period. |
| "Today" | `meta.generatedAt` (10 Dec 2026), **not** the real clock. So the dashboard shows the same numbers on any day, in any time zone. All periods use UTC days. |
| % change | Compared with the previous period of the same length (12M: the same dates one year earlier). If the data does not cover that earlier period, the card shows **"n/a"** instead of a misleading number. |
| Sales by category / top products | Item price × quantity. Shipping and discounts are not included, so the donut total is a little different from Revenue. The card says so. |
| Monthly target | `store.monthlyRevenueTarget`. Projection = revenue so far ÷ days passed × days in the month. |
| Customer segment | Checked in this order: **Prospect** (no orders) → **VIP** (spent ≥ $1,000) → **At risk** (no order in 90 days) → **Repeat** (2+ orders) → **New** (1 order). |
| Stock level | Out (0) / Low (≤ `lowStockThreshold`, which is 10) / In stock. |
| Allowed status changes | pending → processing or cancelled; processing → shipped or cancelled; shipped → delivered; delivered → refunded. Cancel and refund ask for a second click. |

---

## 7. Quality: responsive, dark mode, accessibility, security

**Responsive.** Checked at 390 px (phone) and 1440 px. On phones the tables
hide less important columns and show the key details inside the first cell. So
nothing scrolls sideways, and the chart shows fewer date labels.

**Dark mode.** Mazer's switch in the sidebar works on every new component.
Colours come from Bootstrap CSS variables, so they follow the theme. Charts
redraw their text and grid colours when the theme changes (a
`MutationObserver` on `data-bs-theme`). In dark mode, brand-coloured text uses
a lighter tint so it stays readable: 5.9:1 contrast on cards and 6.5:1 on the
page background (WCAG AA needs 4.5:1).

**Accessibility.**
- Table rows that open details can be reached with Tab and opened with
  Enter or Space.
- Sort buttons set `aria-sort`. Filter buttons set `aria-pressed`.
  Charts have text labels.
- Result counts use `aria-live`, so screen readers hear when a filter changes the results.
- When the order modal closes, focus goes back to the row that opened it. This
  also works after the table was re-rendered. It also works around a
  Bootstrap 5.3 issue where `aria-hidden` was set while focus was still inside the modal.

**Security.**
- All data is inserted through the `html` template tag in `format.js`, which
  escapes it. Tested with a search for `<img src=x onerror=alert(1)>`: it is
  shown as text, and no element is created.
- The CSV export puts a `'` before cells that start with `=`, `+`, `-` or `@`.
  This stops spreadsheet formula injection.

**Loading and errors.** Skeletons while loading. If data fails to load, an
error box explains why and offers **Retry**. Empty results show an
empty-state message.

---

## 8. How it was tested

There is no automated test suite in this repository. Testing was manual, plus
scripted checks in a headless Chrome. I did not commit the scripts.

- **Numbers:** ran `analytics.js` in Node against `data.json`. The chart
  series add up to the KPI totals for every period. No order has an
  inconsistent total. No order is placed before its customer signed up.
- **In the browser** (Chrome, headless): all four store pages, in light and
  dark mode, at 1440 px and 390 px. Each check looked for console errors,
  failed requests and sideways overflow. Also tested: period switch, filters,
  sorting, paging, URL deep links, status changes through the modal, the dark
  toggle with charts on screen, the customer panel, and the error state.
- **Production build:** `npm run build`, then served it two ways:
  (1) `vite preview` → uses the API;
  (2) a plain static server with no API → falls back to `data.json`.
  Both show the same numbers.
- **Regression:** opened 10 of the original Mazer pages (charts, Summernote,
  DataTables, SweetAlert, horizontal layout, login…). No console errors.
  Summernote works after the 0.8.20 → 0.9.1 upgrade.
- **Dependency fix:** a clean `npm install` works. The build gives the same
  6,656 files as before the upgrade.

---

## 9. Known limitations

- **Changes do not persist.** A status change lives in memory: until the dev
  server restarts (API) or the page reloads (`data.json`). There is no real
  database.
- **No login.** The user in the top bar comes from `data.json`. "Log out"
  goes to Mazer's demo login page.
- **No API on Netlify.** The live site reads `data.json`, so `?source=api`
  shows the "Could not load data" error there. The API runs only with
  `npm run dev` and `npm run preview`.
- **Other static hosts** (not Netlify) build with the default `auto`. There the
  first `/api/store` check returns 404 before the fallback to `data.json`, and
  the browser logs it. Build with `VITE_DATA_SOURCE=json` to skip the check.
- **Dates are shown in UTC** (`store.timezone`), to match the data set's "today".
- **Currency rules:** the VIP threshold ($1,000) assumes USD, the store's currency.
- **Other layouts:** the "Horizontal" and "Vertical navbar" demo layouts keep
  Mazer's own header and logo. Only the main layout has the new top bar.
- **Original template issues not fixed:**
  - `npm audit` reports vulnerabilities in old build-time dependencies.
  - The `Dockerfile` uses Node 16 (too old for Vite 5) and runs `npm run dev`.
    I did not change or test it.
- **Mazer's GitHub Action `demo.yml`** (it publishes the demo to GitHub Pages
  with yarn) now runs only when started by hand. This fork deploys to Netlify.
  It was not run or tested.

---

## 10. Credits

- Template: [Mazer](https://github.com/zuramai/mazer) by
  [Saugi (zuramai)](https://saugi.me), MIT licence (see [LICENSE](LICENSE)).
  The original README is kept as [README_MAZER.md](README_MAZER.md).
- Icons: [Bootstrap Icons](https://icons.getbootstrap.com/). Charts: [ApexCharts](https://apexcharts.com/).
- "Acme Store" and all people in the data are fictional.
