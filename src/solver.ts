import { score, type Step } from './cost.js'
import type { ColumnLayout } from './types.js'

export interface Column extends Omit<ColumnLayout, 'width'> {
  steps: Step[]
  atWidth(width: number): Step
}

function optimize(columns: Column[], budget: number) {
  const current = columns.map((c) => c.steps[0])
  let used = current.reduce((total, s) => total + s.width, 0)
  let cost = score(current).cost

  function improve(donors: number[][]) {
    let best = donors.length ? 0 : 0.0004
    let winner: Step[] | undefined
    for (const from of donors.length ? donors : [[]]) {
      const trial = current.slice()
      let base = used
      for (const i of from) {
        const choices = columns[i].steps
        const index = choices.indexOf(trial[i])
        base -= trial[i].width
        trial[i] = choices[index - 1]
        base += trial[i].width
      }
      for (let i = 0; i < trial.length; i++) {
        if (from.includes(i)) continue
        const before = trial[i]
        for (const step of columns[i].steps) {
          const delta = step.width - before.width
          if (delta <= 0) continue
          if (base + delta > budget) break
          trial[i] = step
          const gain = (cost - score(trial).cost) / (from.length ? 1 : delta)
          if (gain > best) {
            best = gain
            winner = trial.slice()
          }
        }
        trial[i] = before
      }
    }
    if (!winner) return false
    for (const [i, step] of winner.entries()) current[i] = step
    used = current.reduce((total, s) => total + s.width, 0)
    cost = score(current).cost
    return true
  }

  for (let i = 0; i < 80 && improve([]); i++) {}
  function swap(pair: boolean) {
    const donors: number[][] = []
    for (let i = 0; i < columns.length; i++) {
      const index = columns[i].steps.indexOf(current[i])
      if (!index) continue
      if (!pair) {
        donors.push([i])
        if (index > 1) donors.push([i, i])
      } else {
        for (let j = 0; j < i; j++) {
          if (current[j] !== columns[j].steps[0]) donors.push([i, j])
        }
      }
    }
    return donors.length > 0 && improve(donors)
  }
  if (columns.length <= 16) for (let i = 0; i < 6 && swap(false); i++) {}
  if (columns.length >= 3 && columns.length <= 12) for (let i = 0; i < 3 && swap(true); i++) {}
  for (let i = 0; i < 8 && improve([]); i++) {}
  return { current, used }
}

const sibling = (c: Column) => c.kind === 'num' || c.kind === 'numList' || c.kind === 'status'

function equalize(columns: Column[], steps: Step[], available: number) {
  for (let i = 0; i < columns.length; i++) {
    if (!sibling(columns[i])) continue
    let min = steps[i].width
    let max = min
    let total = min
    let end = i + 1
    while (end < columns.length && sibling(columns[end])) {
      const width = steps[end].width
      min = Math.min(min, width)
      max = Math.max(max, width)
      if ((max - min) / max > 0.18) break
      total += width
      end++
    }
    if (end === i + 1) continue
    const group = columns.slice(i, end)
    const mean = Math.max(total / group.length, ...group.map((c) => c.steps[0].width))
    const extra = Math.max(0, mean * group.length - total)
    if (extra <= available) {
      const even = group.map((c) => c.atWidth(mean))
      if (score(even).cost <= score(steps.slice(i, end)).cost + 0.5) {
        steps.splice(i, even.length, ...even)
        available -= extra
      }
    }
    i = end - 1
  }
  return steps.reduce((sum, step) => sum + step.width, 0)
}

export function solve(columns: Column[], budget: number, hugBelow = 0) {
  const { current, used: initial } = optimize(columns, budget)
  const used = equalize(columns, current, budget - initial)
  const width = used < hugBelow ? used : Math.max(budget, used)
  const remaining = width - used
  if (remaining > 0) {
    const weights = columns.map((c, i) =>
      Math.max(0, c.p85 + c.paddingLeft + c.paddingRight - current[i].width),
    )
    const sum = weights.reduce((a, b) => a + b, 0)
    for (const [i, c] of columns.entries()) {
      const share = sum ? weights[i] / sum : 1 / columns.length
      if (share) current[i] = c.atWidth(current[i].width + remaining * share)
    }
  }
  if (remaining > 0) equalize(columns, current, 0)
  const result = columns.map(({ kind, align, paddingLeft, paddingRight, p50, p85 }, i) => ({
    kind,
    align,
    paddingLeft,
    paddingRight,
    p50,
    p85,
    width: current[i].width,
  }))
  return { width, columns: result, ...score(current) }
}
