import { EVENT_TYPES } from './deriveState.ts'
import { CATEGORY_LABEL, CATEGORY_ORDER, EVENT_TYPE_LABEL } from './labels.ts'
import type { Category, EventType, HistEvent, Person, Place } from './types.ts'

const TYPE_LABEL = EVENT_TYPE_LABEL

export interface EventList {
  setEvents(events: HistEvent[], month: number): void
  setCurrent(month: number): void
  setSummary(shown: number, total: number, filtered: boolean): void
  setNav(canBack: boolean, canNext: boolean): void
  revealCurrent(): void
  setOpen(open: boolean): void
  setEmpty(show: boolean): void
  setRoster(allowed: ReadonlySet<string> | null): void
}

export function createEventList(
  root: HTMLElement,
  peopleById: Map<string, Person>,
  placesById: Map<string, Place>,
  onPick: (index: number) => void,
  onStep: (direction: -1 | 1) => void,
  onPeople: (ids: ReadonlySet<string>) => void,
  onNarrow: (query: string, types: ReadonlySet<EventType>) => void,
): EventList {
  const details = document.createElement('details')
  details.id = 'event-panel'
  details.open = true
  const summary = document.createElement('summary')
  summary.textContent = '出来事'
  const nav = document.createElement('div')
  nav.className = 'event-nav'
  const back = document.createElement('button')
  back.type = 'button'
  back.textContent = '戻る'
  const next = document.createElement('button')
  next.type = 'button'
  next.textContent = '次へ'
  back.addEventListener('click', () => onStep(-1))
  next.addEventListener('click', () => onStep(1))
  nav.append(back, next)
  const people = createPersonPicker(peopleById, details, onPeople)
  const narrow = createEventNarrow(onNarrow)
  const empty = document.createElement('p')
  empty.className = 'event-empty'
  empty.hidden = true
  empty.textContent = '該当する出来事はありません'
  const list = document.createElement('ol')
  details.append(summary, narrow, people.root, nav, empty, list)
  root.replaceChildren(details)

  const desktop = window.matchMedia('(min-width: 801px)')
  const keepOpen = () => {
    if (!desktop.matches) return
    details.open = true
    for (const fold of document.querySelectorAll<HTMLDetailsElement>('.event-fold')) {
      if (!fold.open) fold.dataset.forced = '1'
      fold.open = true
    }
  }
  const collapseForced = () => {
    if (desktop.matches) return
    for (const fold of document.querySelectorAll<HTMLDetailsElement>('.event-fold')) {
      if (!fold.dataset.forced) continue
      fold.open = false
      delete fold.dataset.forced
    }
  }
  desktop.addEventListener('change', () => {
    keepOpen()
    collapseForced()
  })
  keepOpen()

  return {
    setEvents(events, month) {
      const fragment = document.createDocumentFragment()
      for (const event of events) {
        const item = document.createElement('li')
        item.dataset.index = String(event.index)
        if (event.index === month) item.classList.add('current')
        if (event.importance === 1) item.classList.add('major')
        const row = document.createElement('div')
        row.className = 'event-row'
        row.tabIndex = 0
        row.setAttribute('role', 'button')
        const when = document.createElement('span')
        when.className = 'when'
        when.textContent = `${event.year}年${event.month}月 · ${TYPE_LABEL[event.type]}`
        const title = document.createElement('span')
        title.className = 'what'
        title.append(eventIcons(event, peopleById, placesById), linkNames(event.title, event.personIds, peopleById))
        row.append(when, title)
        if (event.summary) {
          const detail = document.createElement('span')
          detail.className = 'detail'
          detail.append(linkNames(event.summary, event.personIds, peopleById))
          row.append(detail)
        }
        const pick = () => onPick(event.index)
        row.addEventListener('click', (click) => {
          if ((click.target as HTMLElement).closest('a')) return
          pick()
        })
        row.addEventListener('keydown', (key) => {
          if (key.key !== 'Enter' && key.key !== ' ') return
          if ((key.target as HTMLElement).closest('a')) return
          key.preventDefault()
          pick()
        })
        item.append(row)
        fragment.append(item)
      }
      list.replaceChildren(fragment)
    },
    setSummary(shown, total, filtered) {
      summary.textContent = filtered ? `出来事　${shown}件（総数 ${total}）` : `出来事　総数 ${total}`
    },
    setCurrent(month: number) {
      for (const item of list.querySelectorAll('li')) {
        item.classList.toggle('current', item.dataset.index === String(month))
      }
    },
    setNav(canBack: boolean, canNext: boolean) {
      back.disabled = !canBack
      next.disabled = !canNext
    },
    revealCurrent() {
      list.querySelector('li.current')?.scrollIntoView({ block: 'nearest' })
    },
    setOpen(open: boolean) {
      details.open = open
    },
    setEmpty(show: boolean) {
      empty.hidden = !show
    },
    setRoster: people.setRoster,
  }
}

