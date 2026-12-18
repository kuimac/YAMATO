import './style.css'
import { lifeYears, loadBios, loadPortraits, portraitArtist, portraitLicense, portraitSourceUrl, portraitUrl } from './catalog.ts'
import { CATEGORY_LABEL, EVENT_TYPE_LABEL } from './labels.ts'
import { loadDataset } from './load.ts'
import { placeNameAt } from './deriveState.ts'
import { describeTime } from './timeline.ts'

async function main(): Promise<void> {
  const boot = document.getElementById('boot')
  try {
    const [data, portraits, bios] = await Promise.all([loadDataset(), loadPortraits(), loadBios()])
    boot?.remove()
    const id = new URLSearchParams(location.search).get('id') ?? ''
    const person = data.people.find((item) => item.id === id)
    const page = document.createElement('div')
    page.className = 'sheet'
    document.body.append(page)

    const bar = document.createElement('header')
    bar.className = 'sheet-header'
    bar.innerHTML = `
      <a class="brand-link" href="./index.html">
        <p class="title">YAMATO</p>
        <p class="subtitle">人物</p>
      </a>
      <nav class="sheet-nav">
        <a href="./index.html">地図</a>
        <a href="./people.html">人物一覧</a>
      </nav>
    `
    page.append(bar)

    if (!person) {
      const missing = document.createElement('p')
      missing.textContent = '人物が見つかりません。'
      page.append(missing)
      return
    }

    document.title = `${person.name} — YAMATO`
    const portrait = portraits.get(person.id)
    const profile = document.createElement('article')
    profile.className = 'profile'
    const figure = document.createElement('figure')
    const image = document.createElement('img')
    image.src = portraitUrl(person.id, person.category, portraits)
    image.alt = person.name
    figure.append(image)
    if (portrait) {
      const credit = document.createElement('figcaption')
      credit.className = 'portrait-credit'
      const artist = portraitArtist(portrait)
      if (artist) credit.append(creditLine('作者', artist))
      const license = portraitLicense(portrait)
      if (license) credit.append(creditLine('ライセンス', license))
      const source = document.createElement('a')
      source.href = portraitSourceUrl(portrait)
      source.target = '_blank'
      source.rel = 'noopener noreferrer'
      source.textContent = 'Wikimedia Commons'
      const line = creditLine('出典', '')
      line.append(source)
      if (portrait.title) {
        line.append(document.createTextNode(`（${portrait.title}）`))
      }
      credit.append(line)
      figure.append(credit)
    } else {
      const credit = document.createElement('figcaption')
      credit.textContent = '公開されている肖像は、この一覧にはまだ入れていません。'
      figure.append(credit)
    }

    const text = document.createElement('div')
    const kicker = document.createElement('p')
    kicker.className = 'kicker'
    const years = lifeYears(person)
    kicker.textContent = years
      ? `${CATEGORY_LABEL[person.category]}　${person.kana}　${years}`
      : `${CATEGORY_LABEL[person.category]}　${person.kana}`
    const heading = document.createElement('h1')
    heading.textContent = person.name
    const bio = document.createElement('p')
    bio.className = 'bio'
    bio.textContent = bios.get(person.id) || person.summary
    text.append(kicker, heading, bio)
    if (person.wiki) {
      const wiki = document.createElement('a')
      wiki.className = 'wiki-link'
      wiki.href = wikipediaUrl(person.wiki)
      wiki.target = '_blank'
      wiki.rel = 'noopener noreferrer'
      wiki.textContent = 'ウィキペディア'
      text.append(wiki)
    }
    profile.append(figure, text)
    page.append(profile)

    const places = new Map(data.places.map((place) => [place.id, place]))
    const events = data.events
      .filter((event) => event.personIds.includes(person.id))
      .sort((a, b) => a.index - b.index || a.order - b.order)

    const heading2 = document.createElement('h2')
    heading2.className = 'group-title'
    heading2.textContent = '年表'
    const timeline = document.createElement('ol')
    timeline.className = 'chrono'
    for (const event of events) {
      const item = document.createElement('li')
      const time = describeTime(event.index, data.nengo)
      const when = document.createElement('p')
      when.className = 'when'
      when.textContent = `${time.date}（${time.gengo}） · ${EVENT_TYPE_LABEL[event.type]}`
      const title = document.createElement('p')
      title.className = 'what'
      title.textContent = event.title
      item.append(when, title)
      if (event.summary) {
        const detail = document.createElement('p')
        detail.className = 'detail'
        detail.textContent = event.summary
        item.append(detail)
      }
      const place = places.get(event.placeId)
      const placeName = place ? placeNameAt(place, data.placeNames, event.index) : ''
      const jump = document.createElement('a')
      jump.className = 'map-jump'
      jump.href = `./index.html#m=${event.index}`
      jump.textContent = placeName ? `${placeName}を地図で見る` : '地図で見る'
      item.append(jump)
      timeline.append(item)
    }
    page.append(heading2, timeline)
  } catch (error) {
    if (boot) boot.textContent = error instanceof Error ? error.message : '読み込めませんでした'
  }
}

function creditLine(label: string, value: string): HTMLParagraphElement {
  const line = document.createElement('p')
  const name = document.createElement('span')
  name.textContent = label
  line.append(name)
  if (value) line.append(document.createTextNode(value))
  return line
}

function wikipediaUrl(title: string): string {
  return `https://ja.wikipedia.org/wiki/${encodeURIComponent(title.trim())}`
}

void main()
