import { EVENT_TYPE_LABEL } from './labels.ts'
import type { CastleLord, Dataset, EventType, HistEvent, Person, Place, PlaceName } from './types.ts'

export const EVENT_TYPES: EventType[] = ['battle', 'appear', 'move', 'death', 'depart', 'castle_built', 'castle_fallen', 'note']

export interface TrackPoint {
  index: number
  placeId: string
}

export interface CastleInterval {
  start: number
  end: number
}

export interface Prepared {
  people: Person[]
  places: Place[]
  placesById: Map<string, Place>
  tracks: Map<string, TrackPoint[]>
  flights: Map<string, TrackPoint[]>
  deaths: Map<string, number>
  departures: Map<string, number>
  castles: Map<string, CastleInterval[]>
  events: Dataset['events']
}

export interface HeadPlacement {
  placeId: string
  fromPlaceId: string | null
  flying: boolean
}

export interface Placement {
  placeId: string
  fromPlaceId: string | null
  t: number
}

/** 到着の直前、この月数を道中として地図に出し続ける。 */
export const TRAVEL_MONTHS = 1

const POSITION_TYPES = new Set<EventType>(['appear', 'move'])

export function prepare(dataset: Dataset): Prepared {
  const placesById = new Map(dataset.places.map((place) => [place.id, place]))
  const tracks = new Map<string, TrackPoint[]>()
  const flights = new Map<string, TrackPoint[]>()
  const deaths = new Map<string, number>()
  const departures = new Map<string, number>()
  const openCastle = new Map<string, number | null>()
  const castles = new Map<string, CastleInterval[]>()

  const events = [...dataset.events].sort((a, b) => a.index - b.index || a.order - b.order)

  for (const event of events) {
    if (POSITION_TYPES.has(event.type)) {
      for (const personId of event.personIds) {
        const track = tracks.get(personId) ?? []
        track.push({ index: event.index, placeId: event.placeId })
        tracks.set(personId, track)
      }
    }
    if (event.scope === 'flight') {
      for (const personId of event.personIds) {
        const flight = flights.get(personId) ?? []
        flight.push({ index: event.index, placeId: event.placeId })
        flights.set(personId, flight)
      }
    }
    if (event.type === 'death') {
      for (const personId of event.personIds) {
        deaths.set(personId, event.index)
      }
    }
    if (event.type === 'depart') {
      for (const personId of event.personIds) {
        departures.set(personId, event.index)
      }
    }
    if (event.type === 'castle_built' || event.type === 'castle_fallen') {
      const intervals = castles.get(event.placeId) ?? []
      const open = openCastle.get(event.placeId) ?? null
      if (event.type === 'castle_built') {
        if (open === null) openCastle.set(event.placeId, event.index)
      } else if (open !== null) {
        intervals.push({ start: open, end: event.index })
        castles.set(event.placeId, intervals)
        openCastle.set(event.placeId, null)
      }
    }
  }

  for (const [placeId, open] of openCastle) {
    if (open === null) continue
    const intervals = castles.get(placeId) ?? []
    intervals.push({ start: open, end: Number.POSITIVE_INFINITY })
    castles.set(placeId, intervals)
  }

  return {
    people: dataset.people,
    places: dataset.places,
    placesById,
    tracks,
    flights,
    deaths,
    departures,
    castles,
    events,
  }
}

export function placementAt(prepared: Prepared, personId: string, monthFloat: number): Placement | null {
  const track = prepared.tracks.get(personId)
  if (!track || track.length === 0) return null
  const month = Math.floor(monthFloat)
  const death = prepared.deaths.get(personId)
  const left = prepared.departures.get(personId)
  const until = death === undefined ? left : left === undefined ? death : Math.min(death, left)
  if (until !== undefined && month > until) return null

  let currentAt = -1
  for (let i = 0; i < track.length; i++) {
    if (track[i].index <= monthFloat) currentAt = i
    else break
  }
  if (currentAt < 0) return null

  const current = track[currentAt]
  const next = track[currentAt + 1]
  if (!next || next.placeId === current.placeId) {
    return { placeId: current.placeId, fromPlaceId: null, t: 1 }
  }

  const depart = Math.max(current.index, next.index - TRAVEL_MONTHS)
  if (monthFloat <= depart) return { placeId: current.placeId, fromPlaceId: null, t: 1 }
  if (monthFloat >= next.index) return { placeId: next.placeId, fromPlaceId: null, t: 1 }
  return {
    placeId: next.placeId,
    fromPlaceId: current.placeId,
    t: (monthFloat - depart) / (next.index - depart),
  }
}