function createEventNarrow(onNarrow: (query: string, types: ReadonlySet<EventType>) => void): HTMLElement {
  const chosen = new Set<EventType>(EVENT_TYPES)
  let query = ''
  const fold = document.createElement('details')
  fold.className = 'event-fold'
  const foldSummary = document.createElement('summary')
  foldSummary.textContent = '出来事を探す'
  const root = document.createElement('div')
  root.className = 'event-narrow'
  const input = document.createElement('input')
  input.type = 'search'
  input.placeholder = '出来事を探す'
  input.setAttribute('aria-label', '出来事を絞り込む')
  input.addEventListener('input', () => {
    query = input.value
    publish()
  })
  const types = document.createElement('div')
  types.className = 'event-types'
  types.setAttribute('role', 'group')
  types.setAttribute('aria-label', '出来事の種類')
  const all = document.createElement('button')
  all.type = 'button'
  all.className = 'filter'
  all.textContent = 'すべて'
  all.addEventListener('click', () => {
    for (const type of EVENT_TYPES) chosen.add(type)
    paint()
    publish()
  })
  const buttons = EVENT_TYPES.map((type) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'filter'
    button.textContent = TYPE_LABEL[type]
    button.addEventListener('click', () => {
      if (chosen.size === EVENT_TYPES.length) {
        chosen.clear()
        chosen.add(type)
      } else if (chosen.has(type)) {
        chosen.delete(type)
        if (chosen.size === 0) for (const item of EVENT_TYPES) chosen.add(item)
      } else {
        chosen.add(type)
      }
      paint()
      publish()
    })
    return button
  })
  types.append(all, ...buttons)
  root.append(input, types)
  fold.append(foldSummary, root)

  function paint(): void {
    const every = chosen.size === EVENT_TYPES.length
    all.setAttribute('aria-pressed', every ? 'true' : 'false')
    buttons.forEach((button, index) => {
      button.setAttribute('aria-pressed', chosen.has(EVENT_TYPES[index]) ? 'true' : 'false')
    })
  }

  function publish(): void {
    onNarrow(query, new Set(chosen))
  }

  paint()
  return fold
}

function eventIcons(
  event: HistEvent,
  peopleById: Map<string, Person>,
  placesById: Map<string, Place>,
): HTMLElement {
  const icons = document.createElement('span')
  icons.className = 'event-icons'
  const seen = new Set<string>()
  for (const id of event.personIds) {
    if (seen.has(id)) continue
    seen.add(id)
    const person = peopleById.get(id)
    if (person) icons.append(pinIcon(person.category))
  }
  const place = placesById.get(event.placeId)
  if (place && place.kind !== 'battlefield') icons.append(pinIcon(place.kind))
  if (icons.childElementCount === 0) icons.hidden = true
  return icons
}

function pinIcon(kind: string): HTMLElement {
  const pin = document.createElement('span')
  pin.className = `pin ${kind}`
  pin.setAttribute('aria-hidden', 'true')
  const dot = document.createElement('span')
  dot.className = 'dot'
  pin.append(dot)
  return pin
}

