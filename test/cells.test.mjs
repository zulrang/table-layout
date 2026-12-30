import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import * as fc from 'fast-check'
import { classifyCell, classifyColumn, sampleRows } from '../dist/index.js'

const SEED = 20261229
const CELL_KINDS = ['num', 'id', 'status', 'numList', 'label', 'code', 'prose', 'empty']
const NON_EMPTY_KINDS = ['num', 'id', 'status', 'numList', 'label', 'code', 'prose']

describe('classifyCell', () => {
  it('classifies empty values and dash placeholders', () => {
    for (const input of ['', '   ', '\t\n', '—', '–', '-', '--', '---', ' — ', 'n/a', 'N/A']) {
      assert.equal(classifyCell(input), 'empty', `expected empty for ${JSON.stringify(input)}`)
    }
  })

  it('classifies numeric values, units, currency, grouped digits, percentages, and signed diffs', () => {
    const cases = [
      '0',
      '42',
      '-87',
      '+1,152',
      '4.2 ms',
      '4.2ms',
      '+1,152 / -87',
      '+12/-3',
      '+$120 / -$45',
      '-4.2% / +1.8%',
      '$1,234.56',
      '€99.50',
      '£12',
      '-$42.00',
      'USD 250.00',
      '99.9%',
      '+12.5%',
      '1.5e-5',
      '120 req/s',
      '12.5 MB/s',
      '512 MiB',
      '~4.2 ms',
      '<1 ms',
      '≥99%',
      '2.5x',
      '1,234,567',
    ]
    for (const input of cases) {
      assert.equal(classifyCell(input), 'num', `expected num for ${JSON.stringify(input)}`)
    }
  })

  it('classifies numeric lists', () => {
    const cases = [
      '12 / 24 / 48 ms',
      '12 / 24 ms',
      '12/24/48',
      '10, 20, 30',
      '10, 20, 30 ms',
      '1 | 2 | 3',
      '5 · 10 · 15',
      '100 / 200 / 300 req/s',
      '10ms / 20ms / 30ms',
      '1,152, 2,304',
    ]
    for (const input of cases) {
      assert.equal(classifyCell(input), 'numList', `expected numList for ${JSON.stringify(input)}`)
    }
  })

  it('classifies identifiers', () => {
    const cases = [
      'ses_8f2a91',
      'P0',
      'P1',
      '#42',
      'ENG-42',
      'PR-1024',
      '550e8400-e29b-41d4-a716-446655440000',
      'a1b2c3d',
      '0xdeadbeef',
      'v1.2.3',
      '2026-12-29',
      '12:34:56',
    ]
    for (const input of cases) {
      assert.equal(classifyCell(input), 'id', `expected id for ${JSON.stringify(input)}`)
    }
  })

  it('classifies status words', () => {
    const cases = [
      'Passed',
      'Pending',
      'ok',
      'OK',
      'Failed',
      'Running',
      'in progress',
      'in-progress',
      '✓ Passed',
      '● Pending',
      'Timed out',
      'Blocked',
      'Skipped',
    ]
    for (const input of cases) {
      assert.equal(classifyCell(input), 'status', `expected status for ${JSON.stringify(input)}`)
    }
  })

  it('classifies paths and code tokens', () => {
    const cases = [
      '/v2/sessions/list',
      './src/cells.ts',
      '../dist/index.js',
      '~/config.toml',
      'src/cells.ts',
      'C:\\Users\\test\\file.ts',
      'https://example.com/api/v1',
      'GET /v2/sessions/list',
      'cells.ts',
      'package.json',
      'classifyCell(text)',
      'arr[0]',
      '--strict',
      'NODE_ENV=production',
      'std::vec',
      'a => b',
      '`foo`',
      'auth_token_refresh',
    ]
    for (const input of cases) {
      assert.equal(classifyCell(input), 'code', `expected code for ${JSON.stringify(input)}`)
    }
  })

  it('classifies short labels', () => {
    const cases = [
      'Auth token refresh',
      'Alice Chen',
      'CI/CD',
      'US West (Oregon)',
      'Smith, John',
      'TypeScript',
      '3 retries',
    ]
    for (const input of cases) {
      assert.equal(classifyCell(input), 'label', `expected label for ${JSON.stringify(input)}`)
    }
  })

  it('classifies prose', () => {
    const cases = [
      'Verified across sleep...',
      'Verified across sleep…',
      'Verified across sleep cycles.',
      'Added fallback handling for missing environment variables',
      'Connection reset by peer during TLS handshake',
      'Note: please check the logs below',
    ]
    for (const input of cases) {
      assert.equal(classifyCell(input), 'prose', `expected prose for ${JSON.stringify(input)}`)
    }
  })

  it('satisfies seeded property invariants', async () => {
    await fc.assert(
      fc.property(fc.string(), (text) => {
        const kind = classifyCell(text)
        assert.ok(CELL_KINDS.includes(kind))
        assert.equal(classifyCell(text), kind)
        assert.equal(classifyCell(`  \t${text}\n  `), kind)
      }),
      { seed: SEED, numRuns: 300 },
    )
  })
})

