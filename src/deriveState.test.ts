import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { castleLordNames, castleVisible, EVENT_TYPES, eventVisible, flightPoint, headPlacement, placementAt, placeNameAt, prepare, surveyTrail } from './deriveState.ts'
import { dateToIndex } from './timeline.ts'
import type { Dataset, HistEvent } from './types.ts'

function event(partial: Partial<HistEvent> & Pick<HistEvent, 'id' | 'type' | 'index'>): HistEvent {
  return {
    date: '1180-08',
    year: 1180,
    month: 8,
    order: 0,
    title: partial.id,
    summary: '',
    personIds: [],
    placeId: 'a',
    importance: 1,
    scope: '',
    ...partial,
  }
}

function dataset(events: HistEvent[]): Dataset {
  return {
    people: [
      { id: 'p', name: '人', kana: '', category: 'bushi', birth: '', death: '', summary: '', wiki: '' },
    ],
    places: [
      { id: 'a', name: '甲', kind: 'castle', lat: 35, lng: 135 },
      { id: 'b', name: '乙', kind: 'castle', lat: 36, lng: 136 },
    ],
    events,
    placeNames: [],
    castleLords: [],
    nengo: [],
  }
}

describe('人物の位置', () => {
  const prepared = prepare(dataset([
    event({ id: 'in', type: 'appear', index: 10, placeId: 'a', personIds: ['p'] }),
    event({ id: 'go', type: 'move', index: 12, placeId: 'b', personIds: ['p'], order: 1 }),
    event({ id: 'out', type: 'death', index: 14, placeId: 'b', personIds: ['p'], order: 2 }),
  ]))

  it('登場前はいない', () => {
    assert.equal(placementAt(prepared, 'p', 9), null)
  })

  it('到着した月はその場所にいる', () => {
    assert.deepEqual(placementAt(prepared, 'p', 12), {
      placeId: 'b',
      fromPlaceId: null,
      t: 1,
    })
  })

  it('道中は前の場所から次の場所まで出続ける', () => {
    const placement = placementAt(prepared, 'p', 11.5)
    assert.equal(placement?.placeId, 'b')
    assert.equal(placement?.fromPlaceId, 'a')
    assert.equal(placement?.t, 0.5)
  })

  it('長い滞在のあいだは動かず、到着前だけ進む', () => {
    const stayed = prepare(dataset([
      event({ id: 'in', type: 'appear', index: 0, placeId: 'a', personIds: ['p'] }),
      event({ id: 'go', type: 'move', index: 20, placeId: 'b', personIds: ['p'], order: 1 }),
    ]))
    assert.equal(placementAt(stayed, 'p', 10)?.placeId, 'a')
    assert.equal(placementAt(stayed, 'p', 10)?.fromPlaceId, null)
    const midway = placementAt(stayed, 'p', 19.5)
    assert.equal(midway?.fromPlaceId, 'a')
    assert.equal(midway?.placeId, 'b')
    assert.equal(midway?.t, 0.5)
  })

  it('死去した月は残り、翌月から消える', () => {
    assert.equal(placementAt(prepared, 'p', 14)?.placeId, 'b')
    assert.equal(placementAt(prepared, 'p', 15), null)
  })

  it('帰国した月は残り、翌月から消える', () => {
    const left = prepare(dataset([
      event({ id: 'in', type: 'appear', index: 10, placeId: 'a', personIds: ['p'] }),
      event({ id: 'go', type: 'depart', index: 12, placeId: 'a', personIds: ['p'] }),
    ]))
    assert.equal(placementAt(left, 'p', 12)?.placeId, 'a')
    assert.equal(placementAt(left, 'p', 13), null)
  })
})

describe('首の飛行', () => {
  const prepared = prepare(dataset([
    event({ id: 'in', type: 'appear', index: 10, placeId: 'a', personIds: ['p'] }),
    event({ id: 'die', type: 'death', index: 12, placeId: 'a', personIds: ['p'] }),
    event({ id: 'show', type: 'note', index: 14, placeId: 'a', personIds: ['p'], scope: 'flight' }),
    event({ id: 'fly', type: 'note', index: 15, placeId: 'b', personIds: ['p'], scope: 'flight', order: 1 }),
  ]))

  it('晒されている月は出発の場所に留まる', () => {
    assert.deepEqual(headPlacement(prepared.flights.get('p'), 14), {
      placeId: 'a',
      fromPlaceId: null,
      flying: false,
    })
  })

  it('着く月は前の場所から飛び、翌月には消える', () => {
    assert.deepEqual(headPlacement(prepared.flights.get('p'), 15), {
      placeId: 'b',
      fromPlaceId: 'a',
      flying: true,
    })
    assert.equal(headPlacement(prepared.flights.get('p'), 16), null)
  })

  it('死去の翌月でも首は出る', () => {
    assert.equal(placementAt(prepared, 'p', 14), null)
    assert.equal(headPlacement(prepared.flights.get('p'), 14)?.placeId, 'a')
  })

  it('弧の中間は直線より北に膨らむ', () => {
    const mid = flightPoint({ lat: 35, lng: 135 }, { lat: 36, lng: 140 }, 0.5)
    assert.ok(mid.lat > 35.5)
    assert.ok(mid.lng > 135 && mid.lng < 140)
  })
})