function createPersonPicker(
  peopleById: Map<string, Person>,
  panel: HTMLElement,
  onPeople: (ids: ReadonlySet<string>) => void,
): { root: HTMLElement; setRoster(allowed: ReadonlySet<string> | null): void } {
  const selected = new Set<string>()
  let roster: ReadonlySet<string> | null = null
  const people = [...peopleById.values()].sort((a, b) => {
    const category = CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category)
    if (category !== 0) return category
    return a.kana.localeCompare(b.kana, 'ja')
  })

  const fold = document.createElement('details')
  fold.className = 'event-fold'
  const foldSummary = document.createElement('summary')
  foldSummary.textContent = '人物を選ぶ'
  const root = document.createElement('div')
  root.className = 'event-people'
  const bar = document.createElement('div')
  bar.className = 'event-people-bar'
  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.className = 'person-toggle'
  toggle.setAttribute('aria-expanded', 'false')
  toggle.textContent = '人物を選ぶ'
  const all = document.createElement('button')
  all.type = 'button'
  all.className = 'person-all'
  all.textContent = '一括選択'
  const clear = document.createElement('button')
  clear.type = 'button'
  clear.className = 'person-clear'
  clear.textContent = '解除'
  clear.hidden = true
  const picks = document.createElement('div')
  picks.className = 'person-picks'
  const picker = document.createElement('div')
  picker.className = 'person-picker'
  picker.hidden = true
  const search = document.createElement('input')
  search.type = 'search'
  search.placeholder = '名前で探す'
  search.setAttribute('aria-label', '人物を探す')
  const options = document.createElement('div')
  options.className = 'person-picker-list'
  const empty = document.createElement('p')
  empty.className = 'person-picker-empty'
  empty.textContent = '該当する人物はいません'
  empty.hidden = true
  picker.append(search, options, empty)

  const boxes = new Map<string, HTMLInputElement>()
  const headings = new Map<Category, HTMLElement>()
  let current: Category | null = null
  for (const person of people) {
    if (person.category !== current) {
      current = person.category
      const heading = document.createElement('p')
      heading.className = 'person-picker-group'
      heading.textContent = CATEGORY_LABEL[person.category]
      headings.set(person.category, heading)
      options.append(heading)
    }
    const label = document.createElement('label')
    label.className = 'person-option'
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.value = person.id
    box.addEventListener('change', () => {
      if (box.checked) selected.add(person.id)
      else selected.delete(person.id)
      publish()
    })
    const name = document.createElement('span')
    name.textContent = person.name
    label.append(box, name)
    boxes.set(person.id, box)
    options.append(label)
  }

  const setOpen = (open: boolean) => {
    picker.hidden = !open
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false')
    panel.classList.toggle('picking', open)
    if (open) search.focus()
  }

  toggle.addEventListener('click', () => setOpen(picker.hasAttribute('hidden')))
  all.addEventListener('click', () => {
    for (const person of people) {
      const label = boxes.get(person.id)?.parentElement
      if (!label || label.hidden) continue
      selected.add(person.id)
      const box = boxes.get(person.id)
      if (box) box.checked = true
    }
    publish()
  })
  clear.addEventListener('click', () => {
    selected.clear()
    for (const box of boxes.values()) box.checked = false
    publish()
  })
  search.addEventListener('input', () => applyQuery(search.value))
  search.addEventListener('keydown', (key) => {
    if (key.key === 'Escape') setOpen(false)
  })

  function visibleIds(): string[] {
    return people.flatMap((person) => {
      const label = boxes.get(person.id)?.parentElement
      return label && !label.hidden ? [person.id] : []
    })
  }

  function refreshAllButton(): void {
    const visible = visibleIds()
    all.disabled = visible.length > 0 && visible.every((id) => selected.has(id))
  }

  function publish(): void {
    refreshAllButton()
    clear.hidden = selected.size === 0
    const peopleLabel = selected.size === 0 ? '人物を選ぶ' : `人物　${selected.size}人`
    toggle.textContent = peopleLabel
    foldSummary.textContent = peopleLabel
    picks.replaceChildren()
    for (const person of people) {
      if (!selected.has(person.id)) continue
      const chip = document.createElement('button')
      chip.type = 'button'
      chip.className = 'person-chip'
      chip.textContent = `${person.name}　×`
      chip.setAttribute('aria-label', `${person.name}を外す`)
      chip.addEventListener('click', () => {
        selected.delete(person.id)
        const box = boxes.get(person.id)
        if (box) box.checked = false
        publish()
      })
      picks.append(chip)
    }
    onPeople(selected)
  }

  function applyQuery(raw: string): void {
    const query = foldKana(raw.trim())
    const visible = new Set<Category>()
    let shown = 0
    for (const person of people) {
      const label = boxes.get(person.id)?.parentElement
      if (!label) continue
      const named = query.length === 0 || foldKana(person.name).includes(query) || foldKana(person.kana).includes(query)
      const hit = named && (roster === null || roster.has(person.id))
      label.hidden = !hit
      if (hit) {
        shown += 1
        visible.add(person.category)
      }
    }
    for (const [category, heading] of headings) heading.hidden = !visible.has(category)
    empty.hidden = shown > 0
    refreshAllButton()
  }

  bar.append(toggle, all, clear)
  root.append(bar, picks, picker)
  fold.append(foldSummary, root)
  return {
    root: fold,
    setRoster(allowed: ReadonlySet<string> | null) {
      roster = allowed
      let dropped = false
      if (roster) {
        for (const id of [...selected]) {
          if (roster.has(id)) continue
          selected.delete(id)
          const box = boxes.get(id)
          if (box) box.checked = false
          dropped = true
        }
      }
      applyQuery(search.value)
      if (dropped) publish()
      else refreshAllButton()
    },
  }
}

function foldKana(value: string): string {
  return value.replace(/[\u30a1-\u30f6]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60))
}

function linkNames(text: string, personIds: string[], peopleById: Map<string, Person>): DocumentFragment {
  const people = personIds
    .map((id) => peopleById.get(id))
    .filter((person): person is Person => person !== undefined)
    .sort((a, b) => b.name.length - a.name.length)
  const fragment = document.createDocumentFragment()
  let rest = text
  while (rest.length > 0) {
    let found: { index: number; person: Person } | null = null
    for (const person of people) {
      if (!person.name) continue
      const index = rest.indexOf(person.name)
      if (index < 0) continue
      if (!found || index < found.index) found = { index, person }
    }
    if (!found) {
      fragment.append(rest)
      break
    }
    if (found.index > 0) fragment.append(rest.slice(0, found.index))
    const link = document.createElement('a')
    link.className = 'person-link'
    link.href = `./person.html?id=${encodeURIComponent(found.person.id)}`
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.textContent = found.person.name
    fragment.append(link)
    rest = rest.slice(found.index + found.person.name.length)
  }
  return fragment
}