/** 首は最初の月から直前の場所に留まり、次の場所の月にそこへ飛ぶ。着いた月の翌月からは出さない。 */
export function headPlacement(points: TrackPoint[] | undefined, monthFloat: number): HeadPlacement | null {
  if (!points || points.length === 0) return null
  const month = Math.floor(monthFloat)
  if (month < points[0].index || month > points[points.length - 1].index) return null
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i]
    const to = points[i + 1]
    if (month < to.index) return { placeId: from.placeId, fromPlaceId: null, flying: false }
    if (month === to.index) return { placeId: to.placeId, fromPlaceId: from.placeId, flying: true }
  }
  return { placeId: points[points.length - 1].placeId, fromPlaceId: null, flying: false }
}

/** 二点を結ぶ弧の上の点。t は 0 が出発、1 が到着。 */
export function flightPoint(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  t: number,
): { lat: number; lng: number } {
  const clamped = Math.min(1, Math.max(0, t))
  const lat = from.lat + (to.lat - from.lat) * clamped
  const lng = from.lng + (to.lng - from.lng) * clamped
  const dx = to.lng - from.lng
  const dy = to.lat - from.lat
  const len = Math.hypot(dx, dy) || 1
  const lift = Math.sin(Math.PI * clamped) * len * 0.15
  return { lat: lat + (dx / len) * lift, lng: lng - (dy / len) * lift }
}

export function castleLordNames(
  lords: CastleLord[],
  peopleById: Map<string, { name: string }>,
  placeId: string,
  month: number,
): string {
  const names: string[] = []
  for (const lord of lords) {
    if (lord.placeId !== placeId || lord.index > month) continue
    if (lord.end !== null && month > lord.end) continue
    const person = peopleById.get(lord.personId)
    if (person) names.push(person.name)
  }
  return names.join('・')
}

export function castleVisible(intervals: CastleInterval[] | undefined, month: number): boolean {
  if (!intervals) return false
  return intervals.some((interval) => interval.start <= month && month < interval.end)
}

/** 測量のように、拠点を出て戻るまでの地点を足跡として結ぶ。拠点へ戻る直線は入れない。 */
export function surveyTrail(
  track: TrackPoint[] | undefined,
  placesById: Map<string, { lat: number; lng: number }>,
  monthFloat: number,
  homeId: string,
  tip: { fromId: string; lat: number; lng: number } | null,
): [number, number][][] {
  if (!track) return []
  const segments: [number, number][][] = []
  let segment: [number, number][] = []
  const close = () => {
    if (segment.length >= 2) segments.push(segment)
    segment = []
  }
  const add = (lat: number, lng: number) => {
    const last = segment.at(-1)
    if (last && last[0] === lat && last[1] === lng) return
    segment.push([lat, lng])
  }
  for (const point of track) {
    if (point.index > monthFloat) break
    if (point.placeId === homeId) {
      close()
      continue
    }
    const place = placesById.get(point.placeId)
    if (place) add(place.lat, place.lng)
  }
  if (tip && tip.fromId !== homeId) {
    const from = placesById.get(tip.fromId)
    if (segment.length === 0 && from) add(from.lat, from.lng)
    if (segment.length >= 1) add(tip.lat, tip.lng)
  } else if (tip && segment.length === 0) {
    const home = placesById.get(homeId)
    if (home) add(home.lat, home.lng)
    add(tip.lat, tip.lng)
  }
  close()
  return segments
}

export function placeNameAt(place: Place, names: PlaceName[], month: number): string {
  let current = place.name
  let at = -1
  for (const row of names) {
    if (row.placeId !== place.id || row.index > month || row.index < at) continue
    current = row.name
    at = row.index
  }
  return current
}

export function eventVisible(
  event: Pick<HistEvent, 'type' | 'title' | 'summary'>,
  query: string,
  types: ReadonlySet<EventType>,
  extra = '',
): boolean {
  if (types.size > 0 && types.size < EVENT_TYPES.length && !types.has(event.type)) return false
  const tokens = foldKana(query).trim().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true
  const haystack = foldKana(`${event.title}\n${event.summary}\n${EVENT_TYPE_LABEL[event.type]}\n${extra}`)
  return tokens.every((token) => haystack.includes(token))
}

function foldKana(value: string): string {
  return value.replace(/[\u30a1-\u30f6]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60))
}

export function eventsUntil(prepared: Prepared, month: number): Dataset['events'] {
  const visible = prepared.events.filter((event) => event.index <= month)
  visible.sort((a, b) => b.index - a.index || b.order - a.order)
  return visible
}
