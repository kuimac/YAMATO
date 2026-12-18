import { parseCsv, rowsToRecords } from './csv.ts'
import {
  RANGE_END_MONTH,
  RANGE_END_YEAR,
  RANGE_START_MONTH,
  RANGE_START_YEAR,
  TIMELINE_END,
  TIMELINE_START,
  dateToIndex,
  parseYearMonth,
} from './timeline.ts'
import type { CastleLord, Category, Dataset, EventType, Person, Place, PlaceKind, PlaceName } from './types.ts'

const CATEGORIES = new Set<Category>(['bushi', 'emperor', 'imperial', 'notable'])
const KINDS = new Set<PlaceKind>(['castle', 'capital', 'strategic', 'battlefield'])
const TYPES = new Set<EventType>([
  'appear',
  'move',
  'death',
  'depart',
  'battle',
  'castle_built',
  'castle_fallen',
  'note',
])

export function buildDataset(texts: {
  people: string
  places: string
  placeNames: string
  castleLords: string
  events: string
  nengo: string
}): Dataset {
  const errors: string[] = []
  const bad = (message: string) => errors.push(message)

  const people = rowsToRecords(parseCsv(texts.people)).map((row) => {
    const person: Person = {
      id: row.id ?? '',
      name: row.name ?? '',
      kana: row.kana ?? '',
      category: (row.category ?? '') as Category,
      birth: row.birth ?? '',
      death: row.death ?? '',
      summary: row.summary ?? '',
      wiki: row.wiki ?? '',
    }
    if (!person.id) bad('people.csv に id が空の行があります')
    if (!person.name) bad(`人物 ${person.id} の name が空です`)
    if (!person.wiki) bad(`人物 ${person.id} の wiki が空です`)
    if (/^https?:/i.test(person.wiki) || person.wiki.includes('/')) {
      bad(`人物 ${person.id} の wiki は日本語版ウィキペディアの項目名だけを書きます`)
    }
    if (!CATEGORIES.has(person.category)) bad(`人物 ${person.id} の category が不正です: ${row.category}`)
    if (person.birth) parseLoose(person.birth, `人物 ${person.id} の birth`, bad)
    if (person.death) parseLoose(person.death, `人物 ${person.id} の death`, bad)
    return person
  })

  const places = rowsToRecords(parseCsv(texts.places)).map((row) => {
    const lat = Number(row.lat)
    const lng = Number(row.lng)
    const place: Place = {
      id: row.id ?? '',
      name: row.name ?? '',
      kind: (row.kind ?? '') as PlaceKind,
      lat,
      lng,
    }
    if (!place.id) bad('places.csv に id が空の行があります')
    if (!place.name) bad(`場所 ${place.id} の name が空です`)
    if (!KINDS.has(place.kind)) bad(`場所 ${place.id} の kind が不正です: ${row.kind}`)
    if (!Number.isFinite(lat) || lat < 24 || lat > 46) bad(`場所 ${place.id} の緯度が列島の範囲外です`)
    if (!Number.isFinite(lng) || lng < 122 || lng > 154) bad(`場所 ${place.id} の経度が列島の範囲外です`)
    return place
  })

  const peopleById = unique(people.map((person) => person.id), '人物', bad)
  const placesById = new Map(places.map((place) => [place.id, place]))
  unique(places.map((place) => place.id), '場所', bad)

  const placeNames: PlaceName[] = []
  const seenNameAt = new Map<string, number>()
  for (const row of rowsToRecords(parseCsv(texts.placeNames))) {
    const placeId = row.place_id ?? ''
    const name = row.name ?? ''
    const start = parseLoose(row.start ?? '', `地名 ${placeId || row.start}`, bad)
    if (!placeId || !placesById.has(placeId)) bad(`地名の place_id が見つかりません: ${placeId}`)
    if (!name) bad(`地名 ${placeId} の name が空です`)
    const index = start ? dateToIndex(start.year, start.month) : 0
    const previous = seenNameAt.get(placeId)
    if (previous !== undefined && index <= previous) bad(`地名 ${placeId} の開始が逆転しています: ${row.start}`)
    if (start) seenNameAt.set(placeId, index)
    if (start && (index < TIMELINE_START || index > TIMELINE_END)) {
      bad(`地名 ${placeId} の日付が ${rangeBound(RANGE_START_YEAR, RANGE_START_MONTH)} から ${rangeBound(RANGE_END_YEAR, RANGE_END_MONTH)} の外です`)
    }
    if (placeId && name && start) placeNames.push({ placeId, index, name })
  }

  const castleLords: CastleLord[] = []
  for (const row of rowsToRecords(parseCsv(texts.castleLords))) {
    const placeId = row.place_id ?? ''
    const personId = row.person_id ?? ''
    const start = parseLoose(row.start ?? '', `城主 ${placeId || row.start}`, bad)
    const end = row.end ? parseLoose(row.end, `城主 ${placeId} の end`, bad) : null
    const place = placesById.get(placeId)
    if (!placeId || !place) bad(`城主の place_id が見つかりません: ${placeId}`)
    else if (place.kind !== 'castle') bad(`城主の場所が城ではありません: ${placeId}`)
    if (!personId || !peopleById.has(personId)) bad(`城主の person_id が見つかりません: ${personId}`)
    const index = start ? dateToIndex(start.year, start.month) : 0
    const endIndex = end ? dateToIndex(end.year, end.month) : null
    if (start && end && endIndex !== null && endIndex < index) bad(`城主 ${placeId} の end が start より前です`)
    if (start && (index < TIMELINE_START || index > TIMELINE_END)) {
      bad(`城主 ${placeId} の日付が ${rangeBound(RANGE_START_YEAR, RANGE_START_MONTH)} から ${rangeBound(RANGE_END_YEAR, RANGE_END_MONTH)} の外です`)
    }
    if (end && endIndex !== null && (endIndex < TIMELINE_START || endIndex > TIMELINE_END)) {
      bad(`城主 ${placeId} の end が範囲外です`)
    }
    if (place && personId && start) castleLords.push({ placeId, personId, index, end: endIndex })
  }

  const events = rowsToRecords(parseCsv(texts.events)).map((row, order) => {
    const date = parseLoose(row.date ?? '', `出来事 ${row.id || order + 1} の date`, bad)
    const index = date ? dateToIndex(date.year, date.month) : 0
    const importance = Number(row.importance)
    const personIds = (row.person_ids ?? '').split('|').map((id) => id.trim()).filter(Boolean)
    const event = {
      id: row.id ?? '',
      date: row.date ?? '',
      year: date?.year ?? 0,
      month: date?.month ?? 0,
      index,
      order,
      type: (row.type ?? '') as EventType,
      title: row.title ?? '',
      summary: row.summary ?? '',
      personIds,
      placeId: row.place_id ?? '',
      importance: importance as 1 | 2,
      scope: (row.scope ?? '') as '' | 'survey' | 'flight' | 'hosomichi',
    }
    if (!event.id) bad('events.csv に id が空の行があります')
    if (!event.title) bad(`出来事 ${event.id} の title が空です`)
    if (!TYPES.has(event.type)) bad(`出来事 ${event.id} の type が不正です: ${row.type}`)
    if (importance !== 1 && importance !== 2) bad(`出来事 ${event.id} の importance は 1 か 2 です`)
    if (event.scope !== '' && event.scope !== 'survey' && event.scope !== 'flight' && event.scope !== 'hosomichi') {
      bad(`出来事 ${event.id} の scope が不正です: ${row.scope}`)
    }
    if (event.scope === 'hosomichi' && personIds.length === 0) bad(`出来事 ${event.id} の hosomichi には人物が必要です`)
    if (event.scope === 'flight' && personIds.length === 0) bad(`出来事 ${event.id} の flight には人物が必要です`)
    if (!event.placeId || !placesById.has(event.placeId)) {
      bad(`出来事 ${event.id} の place_id が見つかりません: ${event.placeId}`)
    }
    for (const personId of personIds) {
      if (!peopleById.has(personId)) bad(`出来事 ${event.id} の人物が見つかりません: ${personId}`)
    }
    if (date && (index < TIMELINE_START || index > TIMELINE_END)) {
      bad(`出来事 ${event.id} の日付が ${rangeBound(RANGE_START_YEAR, RANGE_START_MONTH)} から ${rangeBound(RANGE_END_YEAR, RANGE_END_MONTH)} の外です`)
    }
    const place = placesById.get(event.placeId)
    if (place && (event.type === 'castle_built' || event.type === 'castle_fallen') && place.kind !== 'castle') {
      bad(`出来事 ${event.id} は城ではない場所を指しています: ${event.placeId}`)
    }
    if ((event.type === 'appear' || event.type === 'move' || event.type === 'death' || event.type === 'depart') && personIds.length === 0) {
      bad(`出来事 ${event.id} には人物が必要です`)
    }
    return event
  })

  unique(events.map((event) => event.id), '出来事', bad)

  const nengo = rowsToRecords(parseCsv(texts.nengo)).map((row) => {
    const start = parseLoose(row.start ?? '', `元号 ${row.name}`, bad)
    const epoch = row.epoch ? Number(row.epoch) : start?.year ?? 0
    return {
      name: row.name ?? '',
      start: row.start ?? '',
      index: start ? dateToIndex(start.year, start.month) : 0,
      epochYear: epoch,
    }
  })
  nengo.sort((a, b) => a.index - b.index)
  for (let i = 1; i < nengo.length; i++) {
    if (nengo[i].index <= nengo[i - 1].index) bad(`元号の開始が逆転しています: ${nengo[i].name}`)
    if (!nengo[i].name) bad('元号の name が空です')
  }

  const appears = new Map<string, number>()
  const deaths = new Map<string, number>()
  const departures = new Map<string, number>()
  const firstMove = new Map<string, number>()
  for (const event of events) {
    if (event.type === 'appear') {
      for (const personId of event.personIds) {
        if (appears.has(personId)) bad(`${personId} の appear が複数あります`)
        appears.set(personId, event.index)
      }
    }
    if (event.type === 'death') {
      for (const personId of event.personIds) {
        if (deaths.has(personId)) bad(`${personId} の death が複数あります`)
        deaths.set(personId, event.index)
      }
    }
    if (event.type === 'depart') {
      for (const personId of event.personIds) {
        if (departures.has(personId)) bad(`${personId} の depart が複数あります`)
        departures.set(personId, event.index)
      }
    }
    if (event.type === 'move') {
      for (const personId of event.personIds) {
        if (!firstMove.has(personId)) firstMove.set(personId, event.index)
      }
    }
  }

  for (const person of people) {
    if (!appears.has(person.id)) bad(`${person.id} の appear がありません`)
    const appeared = appears.get(person.id)
    const moved = firstMove.get(person.id)
    if (appeared !== undefined && moved !== undefined && moved < appeared) {
      bad(`${person.id} の move が appear より前です`)
    }
    const died = deaths.get(person.id)
    const departed = departures.get(person.id)
    if (appeared !== undefined && departed !== undefined && departed < appeared) {
      bad(`${person.id} の depart が appear より前です`)
    }
    if (died !== undefined && departed !== undefined && departed > died) {
      bad(`${person.id} の depart が death より後です`)
    }
    if (person.death) {
      const parsed = parseLoose(person.death, `人物 ${person.id} の death`, bad)
      if (parsed) {
        const expected = dateToIndex(parsed.year, parsed.month)
        if (died === undefined) bad(`${person.id} の death 出来事がありません`)
        else if (died !== expected) bad(`${person.id} の death が people.csv の death と一致しません`)
      }
    } else if (died !== undefined) {
      bad(`${person.id} の people.csv に death がありません`)
    }
    if (appeared !== undefined && died !== undefined && died < appeared) {
      bad(`${person.id} の death が appear より前です`)
    }
  }

  const standing = new Set<string>()
  const castleEvents = [...events].sort((a, b) => a.index - b.index || a.order - b.order)
  for (const event of castleEvents) {
    if (event.type === 'castle_built') {
      if (standing.has(event.placeId)) bad(`${event.placeId} は既に建っています（${event.id}）`)
      else standing.add(event.placeId)
    }
    if (event.type === 'castle_fallen') {
      if (!standing.has(event.placeId)) bad(`${event.id} の落城の前に築城がありません`)
      else standing.delete(event.placeId)
    }
  }

  if (errors.length > 0) {
    throw new Error(errors.join('\n'))
  }

  return { people, places, placeNames, castleLords, events, nengo }
}

function rangeBound(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`
}

function parseLoose(
  value: string,
  label: string,
  bad: (message: string) => void,
): { year: number; month: number } | null {
  try {
    return parseYearMonth(value)
  } catch {
    bad(`${label} の日付が不正です: ${value}`)
    return null
  }
}

function unique(ids: string[], label: string, bad: (message: string) => void): Set<string> {
  const seen = new Set<string>()
  for (const id of ids) {
    if (!id) continue
    if (seen.has(id)) bad(`${label} id が重複しています: ${id}`)
    seen.add(id)
  }
  return seen
}
