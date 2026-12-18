import './style.css'
import { lifeYears, loadPortraits, portraitUrl, readSort, sortPeople } from './catalog.ts'
import { CATEGORY_LABEL, CATEGORY_ORDER, SORTS } from './labels.ts'
import { loadDataset } from './load.ts'
import type { SortKey } from './labels.ts'
import type { Category, Person } from './types.ts'

async function main(): Promise<void> {
  const boot = document.getElementById('boot')
  try {
    const [data, portraits] = await Promise.all([loadDataset(), loadPortraits()])
    boot?.remove()
    const page = document.createElement('div')
    page.className = 'sheet'
    document.body.append(page)

    const counts = new Map<Category, number>()
    for (const person of data.people) {
      counts.set(person.category, (counts.get(person.category) ?? 0) + 1)
    }

    const subtitle = document.createElement('p')
    subtitle.className = 'subtitle'
    const listRoot = document.createElement('div')
    const search = document.createElement('input')
    search.type = 'search'
    search.className = 'people-search'
    search.placeholder = '名前で探す'
    search.setAttribute('aria-label', '人物を探す')
    search.value = new URLSearchParams(location.search).get('q') ?? ''
    search.addEventListener('input', () => {
      const url = new URL(location.href)
      if (search.value) url.searchParams.set('q', search.value)
      else url.searchParams.delete('q')
      history.replaceState(null, '', url)
      paint()
    })

    const paint = () => {
      const params = new URLSearchParams(location.search)
      const sort = readSort(params.get('sort'))
      const first = readCategory(params.get('first'))
      const query = foldKana(search.value.trim())
      const sorted = sortPeople(data.people, data.events, sort, sort === 'category' ? first : undefined)
      const people = query
        ? sorted.filter((person) => foldKana(person.name).includes(query) || foldKana(person.kana).includes(query))
        : sorted
      subtitle.textContent = query
        ? `人物一覧　${people.length}件（総数 ${data.people.length}）`
        : `人物一覧　総数 ${data.people.length}`
      for (const button of page.querySelectorAll<HTMLButtonElement>('.sorts button')) {
        const pressed = button.dataset.sort
          ? button.dataset.sort === sort
          : sort === 'category' && button.dataset.first === first
        button.setAttribute('aria-pressed', pressed ? 'true' : 'false')
      }
      listRoot.replaceChildren(list(people, sort))
    }

    const toolbar = (sort: SortKey, first: Category) => {
      const bar = document.createElement('div')
      bar.className = 'sort-stack'

      const order = document.createElement('div')
      order.className = 'sorts'
      order.setAttribute('role', 'group')
      order.setAttribute('aria-label', '並び替え')
      const caption = document.createElement('span')
      caption.textContent = '並び替え'
      order.append(caption)
      for (const item of SORTS) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = item.id === 'category' ? '属性' : item.label
        button.dataset.sort = item.id
        button.setAttribute('aria-pressed', item.id === sort ? 'true' : 'false')
        button.addEventListener('click', () => {
          const url = new URL(location.href)
          url.searchParams.set('sort', item.id)
          history.replaceState(null, '', url)
          paint()
        })
        order.append(button)
      }

      const attrs = document.createElement('div')
      attrs.className = 'sorts'
      attrs.setAttribute('role', 'group')
      attrs.setAttribute('aria-label', '属性の順')
      const attrCaption = document.createElement('span')
      attrCaption.textContent = '属性'
      attrs.append(attrCaption)
      for (const category of CATEGORY_ORDER) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = `${CATEGORY_LABEL[category]} ${counts.get(category) ?? 0}`
        button.dataset.first = category
        button.setAttribute('aria-pressed', sort === 'category' && first === category ? 'true' : 'false')
        button.addEventListener('click', () => {
          const url = new URL(location.href)
          url.searchParams.set('sort', 'category')
          url.searchParams.set('first', category)
          history.replaceState(null, '', url)
          paint()
        })
        attrs.append(button)
      }

      bar.append(order, attrs)
      return bar
    }

    const list = (people: Person[], sort: SortKey) => {
      const wrap = document.createElement('div')
      const addGrid = () => {
        const grid = document.createElement('div')
        grid.className = 'card-grid'
        wrap.append(grid)
        return grid
      }
      if (people.length === 0) {
        const empty = document.createElement('p')
        empty.className = 'people-empty'
        empty.textContent = '該当する人物はいません'
        wrap.append(empty)
      } else if (sort === 'category') {
        let current = ''
        let grid: HTMLElement | null = null
        for (const person of people) {
          const group = CATEGORY_LABEL[person.category]
          if (group !== current) {
            current = group
            const heading = document.createElement('h2')
            heading.className = 'group-title'
            const count = people.filter((person) => CATEGORY_LABEL[person.category] === group).length
            heading.textContent = `${group}　${count}`
            wrap.append(heading)
            grid = addGrid()
          }
          grid?.append(card(person))
        }
      } else {
        const grid = addGrid()
        for (const person of people) grid.append(card(person))
      }
      const note = document.createElement('p')
      note.className = 'credit-note'
      note.textContent = '肖像の出典は Wikimedia Commons です。作者・ライセンス・ファイルへのリンクは、各人物のページに記しています。'
      wrap.append(note)
      return wrap
    }

    const card = (person: Person) => {
      const link = document.createElement('a')
      link.className = 'person-card'
      link.href = `./person.html?id=${encodeURIComponent(person.id)}`
      const image = document.createElement('img')
      image.src = portraitUrl(person.id, person.category, portraits)
      image.alt = ''
      const body = document.createElement('span')
      body.className = 'person-card-body'
      const name = document.createElement('span')
      name.className = 'person-card-name'
      name.textContent = person.name
      const attr = document.createElement('span')
      attr.className = `person-card-attr ${person.category}`
      attr.textContent = `属性　${CATEGORY_LABEL[person.category]}`
      const meta = document.createElement('span')
      meta.className = 'person-card-meta'
      meta.textContent = lifeYears(person)
      body.append(name, attr, meta)
      if (portraits.has(person.id)) {
        const source = document.createElement('span')
        source.className = 'person-card-source'
        source.textContent = '出典　Wikimedia Commons'
        body.append(source)
      }
      link.append(image, body)
      return link
    }

    const bar = document.createElement('header')
    bar.className = 'sheet-header'
    const brand = document.createElement('a')
    brand.className = 'brand-link'
    brand.href = './index.html'
    const title = document.createElement('p')
    title.className = 'title'
    title.textContent = 'YAMATO'
    brand.append(title, subtitle)
    const nav = document.createElement('nav')
    nav.className = 'sheet-nav'
    nav.innerHTML = `<a href="./index.html">地図</a><a href="./people.html" aria-current="page">人物一覧</a>`
    bar.append(brand, nav)
    const initial = new URLSearchParams(location.search)
    page.append(bar, search, toolbar(readSort(initial.get('sort')), readCategory(initial.get('first'))), listRoot)
    paint()
  } catch (error) {
    if (boot) boot.textContent = error instanceof Error ? error.message : '読み込めませんでした'
  }
}

function foldKana(value: string): string {
  return value.replace(/[\u30a1-\u30f6]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60))
}

function readCategory(value: string | null): Category {
  if (value === 'bushi' || value === 'emperor' || value === 'imperial' || value === 'notable') return value
  return 'bushi'
}

void main()
