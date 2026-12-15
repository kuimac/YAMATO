import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  SPEEDS,
  TIMELINE_END,
  dateToIndex,
  describeTime,
  eraAt,
  eraOverlaps,
  indexToDate,
  nengoAt,
} from './timeline.ts'

describe('月インデックス', () => {
  it('592年1月を 0 にする', () => {
    assert.equal(dateToIndex(592, 1), 0)
    assert.deepEqual(indexToDate(0), { year: 592, month: 1 })
  })

  it('年をまたぐ', () => {
    assert.equal(dateToIndex(593, 1), 12)
    assert.deepEqual(indexToDate(13), { year: 593, month: 2 })
  })

  it('終端は 1869年6月', () => {
    assert.deepEqual(indexToDate(TIMELINE_END), { year: 1869, month: 6 })
  })
})

describe('速度と時代', () => {
  it('1秒あたりの月数', () => {
    const months = Object.fromEntries(SPEEDS.map((speed) => [speed.id, speed.monthsPerSecond]))
    assert.deepEqual(months, { '1m': 1, '6m': 6, '1y': 12, '2y': 24, '5y': 60, '10y': 120, '20y': 240 })
  })

  it('時代名', () => {
    assert.equal(eraAt(dateToIndex(600, 1)), '飛鳥')
    assert.equal(eraAt(dateToIndex(710, 3)), '奈良')
    assert.equal(eraAt(dateToIndex(1180, 8)), '平安')
    assert.equal(eraAt(dateToIndex(1185, 3)), '鎌倉')
    assert.equal(eraAt(dateToIndex(1467, 1)), '戦国')
    assert.equal(eraAt(dateToIndex(1853, 6)), '幕末')
    assert.equal(eraAt(dateToIndex(1868, 1)), '明治')
  })

  it('活動期間が時代と重なるか', () => {
    const sengoku = 6
    const azuchi = 7
    const asuka = 0
    assert.equal(
      eraOverlaps(dateToIndex(1570, 1), dateToIndex(1582, 6), sengoku, TIMELINE_END),
      true,
    )
    assert.equal(
      eraOverlaps(dateToIndex(1570, 1), dateToIndex(1582, 6), azuchi, TIMELINE_END),
      true,
    )
    assert.equal(
      eraOverlaps(dateToIndex(1570, 1), dateToIndex(1582, 6), asuka, TIMELINE_END),
      false,
    )
    assert.equal(
      eraOverlaps(dateToIndex(1467, 1), dateToIndex(1573, 6), azuchi, TIMELINE_END),
      false,
    )
  })

  it('元号の年数', () => {
    const nengo = [
      { name: '治承', index: dateToIndex(1177, 8), epochYear: 1177 },
      { name: '養和', index: dateToIndex(1181, 7), epochYear: 1181 },
      { name: '元暦', index: dateToIndex(1184, 4), epochYear: 1184 },
      { name: '明徳', index: dateToIndex(1392, 10), epochYear: 1390 },
    ]
    assert.deepEqual(nengoAt(dateToIndex(1180, 8), nengo), { name: '治承', year: 4 })
    assert.deepEqual(nengoAt(dateToIndex(1392, 10), nengo), { name: '明徳', year: 3 })
    const label = describeTime(dateToIndex(1180, 8), nengo)
    assert.equal(label.date, '1180年8月')
    assert.equal(label.gengo, '治承4年')
    assert.equal(label.era, '平安')
  })
})