describe('classifyColumn', () => {
  it('returns empty for empty or all-empty input', () => {
    assert.equal(classifyColumn([]), 'empty')
    assert.equal(classifyColumn(['empty', 'empty', 'empty']), 'empty')
  })

  it('ignores empty cells when computing ratios', () => {
    const kinds = ['num', 'num', 'label', ...Array.from({ length: 10 }, () => 'empty')]
    assert.equal(classifyColumn(kinds), 'num')
  })

  it('enforces exact dominance and fallback thresholds', () => {
    assert.equal(
      classifyColumn([
        ...Array.from({ length: 11 }, () => 'label'),
        ...Array.from({ length: 9 }, () => 'prose'),
      ]),
      'label',
    )
    assert.equal(
      classifyColumn([
        ...Array.from({ length: 27 }, () => 'label'),
        ...Array.from({ length: 14 }, () => 'prose'),
        ...Array.from({ length: 9 }, () => 'id'),
      ]),
      'mixed',
    )
    assert.equal(
      classifyColumn([
        ...Array.from({ length: 3 }, () => 'prose'),
        ...Array.from({ length: 7 }, () => 'label'),
      ]),
      'label',
    )
    assert.equal(
      classifyColumn([
        ...Array.from({ length: 3 }, () => 'prose'),
        ...Array.from({ length: 4 }, () => 'label'),
        ...Array.from({ length: 3 }, () => 'id'),
      ]),
      'prose',
    )
    assert.equal(
      classifyColumn([
        ...Array.from({ length: 29 }, () => 'prose'),
        ...Array.from({ length: 40 }, () => 'label'),
        ...Array.from({ length: 31 }, () => 'id'),
      ]),
      'mixed',
    )
    assert.equal(
      classifyColumn([
        ...Array.from({ length: 9 }, () => 'numList'),
        ...Array.from({ length: 6 }, () => 'label'),
        ...Array.from({ length: 5 }, () => 'id'),
      ]),
      'numList',
    )
    assert.equal(
      classifyColumn([
        ...Array.from({ length: 11 }, () => 'numList'),
        ...Array.from({ length: 8 }, () => 'label'),
        ...Array.from({ length: 6 }, () => 'id'),
      ]),
      'mixed',
    )
    assert.equal(
      classifyColumn([
        ...Array.from({ length: 2 }, () => 'code'),
        ...Array.from({ length: 2 }, () => 'label'),
        ...Array.from({ length: 1 }, () => 'id'),
      ]),
      'code',
    )
    assert.equal(
      classifyColumn([
        ...Array.from({ length: 39 }, () => 'code'),
        ...Array.from({ length: 31 }, () => 'label'),
        ...Array.from({ length: 30 }, () => 'id'),
      ]),
      'mixed',
    )
  })

  it('checks fallbacks in order: prose, numList, code', () => {
    assert.equal(
      classifyColumn([
        ...Array.from({ length: 7 }, () => 'prose'),
        ...Array.from({ length: 9 }, () => 'numList'),
        ...Array.from({ length: 4 }, () => 'id'),
      ]),
      'prose',
    )
    assert.equal(
      classifyColumn([
        ...Array.from({ length: 10 }, () => 'numList'),
        ...Array.from({ length: 8 }, () => 'code'),
        ...Array.from({ length: 2 }, () => 'id'),
      ]),
      'numList',
    )
  })

  it('ignores empty padding and order under seeded fuzzing', async () => {
    const kindArb = fc.constantFrom(...CELL_KINDS)
    await fc.assert(
      fc.property(
        fc.array(kindArb, { maxLength: 80 }),
        fc.integer({ min: 0, max: 20 }),
        (kinds, emptyPad) => {
          const result = classifyColumn(kinds)
          const padded = [...kinds, ...Array.from({ length: emptyPad }, () => 'empty')]
          assert.equal(classifyColumn(padded), result)
          assert.equal(classifyColumn([...kinds].reverse()), result)

          const nonEmpty = kinds.filter((k) => k !== 'empty')
          if (nonEmpty.length === 0) {
            assert.equal(result, 'empty')
          } else {
            assert.ok(result === 'mixed' || NON_EMPTY_KINDS.includes(result))
          }
        },
      ),
      { seed: SEED, numRuns: 200 },
    )
  })
})

