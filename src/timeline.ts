export const RANGE_START_YEAR = 592
export const RANGE_START_MONTH = 1
export const RANGE_END_YEAR = 1869
export const RANGE_END_MONTH = 6

export interface YearMonth {
  year: number
  month: number
}

export interface Speed {
  id: string
  monthsPerSecond: number
  label: string
}

export interface EraDef {
  name: string
  index: number
}

export interface NengoPoint {
  name: string
  index: number
  epochYear: number
}

export function dateToIndex(year: number, month: number): number {
  return (year - RANGE_START_YEAR) * 12 + (month - RANGE_START_MONTH)
}

export function parseYearMonth(value: string): YearMonth {
  const match = /^(\d{3,4})-(\d{2})$/.exec(value.trim())
  if (!match) throw new Error(`日付の形式が違います: ${value}`)
  const year = Number(match[1])
  const month = Number(match[2])
  if (month < 1 || month > 12) throw new Error(`月が範囲外です: ${value}`)
  return { year, month }
}

export function indexToDate(index: number): YearMonth {
  const year = RANGE_START_YEAR + Math.floor(index / 12)
  const month = (index % 12) + 1
  return { year, month }
}

export const TIMELINE_START = dateToIndex(RANGE_START_YEAR, RANGE_START_MONTH)
export const TIMELINE_END = dateToIndex(RANGE_END_YEAR, RANGE_END_MONTH)

export const SPEEDS: Speed[] = [
  { id: '1m', monthsPerSecond: 1, label: '1ヶ月' },
  { id: '6m', monthsPerSecond: 6, label: '半年' },
  { id: '1y', monthsPerSecond: 12, label: '1年' },
  { id: '2y', monthsPerSecond: 24, label: '2年' },
  { id: '5y', monthsPerSecond: 60, label: '5年' },
  { id: '10y', monthsPerSecond: 120, label: '10年' },
  { id: '20y', monthsPerSecond: 240, label: '20年' },
]

export const ERAS: EraDef[] = [
  { name: '飛鳥', index: dateToIndex(592, 1) },
  { name: '奈良', index: dateToIndex(710, 3) },
  { name: '平安', index: dateToIndex(794, 1) },
  { name: '鎌倉', index: dateToIndex(1185, 3) },
  { name: '南北朝', index: dateToIndex(1336, 1) },
  { name: '室町', index: dateToIndex(1392, 10) },
  { name: '戦国', index: dateToIndex(1467, 1) },
  { name: '安土桃山', index: dateToIndex(1573, 7) },
  { name: '江戸', index: dateToIndex(1603, 2) },
  { name: '幕末', index: dateToIndex(1853, 6) },
  { name: '明治', index: dateToIndex(1868, 1) },
]

export function eraOverlaps(start: number, end: number, eraIndex: number, timelineEnd: number): boolean {
  if (eraIndex < 0 || eraIndex >= ERAS.length) return false
  const open = ERAS[eraIndex].index
  const close = ERAS[eraIndex + 1]?.index ?? timelineEnd + 1
  return start < close && end >= open
}

export function eraAt(index: number): string {
  let name = ERAS[0].name
  for (const era of ERAS) {
    if (era.index <= index) name = era.name
    else break
  }
  return name
}

export function nengoAt(index: number, nengo: NengoPoint[]): { name: string; year: number } | null {
  let current: NengoPoint | null = null
  for (const item of nengo) {
    if (item.index <= index) current = item
    else break
  }
  if (!current) return null
  const now = indexToDate(index)
  return { name: current.name, year: now.year - current.epochYear + 1 }
}

export function describeTime(index: number, nengo: NengoPoint[]): {
  date: string
  gengo: string
  era: string
} {
  const { year, month } = indexToDate(index)
  const gengo = nengoAt(index, nengo)
  return {
    date: `${year}年${month}月`,
    gengo: gengo ? `${gengo.name}${gengo.year}年` : '',
    era: eraAt(index),
  }
}
