import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as fc from 'fast-check'
import { prepareTable, rowPenalty, bleedPenalty, advanceMotion } from '../dist/index.js'

const measure = (text) => 8 * text.length
const rollout = {
  headers: ['ID', 'Check', 'Status', 'Latency', 'Diff', 'Notes'],
  rows: [
    [
      'ses_8f2a91',
      'Auth token refresh',
      'Passed',
      '4.2 ms',
      '+142 / -31',
      'Verified across sleep and reconnect with zero dropped frames',
    ],
    [
      'ses_3c91b4',
      'WebP media cache',
      'Passed',
      '18.4 ms',
      '+1,152 / -87',
      'Bounded to 64 MiB with LRU eviction on large workspaces',
    ],
    [
      'ses_7d048e',
      'Compact transcript pages',
      'Pending',
      '9.8 ms',
      '+6,635 / -69',
      'Keeps the scroll anchor pinned while older turns stream in',
    ],
  ],
  measure,
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} vs ${b}`)

test('the rollout keeps diffs intact and leaves an optical gap before prose', () => {
  const layout = prepareTable(rollout).layout(825)
  const [, , , latency, diff, notes] = layout.columns
  assert.equal(latency.align, 'right')
  assert.equal(diff.align, 'right')
  assert.equal(notes.align, 'left')
  assert.equal(diff.paddingRight + notes.paddingLeft, 32)
  assert.ok(diff.width - diff.paddingLeft - diff.paddingRight >= measure('+1,152 / -87'))
  assert.notEqual(layout.mode, 'scroll')
})

test('row height and widening follow the displayed curves', async () => {
  ;[0, 1, 2, 3.35, 4.7, 7].forEach((p, i) => near(rowPenalty(i + 1), p))
  near(rowPenalty(9), 2 + 1.35 * 6 + 0.95 * 4 ** 1.55)
  assert.equal(bleedPenalty({ extra: 0, columns: 4, rows: 5 }), 0)
  assert.equal(bleedPenalty({ extra: 40, columns: 4, rows: 5 }), Infinity)
  near(bleedPenalty({ extra: 100, columns: 4, rows: 20 }), 16.3 * 0.9 * 2)
  await fc.assert(
    fc.property(fc.integer({ min: 1, max: 1000 }), (m) => rowPenalty(m + 1) > rowPenalty(m)),
    { seed: 91 },
  )
})

test('under 632 hugs the spine, 632 snaps to 696, oversized headers wrap', () => {
  const fit = (w) => prepareTable({ headers: ['A'], rows: [['42']], measure: () => w - 24 }).layout(1400)
  assert.equal(fit(631).mode, 'hug')
  assert.equal(fit(631).left, 352)
  assert.equal(fit(632).width, 696)
  const pricing = prepareTable({
    headers: [
      'DAU',
      'Uncached origin requests (monthly)',
      'Edge cache with 5-min TTL (monthly)',
      'Signed delta manifests (monthly)',
    ],
    rows: [
      ['100k', '$148', '$19', '$12'],
      ['5.0M', '$7,400', '$940', '$580'],
    ],
    measure,
  }).layout(1400)
  assert.ok(pricing.width <= 696)
})

test('widening never shrinks the table, even when switching density or scrolling', async () => {
  await fc.assert(
    fc.property(fc.array(fc.integer({ min: 1, max: 35 }), { minLength: 1, maxLength: 13 }), (lengths) => {
      const table = prepareTable({
        headers: lengths.map(() => 'Key'),
        rows: [lengths.map((n) => 'a'.repeat(n))],
        measure,
      })
      let previous = 0
      for (let pane = 210; pane <= 1500; pane += 23) {
        const layout = table.layout(pane)
        assert.ok(layout.width >= previous - 1e-7, JSON.stringify({ lengths, pane, previous, layout }))
        previous = layout.width
        near(
          layout.columns.reduce((s, c) => s + c.width, 0),
          layout.width,
        )
        assert.ok(layout.columns.every((c) => c.width > c.paddingLeft + c.paddingRight))
        if (layout.mode === 'scroll') {
          assert.equal(layout.viewportWidth, Math.min(pane, 1440))
          assert.ok(layout.width > layout.viewportWidth)
          assert.equal(layout.fade, 24)
          assert.equal(layout.stickyFirst, layout.columns[0].width <= layout.viewportWidth * 0.45)
        } else {
          assert.ok(layout.width <= pane)
          assert.ok(layout.width <= 696 || layout.width > 736)
          if (layout.mode !== 'hug') near(layout.left * 2 + layout.width, pane)
        }
      }
    }),
    { seed: 774, numRuns: 45 },
  )
})

test('measurements survive resizing and appends grow without mutating prior layouts', () => {
  let measuring = true
  const table = prepareTable({
    headers: ['Item', 'Cost'],
    rows: [['A', '$19']],
    measure: (t) => {
      assert.ok(measuring)
      return measure(t)
    },
  })
  const initial = table.layout(980)
  const copy = structuredClone(initial)
  measuring = false
  table.layout(700)
  table.layout(980)
  measuring = true
  table.append([['Signed delta manifests', '$71,234']])
  const larger = table.layout(980)
  assert.ok(larger.width > initial.width)
  assert.deepEqual(initial, copy)
  assert.throws(() => table.append([['bad']]), RangeError)
  assert.deepEqual(table.layout(980), larger)
})

test('spring follows the pane center immediately and toggle jumps to destination', () => {
  const table = prepareTable(rollout)
  const start = advanceMotion(undefined, table.layout(800), 0)
  const target = table.layout(1400)
  const next = advanceMotion(start, target, 16)
  near(next.left * 2 + next.width, 1400)
  assert.ok(next.width >= start.width && next.width <= target.width)
  assert.equal(advanceMotion(start, target, 16, 'toggle').width, target.width)
})

test('similar numeric siblings equalize without clipping the larger value', () => {
  const { columns, width } = prepareTable({ headers: ['A', 'B'], rows: [['10000', '100000']] }).layout(1000)
  assert.equal(columns[0].width, columns[1].width)
  assert.ok(columns[0].width >= 72)
  near(width, columns[0].width * 2)
})

test('compact and scroll keep the optical seam and hide the fade at the end', async () => {
  const { tableStyles } = await import('../dist/index.js')
  const table = prepareTable({
    headers: Array(8).fill('Header'),
    rows: [['abcde', '12345', 'abcdef', 'abcde', 'abcde', 'abcde', 'abcde', 'abcde']],
  })
  const small = table.layout(320)
  assert.equal(small.mode, 'scroll')
  assert.equal(small.compact, true)
  assert.equal(small.columns[1].paddingRight + small.columns[2].paddingLeft, 22)
  const styles = tableStyles(small)
  assert.equal(styles.cells[0].position, 'sticky')
  assert.equal(styles.viewport.overflowX, 'auto')
  assert.match(styles.viewport.maskImage, /24px/)
  assert.equal(tableStyles(small, small.width - 320).viewport.maskImage, 'none')
  const fit = table.layout(520)
  assert.equal(fit.compact, true)
  assert.equal(fit.mode, 'flush')
  assert.equal(tableStyles(fit).cells[0].position, 'static')
})

test('wide and rescue modes center tables with large minimum widths', () => {
  for (const [count, mode] of [
    [8, 'wide'],
    [11, 'rescue'],
  ]) {
    const layout = prepareTable({
      headers: Array(count).fill('A'),
      rows: [Array(count).fill('1234567890')],
    }).layout(1550)
    assert.equal(layout.mode, mode)
    near(2 * layout.left + layout.width, 1550)
  }
})

test('large rows outside the uniform sample do not skew either percentile', () => {
  const rows = Array.from({ length: 120 }, () => ['abc'])
  rows[111] = ['a long diagnostic message for a single row '.repeat(6)]
  const table = prepareTable({ headers: ['Notes'], rows })
  const [column] = table.layout(900).columns
  assert.equal(column.p50, 24)
  assert.equal(column.p85, 24)
})

test('a reversed spring stays between its previous width and new target', async () => {
  const target = prepareTable(rollout).layout(825)
  await fc.assert(
    fc.property(fc.integer({ min: 1, max: 300 }), fc.integer({ min: 0, max: 200 }), (delta, ms) => {
      const width = target.width + delta
      const prior = { width, velocity: 4000, left: 0 }
      const next = advanceMotion(prior, target, ms)
      assert.ok(next.width <= width && next.width >= target.width)
      near(next.width + next.left * 2, 825)
    }),
    { seed: 73 },
  )
})

test('invalid measurements, empty headers and invalid dimensions are rejected', async () => {
  assert.throws(() => prepareTable({ headers: [], rows: [] }), RangeError)
  const table = prepareTable(rollout)
  await fc.assert(
    fc.property(fc.constantFrom(-1, NaN, Infinity, -Infinity), (value) => {
      assert.throws(() => table.layout(value), RangeError)
      assert.throws(() => prepareTable({ ...rollout, measure: () => value }), RangeError)
    }),
    { seed: 2 },
  )
})

test('widening after streamed rows preserves the held width when percentiles change', async () => {
  await fc.assert(
    fc.property(fc.integer({ min: 1, max: 200 }), fc.integer({ min: 7, max: 80 }), (growth, n) => {
      const table = prepareTable({
        headers: ['Check'],
        rows: [['a test of longer prose with some more here']],
      })
      const initial = table.layout(1024)
      table.append(Array.from({ length: n }, () => ['x']))
      const updated = table.layout(1024)
      assert.ok(updated.width >= initial.width)
      assert.ok(table.layout(1024 + growth).width >= updated.width)
    }),
    { seed: 71, numRuns: 20 },
  )
})

test('scrolling stays inside the centered rescue limit on ultrawide screens', async () => {
  const { tableStyles } = await import('../dist/index.js')
  await fc.assert(
    fc.property(fc.integer({ min: 1800, max: 3200 }), (pane) => {
      const table = prepareTable({ headers: Array(14).fill('Col'), rows: [Array(14).fill('12345678901234')] })
      const layout = table.layout(pane)
      assert.equal(layout.mode, 'scroll')
      const { viewport, table: styles } = tableStyles(layout)
      assert.equal(viewport.width, '1440px')
      assert.equal(viewport.marginLeft, (pane - 1440) / 2 + 'px')
      assert.equal(styles.marginLeft, '0px')
      assert.equal(tableStyles(layout, layout.width - 1440).viewport.maskImage, 'none')
    }),
    { seed: 410, numRuns: 15 },
  )
})

test('fractional text measurements keep a fitting path on one line', async () => {
  const path = '/' + 'a'.repeat(32)
  await fc.assert(
    fc.property(fc.integer({ min: 60, max: 95 }), (tenths) => {
      const measure = (text) => text.length * (tenths / 10)
      const table = prepareTable({
        headers: ['Endpoint', 'Status'],
        rows: [[path, 'Passed']],
        measure,
      })
      const [column] = table.layout(1000).columns
      near(column.width - column.paddingLeft - column.paddingRight, measure(path))
    }),
    { seed: 318, examples: [[73]] },
  )
})

test('compact sizing never exceeds the first fitting standard table during resize', async () => {
  await fc.assert(
    fc.property(fc.integer({ min: 737, max: 739 }), (minimum) => {
      const input = {
        headers: Array(6).fill('H'),
        rows: Array.from({ length: 6 }, () => Array(6).fill('x')),
        measure: () => minimum / 6 - 24,
      }
      const table = prepareTable(input)
      const narrow = table.layout(minimum - 1)
      const fitting = table.layout(minimum)
      assert.equal(fitting.mode, 'wide')
      near(fitting.width, minimum)
      assert.ok(narrow.width <= fitting.width)
      for (const pane of [minimum + 1, 1000, minimum]) {
        assert.deepEqual(table.layout(pane), prepareTable(input).layout(pane))
      }
    }),
    { seed: 512, examples: [[738]], numRuns: 10 },
  )
})

test('custom reading widths can reach a width cap before the first grid point', async () => {
  await fc.assert(
    fc.property(fc.constantFrom(1120, 1440), fc.integer({ min: 41, max: 43 }), (cap, gap) => {
      const table = prepareTable({
        composerWidth: cap - gap,
        headers: ['Diff'],
        rows: [['+10 / -2']],
        measure: (text) => (text.includes('/') ? cap - 34 : 45),
      })
      const narrow = table.layout(cap - 1)
      const fitting = table.layout(cap)
      assert.equal(fitting.mode, cap === 1120 ? 'wide' : 'rescue')
      assert.equal(fitting.width, cap)
      assert.ok(narrow.width <= fitting.width)
    }),
    { seed: 914, numRuns: 12 },
  )
})
