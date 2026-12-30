import { wrap, type Cell } from './measure.js'

export function rowPenalty(lines: number): number {
  if (!Number.isInteger(lines) || lines < 1) throw new RangeError('Expected a positive line count')
  return lines <= 3 ? lines - 1 : 2 + 1.35 * (lines - 3) + 0.95 * Math.max(0, lines - 5) ** 1.55
}

export function bleedPenalty({
  extra,
  columns,
  rows,
}: {
  extra: number
  columns: number
  rows: number
}): number {
  if (
    !Number.isFinite(extra) ||
    !Number.isInteger(columns) ||
    columns < 1 ||
    !Number.isInteger(rows) ||
    rows < 0
  )
    throw new RangeError('Expected finite extra width, positive column count and nonnegative row count')
  if (extra <= 0) return 0
  if (extra <= 40) return Infinity
  const scale = [4.2, 2.6, 1.15, 0.9, 0.7][columns - 1] ?? 0.55
  return (15.5 + (0.8 * extra) / 100) * scale * Math.max(1, Math.sqrt(rows / 5))
}

const penalties = { num: 16, id: 14, status: 12, numList: 2.8, label: 1.4, code: 1.4, prose: 0.06, empty: 0 }

export interface Step {
  width: number
  cost: number
  lines: number[]
  discounts: number[]
}

export function scoreColumn(header: Cell, cells: Cell[], first: boolean, width: number, p85: number): Step {
  const title = wrap(header, width)
  const head = title.lines - 1 + 7.5 * Math.max(0, title.lines - 2) + 16 * title.breaks
  let dead = Math.max(0, width - p85) / Math.max(40, p85)
  let cramp = 0
  const discounts: number[] = []
  const lines = cells.map((cell) => {
    const result = wrap(cell, width)
    const extra = result.lines - cell.paragraphs.length
    const orphan = extra > 0 && result.last < Math.min(46, 0.26 * width)
    const weight =
      cell.kind === 'label' ? (cell.parenthetical ? 0.45 : first ? 2 : 1.4) : penalties[cell.kind]
    const discount =
      cell.kind === 'numList' ? 0.6 : cell.kind === 'label' ? (cell.parenthetical ? 0.8 : 0.65) : 0
    discounts.push(result.lines === 2 && extra === 1 ? 0.825 * weight * discount : 0)
    if (orphan && result.lines === 2) dead += 1.6 * (1 - result.last / width)
    cramp += weight * extra * (orphan ? 3.2 : 1) + 14 * result.breaks
    return result.lines
  })
  return { width, cost: 0.825 * cramp + 0.65 * head + 0.5 * dead, lines, discounts }
}

export function score(steps: Step[]) {
  let cost = 0
  let lines = 0
  for (const step of steps) cost += step.cost
  for (let r = 0; r < steps[0].lines.length; r++) {
    let tallest = 1
    let second = 1
    let discount = 0
    for (const step of steps) {
      const height = step.lines[r]
      if (height >= tallest) {
        second = tallest
        tallest = height
      } else if (height > second) second = height
      discount += step.discounts[r]
    }
    lines += tallest
    cost += rowPenalty(tallest)
    if (tallest >= 3) cost -= discount
    if (steps.length >= 5 && tallest >= 4 && tallest > second + 1)
      cost += (tallest - second - 1) * 0.85 * (1 + 0.22 * (steps.length - 4))
  }
  return { cost, lines }
}
