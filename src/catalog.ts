import { parseCsv, rowsToRecords } from './csv.ts'
import { CATEGORY_ORDER, type SortKey } from './labels.ts'
import type { Category, HistEvent, Person } from './types.ts'

export interface Portrait {
  id: string
  file: string
  title: string
  license: string
  artist: string
  source: string
}

export function portraitPage(title: string): string {
  const file = title.replace(/^File:/, '').replaceAll(' ', '_')
  return `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`
}

export function portraitCredit(portrait: Portrait): string {
  const artist = portrait.artist.replace(/Unknown author/gi, '').replace(/uploader/gi, '').trim()
  if (artist.length > 0 && artist.length < 40) return `${artist} / パブリックドメイン`
  return 'パブリックドメイン'
}

export async function loadTable(name: string): Promise<Record<string, string>[]> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${name}`)
  if (!response.ok) return []
  return rowsToRecords(parseCsv(await response.text()))
}

export async function loadPortraits(): Promise<Map<string, Portrait>> {
  const rows = await loadTable('portraits.csv')
  return new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        file: row.file,
        title: row.title,
        license: row.license,
        artist: row.artist,
        source: row.source,
      },
    ]),
  )
}

export async function loadBios(): Promise<Map<string, string>> {
  const rows = await loadTable('bios.csv')
  return new Map(rows.map((row) => [row.id, row.bio]))
}

export function portraitUrl(personId: string, category: Category, portraits: Map<string, Portrait>): string {
  const portrait = portraits.get(personId)
  const base = import.meta.env.BASE_URL
  if (portrait) return `${base}${portrait.file}`
  return `${base}portraits/fallback-${category}.svg`
}

function yearOf(value: string): string {
  return value.split('-')[0] ?? ''
}

export function lifeYears(person: Person): string {
  const birth = yearOf(person.birth)
  const death = yearOf(person.death)
  if (birth && death) return `${birth}–${death}`
  if (birth) return `${birth}–`
  if (death) return `–${death}`
  return ''
}

function eraKey(person: Person, events: HistEvent[]): number {
  if (person.birth) return Number(yearOf(person.birth))
  const first = events
    .filter((event) => event.personIds.includes(person.id))
    .sort((a, b) => a.index - b.index)[0]
  return first ? first.year : 9999
}

export function sortPeople(
  people: Person[],
  events: HistEvent[],
  sort: SortKey,
  categoryFirst?: Category,
): Person[] {
  const byEra = (a: Person, b: Person) => eraKey(a, events) - eraKey(b, events) || a.kana.localeCompare(b.kana, 'ja')
  const copy = [...people]
  if (sort === 'kana') return copy.sort((a, b) => a.kana.localeCompare(b.kana, 'ja'))
  if (sort === 'era') return copy.sort(byEra)
  const order = categoryFirst
    ? [categoryFirst, ...CATEGORY_ORDER.filter((category) => category !== categoryFirst)]
    : CATEGORY_ORDER
  return copy.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || byEra(a, b))
}

export function readSort(value: string | null): SortKey {
  if (value === 'era' || value === 'kana' || value === 'category') return value
  return 'category'
}
