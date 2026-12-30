import type { ColumnKind } from './cells.js'

export type Row = readonly string[]
export type Measure = (text: string, role: 'header' | 'body') => number

export interface TableInput {
  readonly headers: Row
  readonly rows: readonly Row[]
  readonly measure?: Measure
  readonly composerWidth?: number
}

export interface ColumnLayout {
  readonly kind: ColumnKind
  readonly align: 'left' | 'right'
  readonly width: number
  readonly paddingLeft: number
  readonly paddingRight: number
  readonly p50: number
  readonly p85: number
}

export type Layout = {
  readonly paneWidth: number
  readonly width: number
  readonly left: number
  readonly compact: boolean
  readonly columns: readonly ColumnLayout[]
} & (
  | { readonly mode: 'hug' | 'flush' | 'wide' | 'rescue' }
  | {
      readonly mode: 'scroll'
      readonly viewportWidth: number
      readonly stickyFirst: boolean
      readonly fade: 24
    }
)

export interface PreparedTable {
  layout(paneWidth: number): Layout
  append(rows: readonly Row[]): void
}
