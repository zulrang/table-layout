import type { Layout } from './types.js'

export interface Motion {
  readonly width: number
  readonly left: number
  readonly velocity: number
}

export function advanceMotion(
  previous: Motion | undefined,
  target: Layout,
  elapsedMs: number,
  mode: 'resize' | 'toggle' = 'resize',
): Motion {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0)
    throw new RangeError('Expected nonnegative elapsed milliseconds')
  if (!previous || mode === 'toggle') return { width: target.width, left: target.left, velocity: 0 }
  const seconds = Math.min(2, elapsedMs / 1000)
  const omega = (2 * Math.PI) / 0.2
  const offset = previous.width - target.width
  const velocity = previous.velocity * offset > 0 ? 0 : previous.velocity
  const slope = velocity + omega * offset
  const decay = Math.exp(-omega * seconds)
  const remaining = (offset + slope * seconds) * decay
  if (offset * remaining <= 0 || Math.abs(remaining) < 1 / 256)
    return { width: target.width, left: target.left, velocity: 0 }
  const width = target.width + remaining
  const left =
    target.mode === 'hug' || target.mode === 'scroll' ? target.left : (target.paneWidth - width) / 2
  return { width, left, velocity: (velocity - omega * slope * seconds) * decay }
}
