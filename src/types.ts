export type Category = 'bushi' | 'emperor' | 'imperial' | 'notable'

export type PlaceKind = 'castle' | 'capital' | 'strategic' | 'battlefield'

export type EventType =
  | 'appear'
  | 'move'
  | 'death'
  | 'depart'
  | 'battle'
  | 'castle_built'
  | 'castle_fallen'
  | 'note'

export interface Person {
  id: string
  name: string
  kana: string
  category: Category
  birth: string
  death: string
  summary: string
  wiki: string
}

export interface Place {
  id: string
  name: string
  kind: PlaceKind
  lat: number
  lng: number
}

export interface PlaceName {
  placeId: string
  index: number
  name: string
}

export interface CastleLord {
  placeId: string
  personId: string
  index: number
  end: number | null
}

export interface HistEvent {
  id: string
  date: string
  year: number
  month: number
  index: number
  order: number
  type: EventType
  title: string
  summary: string
  personIds: string[]
  placeId: string
  importance: 1 | 2
  scope: '' | 'survey' | 'flight' | 'hosomichi'
}

export interface Nengo {
  name: string
  start: string
  index: number
  epochYear: number
}

export interface Dataset {
  people: Person[]
  places: Place[]
  placeNames: PlaceName[]
  castleLords: CastleLord[]
  events: HistEvent[]
  nengo: Nengo[]
}