describe('sampleRows', () => {
  it('handles empty and small tables without dropping rows', () => {
    assert.deepEqual(sampleRows([]), { uniform: [], indices: [] })
    assert.deepEqual(sampleRows([[10]]), { uniform: [0], indices: [0] })
    assert.deepEqual(sampleRows([[10], [20]]), { uniform: [0, 1], indices: [0, 1] })

    const rows32 = Array.from({ length: 32 }, (_, i) => [i])
    const res32 = sampleRows(rows32)
    const expected32 = Array.from({ length: 32 }, (_, i) => i)
    assert.deepEqual(res32.uniform, expected32)
    assert.deepEqual(res32.indices, expected32)
  })

  it('samples 32 evenly spaced rows including ends and leaves uniform unbiased', () => {
    const flat = Array.from({ length: 1000 }, () => [10, 10, 10])
    const spiked = Array.from({ length: 1000 }, () => [10, 10, 10])
    spiked[17] = [999, 10, 10]
    spiked[411] = [10, 888, 10]
    spiked[777] = [10, 10, 777]

    const resFlat = sampleRows(flat)
    const resSpiked = sampleRows(spiked)

    assert.equal(resFlat.uniform.length, 32)
    assert.equal(resFlat.uniform[0], 0)
    assert.equal(resFlat.uniform[31], 999)
    assert.deepEqual(resSpiked.uniform, resFlat.uniform)
    assert.ok(resSpiked.indices.includes(17))
    assert.ok(resSpiked.indices.includes(411))
    assert.ok(resSpiked.indices.includes(777))
  })

  it('unions widest rows per column round-robin up to 64 total without mutation', () => {
    const widths = Array.from({ length: 200 }, (_, r) =>
      Array.from({ length: 10 }, (__, c) => (r === 10 + c * 10 + 1 ? 1000 : r % 5)),
    )
    const snapshot = structuredClone(widths)
    for (const row of widths) Object.freeze(row)
    Object.freeze(widths)

    const res = sampleRows(widths)
    assert.equal(res.uniform.length, 32)
    assert.ok(res.indices.length <= 64)
    for (let c = 0; c < 10; c++) {
      assert.ok(res.indices.includes(10 + c * 10 + 1))
    }
    assert.deepEqual(widths, snapshot)
  })

  it('satisfies seeded property invariants for arbitrary and ragged matrices', async () => {
    const rowArb = fc.array(fc.double({ min: -1e6, max: 1e6, noNaN: false }), { maxLength: 12 })
    const matrixArb = fc.array(rowArb, { maxLength: 150 })

    await fc.assert(
      fc.property(matrixArb, (matrix) => {
        const snapshot = matrix.map((row) => row.slice())
        const res = sampleRows(matrix)
        const again = sampleRows(matrix)

        assert.deepEqual(res, again)
        assert.equal(res.uniform.length, Math.min(matrix.length, 32))
        assert.ok(res.indices.length <= Math.min(matrix.length, 64))
        assert.ok(res.indices.length >= res.uniform.length)

        for (let i = 0; i < res.uniform.length; i++) {
          assert.ok(res.uniform[i] >= 0 && res.uniform[i] < matrix.length)
          if (i > 0) assert.ok(res.uniform[i] > res.uniform[i - 1])
          assert.ok(res.indices.includes(res.uniform[i]))
        }

        for (let i = 0; i < res.indices.length; i++) {
          assert.ok(res.indices[i] >= 0 && res.indices[i] < matrix.length)
          if (i > 0) assert.ok(res.indices[i] > res.indices[i - 1])
        }

        if (matrix.length > 0) {
          assert.equal(res.uniform[0], 0)
          assert.equal(res.uniform[res.uniform.length - 1], matrix.length - 1)
        }

        const zeroMatrix = Array.from({ length: matrix.length }, () => [])
        assert.deepEqual(res.uniform, sampleRows(zeroMatrix).uniform)

        assert.equal(matrix.length, snapshot.length)
        for (let r = 0; r < matrix.length; r++) {
          assert.equal(matrix[r].length, snapshot[r].length)
          for (let c = 0; c < matrix[r].length; c++) {
            assert.ok(Object.is(matrix[r][c], snapshot[r][c]))
          }
        }
      }),
      { seed: SEED, numRuns: 150 },
    )
  })
})
