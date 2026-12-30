import { classifyColumn, sampleRows } from './cells.js'
import { bleedPenalty, scoreColumn } from './cost.js'
import { breakpoints, createMeasurer, type Cell } from './measure.js'
import { solve, type Column } from './solver.js'
import type { Layout, PreparedTable, Row, TableInput } from './types.js'

function analyze(headers: Cell[], rows: Cell[][]) {
  const { uniform, indices } = sampleRows(rows.map((row) => row.map((c) => c.natural)))
  return headers.map((header, i) => {
    const cells = indices.map((r) => rows[r][i])
    const widths = uniform.map((r) => rows[r][i].natural).sort((a, b) => a - b)
    const percentile = (p: number) => widths[Math.ceil(widths.length * p) - 1] ?? 0
    const kind = classifyColumn(rows.map((row) => row[i].kind))
    const numeric = kind === 'num' || kind === 'numList'
    const minimum = rows.reduce((w, row) => Math.max(w, row[i].minimum), header.minimum)
    const natural = Math.max(minimum, header.natural, ...cells.map((c) => c.natural))
    return { cells, header, kind, numeric, minimum, natural, p50: percentile(0.5), p85: percentile(0.85) }
  })
}

function buildColumns(data: ReturnType<typeof analyze>, compact: boolean): Column[] {
  const padding = compact ? (data.length >= 8 ? 8 : 9) : 12
  const seam = compact ? 3 : 4
  return data.map(({ header, cells, kind, numeric, minimum, natural, p50, p85 }, i) => {
    const paddingLeft = padding + (!numeric && data[i - 1]?.numeric ? seam : 0)
    const paddingRight = padding + (numeric && data[i + 1]?.numeric === false ? seam : 0)
    const pad = paddingLeft + paddingRight
    const floor = kind === 'prose' ? (compact ? 132 : 170) : 0
    const min = Math.max(minimum, Math.min(natural, floor))
    const atWidth = (width: number) => ({
      ...scoreColumn(header, cells, i === 0, Math.max(min, width - pad), p85),
      width,
    })
    const steps = breakpoints([header, ...cells], min, natural).map((w) => atWidth(w + pad))
    return { kind, align: numeric ? 'right' : 'left', paddingLeft, paddingRight, p50, p85, steps, atWidth }
  })
}

const minimumWidth = (cols: Column[]) => cols.reduce((sum, col) => sum + col.steps[0].width, 0)

function plan(headers: Cell[], rows: Cell[][], composer: number) {
  const data = analyze(headers, rows)
  const standard = buildColumns(data, false)
  const normalMin = minimumWidth(standard)
  const dense = data.length >= 7 || rows.length >= 6
  const compact = dense ? buildColumns(data, true) : standard
  const compactMin = minimumWidth(compact)
  const wideCap = Math.max(composer, 1120)
  const rescueCap = Math.max(wideCap, 1440)
  const firstWideWidth = Math.min(
    composer + 44,
    ...[normalMin, wideCap, rescueCap].filter(
      (width) => width > composer + 40 && width >= normalMin && width <= rescueCap,
    ),
  )
  const base = solve(standard, composer, composer - 64)
  const candidates = new Map<number, ReturnType<typeof solve>>()
  function at(width: number) {
    let found = candidates.get(width)
    if (!found) {
      found = solve(standard, width)
      candidates.set(width, found)
    }
    return found
  }

  return (paneWidth: number, held: number, damping: number): Layout => {
    const limit = Math.min(rescueCap, paneWidth)
    const spine = Math.max(0, (paneWidth - composer) / 2)
    const extra = (width: number) =>
      bleedPenalty({ extra: width - composer, columns: data.length, rows: rows.length })
    const needsRoom = normalMin > composer
    let chosen = base
    let best = needsRoom ? Infinity : base.cost
    if (limit >= composer && base.width >= composer) {
      const budgets = new Set<number>()
      for (let w = composer + 44; w <= limit; w += 44) budgets.add(w)
      if (limit >= wideCap) budgets.add(wideCap)
      if (limit >= rescueCap) budgets.add(rescueCap)
      if (needsRoom && normalMin <= limit && normalMin > composer + 40) budgets.add(normalMin)
      let wideLines = Infinity
      for (const width of [...budgets].sort((a, b) => a - b)) {
        if (width < normalMin) continue
        const rescue = width > wideCap
        if (rescue && !needsRoom && data.length < 6 && rows.length < 8) continue
        const trial = at(width)
        if (!rescue) wideLines = Math.min(wideLines, trial.lines)
        if (rescue && normalMin <= wideCap && wideLines - trial.lines < 6) continue
        const cost = trial.cost + 1.05 * extra(width) + (rescue ? 4 : 0)
        if (cost < best) {
          chosen = trial
          best = cost
        }
      }
    }

    const useCompact = compact !== standard && (normalMin > limit || (needsRoom && best === Infinity))
    const cols = useCompact ? compact : standard
    const min = useCompact ? compactMin : normalMin
    const inColumn = Math.min(composer, limit)
    if (useCompact || limit < composer || best === Infinity) {
      const floor = min > composer && min <= composer + 40 ? firstWideWidth : min
      chosen = solve(cols, Math.max(floor, Math.min(base.width, inColumn)))
    }
    if (held && held >= min && chosen.width < held + damping) chosen = solve(cols, held)
    const { width, columns } = chosen
    const geometry = { width, columns, paneWidth, compact: useCompact }
    if (width > limit)
      return {
        ...geometry,
        mode: 'scroll',
        viewportWidth: limit,
        left: (paneWidth - limit) / 2,
        stickyFirst: columns[0].width <= 0.45 * limit,
        fade: 24,
      }
    if (width < inColumn) return { ...geometry, mode: 'hug', left: spine }
    const mode = width <= composer ? 'flush' : width <= wideCap ? 'wide' : 'rescue'
    return { ...geometry, mode, left: (paneWidth - width) / 2 }
  }
}

export function prepareTable({ headers, rows, measure, composerWidth = 696 }: TableInput): PreparedTable {
  if (!Number.isFinite(composerWidth) || composerWidth <= 0)
    throw new RangeError('Expected a positive composer width')
  if (!headers.length) throw new RangeError('Expected at least one column')
  const headingsCount = headers.length
  const read = createMeasurer(measure)
  const parse = (row: Row, role: 'body' | 'header') => {
    if (row.length !== headingsCount) throw new RangeError('Row length must match header count')
    return Array.from(row, (text) => {
      if (typeof text !== 'string') throw new TypeError('Expected a string cell')
      return read(text, role)
    })
  }
  const headings = parse(headers, 'header')
  const body = Array.from(rows, (row) => parse(row, 'body'))
  let compute = plan(headings, body, composerWidth)
  let last: Layout | undefined
  let streaming = false
  return {
    layout(paneWidth) {
      if (!(paneWidth > 0 && Number.isFinite(paneWidth)))
        throw new RangeError('Expected a positive pane width')
      const prior = last && paneWidth >= last.paneWidth ? last.width : 0
      if (last?.paneWidth !== paneWidth || streaming) {
        last = compute(paneWidth, prior, streaming && last?.paneWidth === paneWidth ? 6 : 0)
        streaming = false
      }
      return last
    },
    append(next) {
      if (!next.length) return
      const added = Array.from(next, (row) => parse(row, 'body'))
      for (const row of added) body.push(row)
      compute = plan(headings, body, composerWidth)
      streaming = true
    },
  }
}
