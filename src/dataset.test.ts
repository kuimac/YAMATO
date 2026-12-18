import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { buildDataset } from './dataset.ts'
import { castleLordNames, castleVisible, placementAt, placeNameAt, prepare } from './deriveState.ts'
import { dateToIndex, describeTime } from './timeline.ts'

const data = buildDataset({
  people: readFileSync('public/data/people.csv', 'utf8'),
  places: readFileSync('public/data/places.csv', 'utf8'),
  placeNames: readFileSync('public/data/place_names.csv', 'utf8'),
  castleLords: readFileSync('public/data/castle_lords.csv', 'utf8'),
  events: readFileSync('public/data/events.csv', 'utf8'),
  nengo: readFileSync('public/data/nengo.csv', 'utf8'),
})
const prepared = prepare(data)

describe('初期データ', () => {
  it('各人物にウィキペディアの項目名がある', () => {
    assert.equal(data.people.find((person) => person.id === 'kammu')?.wiki, '桓武天皇')
    assert.equal(data.people.find((person) => person.id === 'shirakawa')?.wiki, '白河天皇')
    assert.equal(data.people.find((person) => person.id === 'kanbei')?.wiki, '黒田孝高')
    assert.ok(data.people.every((person) => person.wiki.length > 0))
  })

  it('地名はその月の呼び名になる', () => {
    const heian = data.places.find((place) => place.id === 'heian')
    const edo = data.places.find((place) => place.id === 'edo')
    assert.ok(heian && edo)
    assert.equal(placeNameAt(heian, data.placeNames, dateToIndex(700, 1)), '山背')
    assert.equal(placeNameAt(heian, data.placeNames, dateToIndex(800, 1)), '平安京')
    assert.equal(placeNameAt(heian, data.placeNames, dateToIndex(1811, 8)), '京都')
    assert.equal(placeNameAt(edo, data.placeNames, dateToIndex(1811, 8)), '江戸城')
    assert.equal(placeNameAt(edo, data.placeNames, dateToIndex(1868, 11)), '東京城')
    assert.equal(data.places.find((place) => place.id === 'rumoi')?.name, 'ルルモッペ')
    assert.equal(data.places.find((place) => place.id === 'shimonoseki')?.name, '赤間関')
  })

  it('城にはその月の城主が付く', () => {
    const people = new Map(data.people.map((person) => [person.id, person]))
    assert.equal(castleLordNames(data.castleLords, people, 'edo', dateToIndex(1600, 1)), '徳川家康')
    assert.equal(castleLordNames(data.castleLords, people, 'edo', dateToIndex(1811, 8)), '徳川家斉')
    assert.equal(castleLordNames(data.castleLords, people, 'azuchi', dateToIndex(1576, 5)), '織田信長')
    assert.equal(castleLordNames(data.castleLords, people, 'nagoya', dateToIndex(1803, 4)), '')
  })

  it('測量の詳しい足跡は survey に分かれる', () => {
    const detailed = data.events.filter((event) => event.scope === 'survey')
    assert.ok(detailed.some((event) => event.personIds.includes('tadataka') && event.type === 'move'))
    assert.ok(detailed.some((event) => event.personIds.includes('mamiya')))
    assert.ok(detailed.some((event) => event.personIds.includes('kageyasu') && event.type === 'note'))
    const overview = data.events.filter((event) => event.personIds.includes('tadataka') && event.scope === '')
    assert.deepEqual(
      overview.map((event) => event.type).sort(),
      ['appear', 'death', 'note'],
    )
  })

  it('奥の細道の道筋は hosomichi に分かれる', () => {
    const road = data.events.filter((event) => event.scope === 'hosomichi')
    assert.equal(road[0]?.date, '1689-03')
    assert.equal(road.at(-1)?.placeId, 'ogaki')
    assert.equal(road.at(-1)?.date, '1689-08')
    const overview = data.events.filter((event) => event.personIds.includes('basho') && event.scope === '')
    assert.deepEqual(
      overview.map((event) => event.type),
      ['appear', 'move', 'death'],
    )
    const history = prepare({
      ...data,
      events: data.events.filter((event) => event.scope !== 'hosomichi' && event.scope !== 'survey'),
    })
    assert.equal(placementAt(history, 'basho', dateToIndex(1689, 5))?.placeId, 'edo')
    const journey = prepare({ ...data, events: data.events.filter((event) => event.scope !== 'survey') })
    assert.equal(placementAt(journey, 'basho', dateToIndex(1689, 3))?.placeId, 'edo')
    assert.equal(placementAt(journey, 'basho', dateToIndex(1689, 4))?.placeId, 'sukagawa')
    assert.equal(placementAt(journey, 'basho', dateToIndex(1689, 5))?.placeId, 'oishida')
    assert.equal(placementAt(journey, 'basho', dateToIndex(1689, 6))?.placeId, 'sakata')
    assert.equal(placementAt(journey, 'basho', dateToIndex(1689, 7))?.placeId, 'yamanaka')
    assert.equal(placementAt(journey, 'basho', dateToIndex(1689, 8))?.placeId, 'ogaki')
  })

  it('各時代を通せる件数がある', () => {
    assert.ok(data.people.length >= 40)
    assert.ok(data.places.length >= 40)
    assert.ok(data.events.length >= 100)
    assert.ok(data.nengo.length >= 100)
  })

  it('1180年8月は治承4年・平安', () => {
    const time = describeTime(dateToIndex(1180, 8), data.nengo)
    assert.equal(time.gengo, '治承4年')
    assert.equal(time.era, '平安')
  })

  it('安土城は築城から焼失の前月まで見える', () => {
    const intervals = prepared.castles.get('azuchi')
    assert.equal(castleVisible(intervals, dateToIndex(1576, 2)), true)
    assert.equal(castleVisible(intervals, dateToIndex(1582, 5)), true)
    assert.equal(castleVisible(intervals, dateToIndex(1582, 6)), false)
  })

  it('大坂城は落城で消え再建で戻る', () => {
    const intervals = prepared.castles.get('osaka')
    assert.equal(castleVisible(intervals, dateToIndex(1615, 4)), true)
    assert.equal(castleVisible(intervals, dateToIndex(1615, 5)), false)
    assert.equal(castleVisible(intervals, dateToIndex(1619, 12)), false)
    assert.equal(castleVisible(intervals, dateToIndex(1620, 1)), true)
  })

  it('信長は本能寺の月にいて翌月から消える', () => {
    assert.equal(placementAt(prepared, 'nobunaga', dateToIndex(1582, 6))?.placeId, 'honnoji')
    assert.equal(placementAt(prepared, 'nobunaga', dateToIndex(1582, 7)), null)
  })

  it('秀吉の中国大返しは備中から山崎へ滑る', () => {
    const placement = placementAt(prepared, 'hideyoshi', dateToIndex(1582, 5) + 0.5)
    assert.equal(placement?.fromPlaceId, 'takamatsu')
    assert.equal(placement?.placeId, 'yamazaki')
  })

  it('明治天皇は行幸の月に江戸へ移る', () => {
    assert.equal(placementAt(prepared, 'meiji', dateToIndex(1868, 10))?.placeId, 'heian')
    assert.equal(placementAt(prepared, 'meiji', dateToIndex(1868, 11))?.placeId, 'edo')
  })

  it('五稜郭は開城の月に消え、土方はその前月までいる', () => {
    const intervals = prepared.castles.get('goryokaku')
    assert.equal(castleVisible(intervals, dateToIndex(1869, 5)), true)
    assert.equal(castleVisible(intervals, dateToIndex(1869, 6)), false)
    assert.equal(placementAt(prepared, 'hijikata', dateToIndex(1869, 5))?.placeId, 'goryokaku')
    assert.equal(placementAt(prepared, 'hijikata', dateToIndex(1869, 6)), null)
  })
})
