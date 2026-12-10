// Reusable table: sorting, filtering, paging and row clicks, rendered with
// Mazer's table and pagination styles. Used by the Orders and Customers pages.
//
//   const table = new DataTable(element, {
//     columns: [{ key: 'id', label: 'Order', sortable: true, render: (row) => html`...` }, ...],
//     itemName: 'orders',
//     onRowClick: (row) => ...,
//   })
//   table.setRows(rows)
//   table.setFilter((row) => row.status === 'pending')
//
// Column options: key, label, sortable, sortValue(row), render(row),
// className (applied to th and td, e.g. "d-none d-md-table-cell"), defaultDir.

import { html, number } from '../format.js'
import { emptyState } from '../ui.js'

const compare = (a, b) => {
    if (a === b) return 0
    if (a === null || a === undefined) return 1
    if (b === null || b === undefined) return -1
    if (typeof a === 'number' && typeof b === 'number') return a - b
    return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
}

export class DataTable {
    constructor(root, { columns, rowKey = 'id', pageSize = 10, sort = null, itemName = 'rows', caption = '', onRowClick = null, emptyMessage = 'No matching records.' }) {
        Object.assign(this, { root, columns, rowKey, pageSize, sort, itemName, onRowClick, emptyMessage })
        this.rows = []
        this.filter = () => true
        this.page = 1

        root.classList.add('data-table')
        root.innerHTML = String(html`
            <div class="table-responsive">
                <table class="table table-hover table-lg">
                    <caption class="visually-hidden">${caption}</caption>
                    <thead></thead>
                    <tbody></tbody>
                </table>
            </div>
            <div class="data-table-footer">
                <div class="text-muted small" data-role="summary" aria-live="polite"></div>
                <nav aria-label="${caption || 'Table'} pages"><ul class="pagination pagination-primary"></ul></nav>
            </div>`)
        this.thead = root.querySelector('thead')
        this.tbody = root.querySelector('tbody')
        this.summary = root.querySelector('[data-role="summary"]')
        this.pagination = root.querySelector('.pagination')
        this.bindEvents()
    }

    bindEvents() {
        this.thead.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-sort]')
            if (!btn) return
            const column = this.columns.find((c) => c.key === btn.dataset.sort)
            const sameKey = this.sort?.key === column.key
            this.sort = { key: column.key, dir: sameKey ? (this.sort.dir === 'asc' ? 'desc' : 'asc') : column.defaultDir || 'asc' }
            this.page = 1
            this.render()
            this.thead.querySelector(`[data-sort="${column.key}"]`)?.focus()
        })

        this.pagination.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-page]')
            if (!btn || btn.disabled) return
            this.goTo(Number(btn.dataset.page))
        })

        if (!this.onRowClick) return
        const openRow = (tr) => {
            const row = this.rows.find((r) => String(r[this.rowKey]) === tr.dataset.key)
            if (row) this.onRowClick(row)
        }
        this.tbody.addEventListener('click', (e) => {
            const tr = e.target.closest('tr[data-key]')
            // Let real links and buttons inside a row do their own thing.
            if (tr && !e.target.closest('a, button')) openRow(tr)
        })
        this.tbody.addEventListener('keydown', (e) => {
            const tr = e.target.closest('tr[data-key]')
            if (tr && e.target === tr && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault()
                openRow(tr)
            }
        })
    }

    setRows(rows, { keepPage = false } = {}) {
        this.rows = rows
        if (!keepPage) this.page = 1
        this.render()
    }

    /** Replace one row (matched by rowKey) and keep the current page. */
    updateRow(row) {
        const i = this.rows.findIndex((r) => r[this.rowKey] === row[this.rowKey])
        if (i >= 0) this.rows[i] = row
        this.render()
    }

    setFilter(predicate) {
        this.filter = predicate
        this.page = 1
        this.render()
    }

    setPageSize(size) {
        this.pageSize = size
        this.page = 1
        this.render()
    }

    goTo(page) {
        this.page = page
        this.render()
        this.root.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }

    /** Rows after filtering and sorting (all pages). Handy for CSV export. */
    get view() {
        const rows = this.rows.filter(this.filter)
        if (!this.sort) return rows
        const column = this.columns.find((c) => c.key === this.sort.key)
        const value = column.sortValue || ((row) => row[column.key])
        const dir = this.sort.dir === 'desc' ? -1 : 1
        return rows.sort((a, b) => compare(value(a), value(b)) * dir)
    }

    render() {
        const rows = this.view
        const pages = Math.max(1, Math.ceil(rows.length / this.pageSize))
        this.page = Math.min(Math.max(1, this.page), pages)
        const first = (this.page - 1) * this.pageSize
        const pageRows = rows.slice(first, first + this.pageSize)

        this.thead.innerHTML = String(html`<tr>${this.columns.map((c) => this.headerCell(c))}</tr>`)
        this.tbody.innerHTML = pageRows.length
            ? String(html`${pageRows.map((row) => this.bodyRow(row))}`)
            : String(html`<tr><td colspan="${this.columns.length}">${emptyState(this.emptyMessage, 'search')}</td></tr>`)

        this.summary.textContent = rows.length
            ? `Showing ${number(first + 1)}–${number(first + pageRows.length)} of ${number(rows.length)} ${this.itemName}`
            : `0 ${this.itemName}`
        this.pagination.innerHTML = String(this.pageButtons(pages))
    }

    headerCell(column) {
        const sorted = this.sort?.key === column.key ? this.sort.dir : null
        const ariaSort = sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : null
        const icon = sorted ? (sorted === 'asc' ? 'caret-up-fill' : 'caret-down-fill') : 'chevron-expand'
        const inner = column.sortable
            ? html`<button type="button" class="sort-btn ${sorted ? 'is-sorted' : ''}" data-sort="${column.key}">
                    ${column.label}<i class="bi bi-${icon}" aria-hidden="true"></i></button>`
            : column.label
        return html`<th scope="col" class="${column.className || ''}" ${ariaSort ? html`aria-sort="${ariaSort}"` : ''}>${inner}</th>`
    }

    bodyRow(row) {
        const clickable = Boolean(this.onRowClick)
        const cells = this.columns.map((c) => html`<td class="${c.className || ''}">${c.render ? c.render(row) : row[c.key]}</td>`)
        return clickable
            ? html`<tr class="is-clickable" tabindex="0" data-key="${row[this.rowKey]}">${cells}</tr>`
            : html`<tr>${cells}</tr>`
    }

    /** 1 … 4 5 [6] 7 8 … 20 */
    pageButtons(pages) {
        const current = this.page
        const wanted = new Set([1, pages, current - 1, current, current + 1])
        const list = [...wanted].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b)
        const items = []
        list.forEach((p, i) => {
            if (i > 0 && p - list[i - 1] > 1) items.push(html`<li class="page-item disabled"><span class="page-link">…</span></li>`)
            items.push(html`<li class="page-item ${p === current ? 'active' : ''}">
                <button type="button" class="page-link" data-page="${p}" ${p === current ? html`aria-current="page"` : ''}>${p}</button></li>`)
        })
        const arrow = (page, icon, label, disabled) => html`<li class="page-item ${disabled ? 'disabled' : ''}">
            <button type="button" class="page-link" data-page="${page}" aria-label="${label}" ${disabled ? html`disabled` : ''}>
            <i class="bi bi-${icon}" aria-hidden="true"></i></button></li>`
        return html`${arrow(current - 1, 'chevron-left', 'Previous page', current <= 1)}${items}${arrow(current + 1, 'chevron-right', 'Next page', current >= pages)}`
    }
}
