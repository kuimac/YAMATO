import { buildDataset } from './dataset.ts'
import type { Dataset } from './types.ts'

export async function loadDataset(): Promise<Dataset> {
  const base = import.meta.env.BASE_URL
  const names = ['people.csv', 'places.csv', 'place_names.csv', 'castle_lords.csv', 'events.csv', 'nengo.csv'] as const
  const texts = await Promise.all(
    names.map(async (name) => {
      const response = await fetch(`${base}data/${name}`)
      if (!response.ok) throw new Error(`${name} を読み込めませんでした（${response.status}）`)
      return response.text()
    }),
  )
  return buildDataset({
    people: texts[0],
    places: texts[1],
    placeNames: texts[2],
    castleLords: texts[3],
    events: texts[4],
    nengo: texts[5],
  })
}
