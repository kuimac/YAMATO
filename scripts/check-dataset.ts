import { readFileSync } from 'node:fs'
import { buildDataset } from '../src/dataset.ts'

const read = (name: string) => readFileSync(new URL(`../public/data/${name}`, import.meta.url), 'utf8')

try {
  const data = buildDataset({
    people: read('people.csv'),
    places: read('places.csv'),
    placeNames: read('place_names.csv'),
    castleLords: read('castle_lords.csv'),
    events: read('events.csv'),
    nengo: read('nengo.csv'),
  })
  console.log(
    `ok 人物 ${data.people.length} / 場所 ${data.places.length} / 出来事 ${data.events.length} / 元号 ${data.nengo.length}`,
  )
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
