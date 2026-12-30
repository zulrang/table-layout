import { classifyCell, type CellKind } from './cells.js'
import type { Measure } from './types.js'

export interface Cell {
  kind: CellKind
  parenthetical: boolean
  paragraphs: number[][]
  space: number
  natural: number
  minimum: number
}

export function createMeasurer(measure: Measure = (text) => Array.from(text).length * 8) {
  const cache = { header: new Map<string, number>(), body: new Map<string, number>() }
  return (text: string, role: 'header' | 'body'): Cell => {
    function width(token: string) {
      if (!token) return 0
      const known = cache[role].get(token)
      if (known !== undefined) return known
      const result = measure(token, role)
      if (!Number.isFinite(result) || result < 0)
        throw new RangeError('Expected a finite nonnegative text width')
      cache[role].set(token, result)
      return result
    }

    const kind = classifyCell(text)
    const atomic = role === 'body' && kind === 'num' && text.includes('/')
    const space = width(' ')
    let natural = 0
    let minimum = 1
    const paragraphs = text.split(/\r\n?|\n/u).map((line) => {
      const words = line.trim().split(/\s+/u)
      const tokens = atomic ? [width(words.join(' '))] : words.map(width)
      let sum = 0
      for (const token of tokens) {
        minimum = Math.max(minimum, atomic ? token : Math.min(token, 132))
        sum += token
      }
      natural = Math.max(natural, sum + space * (tokens.length - 1))
      return tokens
    })
    return { kind, parenthetical: text.includes('('), paragraphs, space, natural, minimum }
  }
}

export function wrap(cell: Cell, width: number) {
  const limit = width + 1e-8
  let lines = 0
  let last = 0
  let breaks = 0
  for (const tokens of cell.paragraphs) {
    lines++
    last = 0
    for (const token of tokens) {
      if (last && last + cell.space + token > limit) {
        lines++
        last = 0
      }
      if (token > limit) {
        const cuts = Math.ceil((token - limit) / width)
        breaks += cuts
        lines += cuts
        last = token - cuts * width
      } else {
        last += (last ? cell.space : 0) + token
      }
    }
  }
  return { lines, last, breaks }
}

export function breakpoints(cells: Cell[], minimum: number, maximum: number) {
  const points = new Map<number, number>([
    [minimum, Infinity],
    [maximum, Infinity],
  ])
  for (const cell of cells) {
    let low = minimum
    let count = wrap(cell, low).lines
    for (let i = 0; i < 18 && count > cell.paragraphs.length && low < cell.natural; i++) {
      let high = cell.natural
      for (let step = 0; step < 8; step++) {
        const mid = (low + high) / 2
        if (wrap(cell, mid).lines < count) high = mid
        else low = mid
      }
      const next = Math.min(maximum, Math.ceil(high * 4) / 4)
      const fewer = wrap(cell, next).lines
      points.set(next, (points.get(next) ?? 0) + count - fewer)
      low = next
      count = fewer
    }
  }
  return [...points]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 18)
    .map(([width]) => width)
    .sort((a, b) => a - b)
}
