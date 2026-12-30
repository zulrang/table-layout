import type { Layout } from './types.js'

export function tableStyles(layout: Layout, scrollLeft = 0) {
  const scrolling = layout.mode === 'scroll'
  const viewportWidth = scrolling ? layout.viewportWidth : layout.paneWidth
  const fade = scrolling && scrollLeft + viewportWidth < layout.width - 0.5
  return {
    viewport: {
      width: `${viewportWidth}px`,
      marginLeft: scrolling ? `${layout.left}px` : '0px',
      overflowX: scrolling ? 'auto' : 'visible',
      maskImage: fade
        ? `linear-gradient(to right, black calc(100% - ${layout.fade}px), transparent)`
        : 'none',
    },
    table: {
      tableLayout: 'fixed',
      borderSpacing: '0',
      width: `${layout.width}px`,
      marginLeft: scrolling ? '0px' : `${layout.left}px`,
    },
    cells: layout.columns.map((column, i) => {
      const pinned = scrolling && layout.stickyFirst && i === 0
      return {
        boxSizing: 'border-box',
        width: `${column.width}px`,
        paddingLeft: `${column.paddingLeft}px`,
        paddingRight: `${column.paddingRight}px`,
        textAlign: column.align,
        whiteSpace: 'pre-line',
        overflowWrap: 'anywhere',
        position: pinned ? 'sticky' : 'static',
        left: pinned ? '0' : 'auto',
        zIndex: pinned ? '1' : 'auto',
        backgroundColor: pinned ? 'var(--table-bg, Canvas)' : '',
      }
    }),
  }
}
