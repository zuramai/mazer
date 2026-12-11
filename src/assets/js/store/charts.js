// ApexCharts helpers. ApexCharts itself is loaded as a classic script by the
// page (assets/extensions/apexcharts/apexcharts.min.js), like the rest of Mazer.
//
// Charts take their colours from Bootstrap CSS variables and redraw their
// text/grid colours when the user flips the dark-mode switch.

const charts = new Set()

const isDark = () => document.documentElement.getAttribute('data-bs-theme') === 'dark'
export const cssVar = (name, fallback) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback

/** Brand colour first, then Mazer's stat-icon colours. */
export function palette() {
    return [cssVar('--bs-primary', '#6741d9'), '#57caeb', '#5ddab4', '#ffa26b', '#ff7976', '#9694ff']
}

function themeOptions() {
    const dark = isDark()
    return {
        chart: {
            background: 'transparent',
            foreColor: dark ? '#9aa3bd' : '#6c757d',
            fontFamily: 'inherit',
            toolbar: { show: false },
        },
        theme: { mode: dark ? 'dark' : 'light' },
        grid: { borderColor: dark ? 'rgba(255,255,255,.08)' : '#edf0f5', strokeDashArray: 4 },
        tooltip: { theme: dark ? 'dark' : 'light' },
    }
}

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Merge b into a copy of a. Arrays are replaced, not merged. */
function merge(a, b) {
    const out = { ...a }
    for (const [key, value] of Object.entries(b)) {
        out[key] = isPlainObject(value) && isPlainObject(a[key]) ? merge(a[key], value) : value
    }
    return out
}

export function createChart(el, options) {
    if (!window.ApexCharts) throw new Error('ApexCharts is not loaded on this page')
    const chart = new window.ApexCharts(el, merge(themeOptions(), options))
    chart.render()
    charts.add(chart)
    return chart
}

export function destroyChart(chart) {
    if (!chart) return
    charts.delete(chart)
    chart.destroy()
}

// Re-theme every chart when Mazer's dark-mode switch changes <html data-bs-theme>.
new MutationObserver(() => {
    const { chart, theme, grid, tooltip } = themeOptions()
    for (const c of charts) c.updateOptions({ chart, theme, grid, tooltip }, false, false)
}).observe(document.documentElement, { attributes: true, attributeFilter: ['data-bs-theme'] })
