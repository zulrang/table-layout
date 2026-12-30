# @zulrang/table-layout

`@zulrang/table-layout` is a standalone TypeScript ESM library for responsive text table layouts. It computes column widths, outer placement, CSS style objects, and damped resize motion from rectangular string cells. The layout model draws from [Luke Parker's responsive table video](https://x.com/lukeparkerdev/status/2137792806144131221).

[![Animated 36-second demo of @zulrang/table-layout showing notes wrapping, two-line headers, a pinned first column, and streaming rows](https://raw.githubusercontent.com/zulrang/table-layout/v0.1.0/docs/demo.webp)](https://github.com/zulrang/table-layout/releases/download/v0.1.0/table-layout-demo.mp4)

36-second silent demo showing notes wrapping, two-line headers, a pinned first column, and streaming rows. [Watch the 1080p MP4](https://github.com/zulrang/table-layout/releases/download/v0.1.0/table-layout-demo.mp4).

## Install

Install the `v0.1.0` release tarball directly from GitHub Releases.

```sh
npm install https://github.com/zulrang/table-layout/releases/download/v0.1.0/zulrang-table-layout-0.1.0.tgz
```

## Quick start

Call `prepareTable` with `headers`, `rows`, and an optional `measure` callback. Call `table.layout(paneWidth)` on resize, `tableStyles(layout, scrollLeft)` on resize and scroll, and feed each `advanceMotion` frame back into the next call.

```js
import { prepareTable, tableStyles, advanceMotion } from '@zulrang/table-layout'

const table = prepareTable({
	headers: ['ID', 'Status', 'Latency', 'Notes'],
	rows: [
		['ses_8f2a91', 'Passed', '4.2 ms', 'Verified across sleep and resume'],
		['ses_9c1b04', 'Pending', '18.7 ms', 'Waiting on cold cache warm-up'],
	],
})

let layout = table.layout(960)
let styles = tableStyles(layout, 0)
let frame = advanceMotion(undefined, layout, 0, 'resize')

table.append([['ses_a04e19', 'Passed', '112.4 ms', 'Longer note streamed later']])
layout = table.layout(960)
styles = tableStyles(layout, 0)
frame = advanceMotion(frame, layout, 16, 'resize')
console.log(layout.mode, styles.table.width, frame.width)
```

## Browser styles, measurement, and SSR

`tableStyles(layout, scrollLeft = 0)` returns `{ viewport, table, cells }` as camelCase CSS style objects. Apply `viewport` to the scrolling wrapper, `table` to the fixed-layout `<table>`, and `cells[i]` to every `<th>` and `<td>` in column `i`. Recompute `tableStyles` on scroll and resize so the right-edge fade mask clears at the scroll end. Set `--table-bg` on an ancestor element to give a sticky first column an opaque background.

In a browser, pass a `measure(text, role)` callback backed by `CanvasRenderingContext2D.measureText` after `document.fonts.ready` resolves. When you omit `measure`, the library defaults to `8` units per Unicode code point. The package reads no DOM globals, so you can run `prepareTable`, `layout`, and `tableStyles` during SSR and re-prepare with Canvas metrics on the client.

`advanceMotion(previous, layout, elapsedMs, mode)` accepts `'resize'` or `'toggle'` for `mode`. Pass `undefined` for `previous` on the initial frame, then pass each returned `{ width, left, velocity }` object back as `previous`.

## Layout model and math reference

`prepareTable` classifies every cell across all rows to fold each column into `num`, `id`, `status`, `numList`, `label`, `code`, `prose`, `empty`, or `mixed`. Expensive wrap scoring samples 32 evenly spaced rows plus up to 8 widest outliers per column, capped at 64 rows. Wrapping breaks at whitespace and estimates hard mid-token breaks as `ceil(token / width) - 1`.

Each candidate width minimizes weighted row height, cramp (`0.825`), header (`0.65`), and dead-air (`0.50`) costs. Row height penalty is `m - 1` for `m <= 3` and `2 + 1.35 * (m - 3) + 0.95 * max(0, m - 5)^1.55` for `m > 3`. An empty-void penalty applies when `n >= 5`, `m >= 4`, and `m > m2 + 1`. Steepest descent runs up to 80 steps until gain falls to `0.0004`, followed by swap passes and `0.18` sibling equalization.

Outer widths sit on a `44`-unit grid anchored at `composerWidth` (`696`), with a `40`-unit dead zone, `wide` cap `1120`, and `rescue` cap `1440`. Bleed past `composerWidth` pays `1.05 * (15.5 + 0.8 * extra / 100) * scale * max(1, sqrt(rows / 5))`, plus `4` in `rescue` mode. Placement selects `hug`, `flush`, `wide`, `rescue`, or `scroll` with `fade` set to `24` and `stickyFirst` enabled when column 0 fits within `45%` of `viewportWidth`.

## Inferred choices and behavior

This package infers scanner vocabulary, default `8`-unit word metrics, 18-point breakpoint pruning, and solver tie breaks. It also chooses `max(0, width - p85) / max(40, p85)` dead-air normalization, concrete scaling choices inside demo ranges, and critically damped spring tuning (`omega = 2 * pi / 0.2`). Same-pane streaming via `append` holds small growth below `6` units only when the new column minima fit inside the held width.

## Development

Run tests, try the included example, or pack a local tarball from the repository root.

```sh
npm ci
npm test
npm run example
mkdir -p _local
npm pack --pack-destination _local
```

To test a local tarball in another Node.js project, pass its path to `npm install`.

```sh
npm install /absolute/path/to/zulrang-table-layout-0.1.0.tgz
```