describe('城', () => {
  const built = dateToIndex(1583, 9)
  const fallen = dateToIndex(1615, 5)
  const rebuilt = dateToIndex(1620, 1)
  const prepared = prepare(dataset([
    event({ id: 'up', type: 'castle_built', index: built, placeId: 'a' }),
    event({ id: 'down', type: 'castle_fallen', index: fallen, placeId: 'a', order: 1 }),
    event({ id: 'again', type: 'castle_built', index: rebuilt, placeId: 'a', order: 2 }),
  ]))
  const intervals = prepared.castles.get('a')

  it('築城の月から落城の前月まで見え、再建で戻る', () => {
    assert.equal(castleVisible(intervals, built), true)
    assert.equal(castleVisible(intervals, fallen - 1), true)
    assert.equal(castleVisible(intervals, fallen), false)
    assert.equal(castleVisible(intervals, rebuilt - 1), false)
    assert.equal(castleVisible(intervals, rebuilt), true)
  })
})

describe('測量の足跡', () => {
  const places = new Map([
    ['edo', { lat: 0, lng: 0 }],
    ['a', { lat: 1, lng: 1 }],
    ['b', { lat: 2, lng: 2 }],
    ['c', { lat: 3, lng: 3 }],
  ])
  const track = [
    { index: 0, placeId: 'edo' },
    { index: 2, placeId: 'a' },
    { index: 3, placeId: 'b' },
    { index: 5, placeId: 'edo' },
    { index: 7, placeId: 'c' },
  ]

  it('測り終えた岸を結び、江戸へ戻る直線は残さない', () => {
    assert.deepEqual(surveyTrail(track, places, 4, 'edo', null), [
      [
        [1, 1],
        [2, 2],
      ],
    ])
  })

  it('次の測量は別の線になる', () => {
    const longer = [...track, { index: 8, placeId: 'a' }]
    assert.deepEqual(surveyTrail(longer, places, 8, 'edo', null), [
      [
        [1, 1],
        [2, 2],
      ],
      [
        [3, 3],
        [1, 1],
      ],
    ])
  })

  it('江戸を出た途中は出発点から今の位置まで線を延ばす', () => {
    assert.deepEqual(surveyTrail(track, places, 6, 'edo', { fromId: 'edo', lat: 1.5, lng: 1.5 }), [
      [
        [1, 1],
        [2, 2],
      ],
      [
        [0, 0],
        [1.5, 1.5],
      ],
    ])
  })
})

describe('出来事の絞り込み', () => {
  const battle = { type: 'battle' as const, title: '桶狭間の戦い', summary: '今川義元が討たれる' }
  const move = { type: 'move' as const, title: '織田信長が清洲へ移る', summary: '' }
  const all = new Set(EVENT_TYPES)

  it('種類を選ぶとその種類だけ残る', () => {
    const battles = new Set<typeof battle.type>(['battle'])
    assert.equal(eventVisible(battle, '', all), true)
    assert.equal(eventVisible(move, '', battles), false)
    assert.equal(eventVisible(battle, '', battles), true)
    assert.equal(eventVisible(move, '', new Set()), true)
  })

  it('言葉は題名と読みに合い、カタカナもひらがなと同じ', () => {
    assert.equal(eventVisible(battle, '桶狭間', all), true)
    assert.equal(eventVisible(battle, '関ヶ原', all), false)
    assert.equal(eventVisible(move, 'ノブナガ', all, 'おだのぶなが'), true)
    assert.equal(eventVisible(battle, '合戦', all), true)
    assert.equal(eventVisible(battle, '桶狭間 討た', all), true)
    assert.equal(eventVisible(battle, '桶狭間 信長', all), false)
  })
})

describe('城主', () => {
  const lords = [
    { placeId: 'edo', personId: 'ieyasu', index: dateToIndex(1590, 8), end: dateToIndex(1605, 3) },
    { placeId: 'edo', personId: 'hidetada', index: dateToIndex(1605, 4), end: dateToIndex(1623, 7) },
    { placeId: 'hagi', personId: 'takachika', index: dateToIndex(1836, 1), end: null },
  ]
  const people = new Map([
    ['ieyasu', { name: '徳川家康' }],
    ['hidetada', { name: '徳川秀忠' }],
    ['takachika', { name: '毛利敬親' }],
  ])

  it('その月の城主の名を返す', () => {
    assert.equal(castleLordNames(lords, people, 'edo', dateToIndex(1590, 7)), '')
    assert.equal(castleLordNames(lords, people, 'edo', dateToIndex(1600, 1)), '徳川家康')
    assert.equal(castleLordNames(lords, people, 'edo', dateToIndex(1605, 3)), '徳川家康')
    assert.equal(castleLordNames(lords, people, 'edo', dateToIndex(1605, 4)), '徳川秀忠')
    assert.equal(castleLordNames(lords, people, 'hagi', dateToIndex(1860, 1)), '毛利敬親')
  })
})

describe('地名', () => {
  const place = { id: 'heian', name: '山背', kind: 'capital' as const, lat: 35, lng: 135 }
  const names = [
    { placeId: 'heian', index: dateToIndex(794, 10), name: '平安京' },
    { placeId: 'heian', index: dateToIndex(1185, 3), name: '京都' },
  ]

  it('その月までに始まった最後の呼び名を使う', () => {
    assert.equal(placeNameAt(place, names, dateToIndex(700, 1)), '山背')
    assert.equal(placeNameAt(place, names, dateToIndex(794, 10)), '平安京')
    assert.equal(placeNameAt(place, names, dateToIndex(1600, 5)), '京都')
  })
})
