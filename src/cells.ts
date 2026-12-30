export type CellKind = 'num' | 'id' | 'status' | 'numList' | 'label' | 'code' | 'prose' | 'empty'

export type ColumnKind = CellKind | 'mixed'

const statuses = new Set([
  'ok',
  'pass',
  'passed',
  'passing',
  'done',
  'complete',
  'completed',
  'success',
  'succeeded',
  'successful',
  'active',
  'enabled',
  'online',
  'up',
  'healthy',
  'ready',
  'approved',
  'verified',
  'live',
  'merged',
  'resolved',
  'closed',
  'fixed',
  'shipped',
  'deployed',
  'green',
  'valid',
  'accepted',
  'confirmed',
  'paid',
  'clear',
  'cleared',
  'good',
  'open',
  'pending',
  'running',
  'in progress',
  'queued',
  'waiting',
  'paused',
  'idle',
  'scheduled',
  'loading',
  'building',
  'deploying',
  'syncing',
  'starting',
  'stopping',
  'retrying',
  'processing',
  'draft',
  'review',
  'in review',
  'reviewing',
  'blocked',
  'hold',
  'on hold',
  'stale',
  'partial',
  'yellow',
  'amber',
  'warn',
  'warning',
  'degraded',
  'slow',
  'unverified',
  'todo',
  'to do',
  'new',
  'not started',
  'backlog',
  'triaged',
  'assigned',
  'deferred',
  'snoozed',
  'fail',
  'failed',
  'failing',
  'failure',
  'error',
  'err',
  'errored',
  'crash',
  'crashed',
  'timeout',
  'timed out',
  'cancel',
  'canceled',
  'cancelled',
  'abort',
  'aborted',
  'skip',
  'skipped',
  'ignored',
  'disabled',
  'offline',
  'down',
  'unhealthy',
  'dead',
  'broken',
  'invalid',
  'rejected',
  'denied',
  'declined',
  'expired',
  'missing',
  'lost',
  'red',
  'critical',
  'severe',
  'unpaid',
  'overdue',
  'refunded',
  'revoked',
  'deleted',
  'archived',
  'deprecated',
  'removed',
  'dropped',
  'flaky',
  'unstable',
  'unknown',
  'stopped',
  'terminated',
  'killed',
  'oom',
])
const units = new Set([
  '%',
  '‰',
  'x',
  'X',
  '×',
  'ns',
  'us',
  'µs',
  'μs',
  'ms',
  's',
  'sec',
  'secs',
  'min',
  'mins',
  'm',
  'h',
  'hr',
  'hrs',
  'd',
  'day',
  'days',
  'w',
  'wk',
  'wks',
  'mo',
  'yr',
  'yrs',
  'y',
  'b',
  'B',
  'kB',
  'KB',
  'MB',
  'GB',
  'TB',
  'PB',
  'KiB',
  'MiB',
  'GiB',
  'TiB',
  'PiB',
  'bit',
  'bits',
  'bps',
  'kbps',
  'Mbps',
  'Gbps',
  'B/s',
  'kB/s',
  'KB/s',
  'MB/s',
  'GB/s',
  'KiB/s',
  'MiB/s',
  'Hz',
  'kHz',
  'MHz',
  'GHz',
  'req/s',
  'ops/s',
  'tok/s',
  't/s',
  'fps',
  'rpm',
  'qps',
  'rps',
  'tps',
  'px',
  'em',
  'rem',
  'pt',
  'pts',
  'vh',
  'vw',
  'deg',
  'rad',
  'mm',
  'cm',
  'km',
  'kg',
  'g',
  'mg',
  'lb',
  'lbs',
  'oz',
  'ft',
  'in',
  'mi',
  'W',
  'kW',
  'MW',
  'mW',
  'V',
  'mV',
  'A',
  'mA',
  'K',
  '°C',
  '°F',
  'dB',
  'pp',
  'bp',
  'k',
  'M',
  'G',
  'T',
  'bn',
  'mn',
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'CAD',
  'AUD',
  'CHF',
  'CNY',
  'INR',
])
const currencies = new Set(['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'CHF', 'CNY', 'INR'])
const digit = (c: string) => c >= '0' && c <= '9'
const signed = (text: string) => '+-−'.includes(text[0])

function numberToken(text: string) {
  let i = 0
  if ('~<>≈≤≥±'.includes(text[i])) i++
  if (text[i] === ' ') i++
  if (signed(text[i] ?? '')) i++
  if ('$€£¥₹¢₩₽₿'.includes(text[i])) i++
  else if (currencies.has(text.slice(i, i + 3)) && text[i + 3] === ' ') i += 4
  const start = i
  while (digit(text[i])) i++
  if (text[i] === ',' && (i === start || i - start > 3)) return false
  while (text[i] === ',') {
    i++
    for (let j = 0; j < 3; j++) if (!digit(text[i++])) return false
  }
  if (text[i] === '.' && digit(text[i + 1])) {
    i++
    while (digit(text[i])) i++
  }
  if (i === start) return false
  if (text[i] === 'e' || text[i] === 'E') {
    let j = i + 1
    if ('+-'.includes(text[j])) j++
    if (digit(text[j])) {
      while (digit(text[j])) j++
      i = j
    }
  }
  return i === text.length || units.has(text.slice(i).trim())
}

function numericKind(text: string) {
  if (numberToken(text)) return 'num'
  for (const sep of [' / ', '/', ', ', '|', '·', ';']) {
    if (!text.includes(sep)) continue
    const parts = text.split(sep).map((p) => p.trim())
    if (parts.every(numberToken))
      return parts.length === 2 && sep.includes('/') && parts.every(signed) ? 'num' : 'numList'
  }
}

export function classifyCell(input: string): CellKind {
  const text = input.trim()
  if (
    !text ||
    text.toLowerCase() === 'n/a' ||
    (text.length <= 3 && [...text].every((c) => '-–—―'.includes(c)))
  )
    return 'empty'
  const numeric = numericKind(text)
  if (numeric) return numeric
  if (text.length <= 26) {
    const status = '✓✔✕✗×●○◉◌◐▲⚠•·▪■□'.includes(text[0]) ? text.slice(1).trim() : text
    if (statuses.has(status.toLowerCase().replaceAll('-', ' ').replaceAll('_', ' '))) return 'status'
  }
  if (['`', '=>', '->', '::', '==', '!=', '<=', '>=', '&&', '||'].some((op) => text.includes(op)))
    return 'code'
  let words = 0,
    hasDigit = false,
    inWord = false
  for (const c of text) {
    if (!c.trim()) inWord = false
    else if (!inWord) {
      inWord = true
      words++
    }
    if (digit(c)) hasDigit = true
  }
  if (words === 1) {
    if (text.startsWith('--') || ['\\', '=', '{', '(', '['].some((c) => text.includes(c))) return 'code'
    if (text.includes('/') && !(text.length <= 7 && text.toUpperCase() === text && !text.startsWith('/')))
      return 'code'
    const dot = text.lastIndexOf('.')
    if (dot > 0 && dot < text.length - 1 && !digit(text[dot + 1])) return 'code'
    if (
      hasDigit &&
      [...text].every((c) => digit(c) || c.toLowerCase() !== c.toUpperCase() || '#_:-.'.includes(c))
    )
      return 'id'
    return text.includes('_') ? 'code' : 'label'
  }
  if (['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'].some((m) => text.startsWith(m + ' /')))
    return 'code'
  if (
    words >= 6 ||
    text.length >= 40 ||
    text.endsWith('…') ||
    text.endsWith('...') ||
    (words >= 3 && '.!?'.includes(text[text.length - 1])) ||
    (words >= 4 && [', ', '; ', ': '].some((c) => text.includes(c)))
  )
    return 'prose'
  return 'label'
}

export function classifyColumn(kinds: readonly CellKind[]): ColumnKind {
  const counts = new Map<CellKind, number>()
  let total = 0
  for (const kind of kinds) {
    if (kind === 'empty') continue
    counts.set(kind, (counts.get(kind) ?? 0) + 1)
    total++
  }
  if (!total) return 'empty'
  for (const [kind, count] of counts) if (count * 100 >= 55 * total) return kind
  if ((counts.get('prose') ?? 0) * 100 >= 30 * total) return 'prose'
  if ((counts.get('numList') ?? 0) * 100 >= 45 * total) return 'numList'
  if ((counts.get('code') ?? 0) * 100 >= 40 * total) return 'code'
  return 'mixed'
}

export function sampleRows(widths: readonly (readonly number[])[]) {
  const count = Math.min(widths.length, 32)
  const uniform = Array.from({ length: count }, (_, i) =>
    Math.round((i * (widths.length - 1)) / Math.max(1, count - 1)),
  )
  const indices = new Set(uniform)
  if (widths.length > 32) {
    const widest: number[][] = []
    widths.forEach((row, r) =>
      row.forEach((width, c) => {
        if (!Number.isFinite(width)) return
        const top = (widest[c] ??= [])
        let pos = top.length
        while (pos && width > widths[top[pos - 1]][c]) pos--
        if (pos < 8) top.splice(pos, 0, r)
        if (top.length > 8) top.pop()
      }),
    )
    for (let rank = 0; rank < 8 && indices.size < 64; rank++) {
      for (const top of widest) {
        if (top?.[rank] !== undefined) indices.add(top[rank])
        if (indices.size === 64) break
      }
    }
  }
  return { uniform, indices: [...indices].sort((a, b) => a - b) }
}
