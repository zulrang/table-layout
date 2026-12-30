import { prepareTable } from '@zulrang/table-layout'

const table = prepareTable({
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
    [
      'ses_1b6e2c',
      'Drawer tap response',
      'Passed',
      '1.9 ms',
      '+997 / -92',
      'Answers on the first frame with no extra layout pass',
    ],
    [
      'ses_5a19fe',
      'Delta bundle verifier',
      'Failed',
      '41.0 ms',
      '+2,145 / -58',
      'Retrying signature check after the staging mirror rotated',
    ],
  ],
})
for (const pane of [480, 825, 1120, 1544]) {
  const layout = table.layout(pane)
  console.log({ pane, mode: layout.mode, width: layout.width, left: layout.left })
  console.table(layout.columns)
}
