import 'leaflet/dist/leaflet.css'
import './style.css'
import { castleLordNames, castleVisible, eventsUntil, EVENT_TYPES, eventVisible, flightPoint, headPlacement, placementAt, placeNameAt, prepare, surveyTrail } from './deriveState.ts'
import { createEventList } from './eventList.ts'
import { loadDataset } from './load.ts'
import { createMap } from './mapView.ts'
import type { MapPerson, MapPulse, MapSpot, MapTrail } from './mapView.ts'
import { createTimelineBar } from './timelineBar.ts'
import { ERAS, SPEEDS, TIMELINE_END, dateToIndex, describeTime, eraOverlaps } from './timeline.ts'
import type { Speed } from './timeline.ts'
import type { Category, Dataset, EventType } from './types.ts'

const COURT = new Set<Category>(['emperor', 'imperial'])
const INO_CIRCLE = new Set(['tadataka', 'mamiya', 'kageyasu', 'sadabei', 'hideso', 'yaoji', 'gunzo'])
const BUNGO_CIRCLE = new Set([
  'hitomaro',
  'akahito',
  'okura',
  'tabito',
  'yakamochi',
  'narihira',
  'tsurayuki',
  'michizane',
  'seishonagon',
  'murasaki',
  'saigyo',
  'shunzei',
  'teika',
  'chomei',
  'kenko',
  'zeami',
  'teitoku',
  'basho',
  'saikaku',
  'chikamatsu',
  'buson',
  'nanpo',
  'nanboku',
  'akinari',
  'kyoden',
  'ikku',
  'samba',
  'bakin',
  'issa',
  'ryokan',
])
const MEIJI_CIRCLE = new Set([
  'saigo',
  'nariakira',
  'hisamitsu',
  'okubo',
  'kido',
  'ryoma',
  'shintaro',
  'tomomi',
  'sanetomi',
  'komei',
  'meiji',
  'yoshinobu',
  'katsu',
  'enomoto',
  'hijikata',
  'katamori',
  'takachika',
  'shinsaku',
  'yodoko',
  'taisuke',
  'aritomo',
  'hirobumi',
  'shigenobu',
  'masujiro',
])
const MEIJI_START = dateToIndex(1851, 2)
const MEIJI_FOCUS = dateToIndex(1864, 7)
const HOSOMICHI_CIRCLE = new Set(['basho'])
type ViewMode = 'history' | 'ino' | 'meiji' | 'bungo' | 'hosomichi'

async function main(): Promise<void> {
  const boot = document.getElementById('boot')
  try {
    const data = await loadDataset()
    boot?.remove()
    await mount(data)
  } catch (error) {
    const message = error instanceof Error ? error.message : '読み込めませんでした'
    if (boot) boot.textContent = message
  }
}

async function mount(data: Dataset): Promise<void> {
  let viewMode: ViewMode = 'history'
  let rangeStart = 0
  let rangeEnd = TIMELINE_END
  const surveyMonths = data.events
    .filter((event) => event.scope === 'survey' && event.type !== 'death')
    .map((event) => event.index)
  const surveyStart = Math.min(...surveyMonths)
  const surveyEnd = Math.max(...surveyMonths)
  const eventsForMode = () =>
    data.events.filter((event) => {
      if (event.scope === 'survey') return viewMode === 'ino'
      if (event.scope === 'hosomichi') return viewMode === 'hosomichi'
      return true
    })
  const bungoIndexes = data.events.filter((event) => event.personIds.some((id) => BUNGO_CIRCLE.has(id))).map((event) => event.index)
  const bungoStart = Math.min(...bungoIndexes)
  const bungoEnd = Math.max(...bungoIndexes)
  const hosomichiIndexes = data.events.filter((event) => event.scope === 'hosomichi').map((event) => event.index)
  const hosomichiStart = Math.min(...hosomichiIndexes)
  const hosomichiEnd = Math.max(...hosomichiIndexes)
  let prepared = prepare({ ...data, events: eventsForMode() })
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const app = document.createElement('div')
  app.id = 'app'
  app.innerHTML = `
    <header>
      <div class="brand">
        <p class="title">YAMATO</p>
        <p class="subtitle">飛鳥から箱館まで</p>
      </div>
      <a class="site-link" href="./people.html">人物一覧</a>
      <div class="now">
        <p id="date-label"></p>
        <p id="gengo-label"></p>
      </div>
      <div class="folds">
        <details class="fold">
          <summary>人物</summary>
          <div id="filters" class="filters"></div>
        </details>
        <details class="fold">
          <summary>表示</summary>
          <div id="mode-switch" class="mode-switch" role="radiogroup" aria-label="表示モード"></div>
        </details>
        <details class="fold">
          <summary>時代</summary>
          <div id="era-filters" class="era-filters" role="group" aria-label="時代で絞り込む"></div>
        </details>
      </div>
    </header>
    <div id="stage">
      <div id="map"></div>
      <button type="button" id="menu-toggle" aria-expanded="false" aria-controls="float-menu">メニュー</button>
      <div id="float-menu" hidden></div>
      <aside id="events"></aside>
    </div>
    <footer id="timeline"></footer>
  `
  document.body.append(app)

  const desktopFolds = window.matchMedia('(min-width: 801px)')
  const menuButton = app.querySelector('#menu-toggle') as HTMLButtonElement
  const floatMenu = app.querySelector('#float-menu') as HTMLElement
  const closeMenu = () => {
    floatMenu.hidden = true
    menuButton.setAttribute('aria-expanded', 'false')
    menuButton.textContent = 'メニュー'
  }
  const placeMenu = () => {
    const folds = app.querySelector('.folds') as HTMLElement
    const header = app.querySelector('header') as HTMLElement
    const panel = app.querySelector('#event-panel') as HTMLElement | null
    const nav = panel?.querySelector('.event-nav')
    if (desktopFolds.matches) {
      header.append(folds)
      if (panel && nav) {
        for (const fold of app.querySelectorAll('.event-fold')) panel.insertBefore(fold, nav)
      }
      closeMenu()
      return
    }
    floatMenu.append(folds)
    for (const fold of app.querySelectorAll('.event-fold')) floatMenu.append(fold)
  }
  menuButton.addEventListener('click', () => {
    const open = floatMenu.hidden
    floatMenu.hidden = !open
    menuButton.setAttribute('aria-expanded', open ? 'true' : 'false')
    menuButton.textContent = open ? '閉じる' : 'メニュー'
    if (!open) return
    for (const fold of floatMenu.querySelectorAll<HTMLDetailsElement>('details')) fold.open = true
  })
  const syncFolds = () => {
    for (const fold of app.querySelectorAll<HTMLDetailsElement>('.fold')) {
      if (desktopFolds.matches) {
        if (!fold.open) fold.dataset.forced = '1'
        fold.open = true
      } else if (fold.dataset.forced) {
        fold.open = false
        delete fold.dataset.forced
      }
    }
    placeMenu()
  }
  desktopFolds.addEventListener('change', syncFolds)
  syncFolds()

  const dateLabel = app.querySelector('#date-label') as HTMLElement
  const gengoLabel = app.querySelector('#gengo-label') as HTMLElement
  const filters = app.querySelector('#filters') as HTMLElement
  const mapView = await createMap(app.querySelector('#map') as HTMLElement)
  const peopleById = new Map(data.people.map((person) => [person.id, person]))
  const placesById = new Map(data.places.map((place) => [place.id, place]))
  let selectedPeople: ReadonlySet<string> = new Set()
  let eventQuery = ''
  let eventTypes: ReadonlySet<EventType> = new Set(EVENT_TYPES)
  const eventList = createEventList(
    app.querySelector('#events') as HTMLElement,
    peopleById,
    placesById,
    (index) => {
      monthFloat = index
      render(false)
      eventList.revealCurrent()
    },
    (direction) => stepEvent(direction),
    (ids) => {
      selectedPeople = ids
      render(false)
    },
    (query, types) => {
      eventQuery = query
      eventTypes = types
      if (query.trim()) {
        const latest = latestMatchingMonth()
        if (latest !== undefined) {
          playing = false
          stopLoop()
          bar.setPlaying(false)
          monthFloat = latest
        }
      }
      render(false)
      if (query.trim()) eventList.revealCurrent()
    },
  )
  placeMenu()

  let showBushi = true
  let showCourt = true
  let showNotable = true
  let showCastles = true
  let showPlaces = true
  const hashMonth = /^#m=(\d+)$/.exec(location.hash)
  let monthFloat = hashMonth ? Number(hashMonth[1]) : 0
  let playing = false
  let resumeAfterScrub = false
  let speed: Speed = SPEEDS[4]
  let painted = -1
  let shownEventKey = ''
  let frame = 0
  let lastTick = 0
  const glide = new Map<string, { lat: number; lng: number }>()
  const flightClock = new Map<string, number>()
  let flightFrame = 0
  let flightLast = 0
  let flightHold = 0

  const bar = createTimelineBar(app.querySelector('#timeline') as HTMLElement, {
    end: TIMELINE_END,
    speeds: SPEEDS,
    initialSpeedId: speed.id,
    onToggle() {
      if (!playing && monthFloat >= rangeEnd) monthFloat = rangeStart
      playing = !playing
      bar.setPlaying(playing)
      if (playing) startLoop()
      else stopLoop()
    },
    onSpeed(next) {
      speed = next
    },
    onScrubStart() {
      resumeAfterScrub = playing
      playing = false
      stopLoop()
      bar.setPlaying(false)
    },
    onScrub(month) {
      monthFloat = Math.max(rangeStart, Math.min(rangeEnd, month))
      render(false)
    },
    onScrubEnd() {
      if (!resumeAfterScrub) return
      resumeAfterScrub = false
      if (monthFloat >= rangeEnd) return
      playing = true
      bar.setPlaying(true)
      startLoop()
    },
  })

  addFilter(filters, '武将', 'swatch bushi', showBushi, (on) => {
    showBushi = on
    render(false)
  })
  addFilter(filters, '天皇・皇族', 'swatch emperor', showCourt, (on) => {
    showCourt = on
    render(false)
  })
  addFilter(filters, '重要人物', 'swatch notable', showNotable, (on) => {
    showNotable = on
    render(false)
  })
  addFilter(filters, '城', 'swatch castle', showCastles, (on) => {
    showCastles = on
    render(false)
  })
  addFilter(filters, '要所', 'swatch place', showPlaces, (on) => {
    showPlaces = on
    render(false)
  })
  const modeSwitch = app.querySelector('#mode-switch') as HTMLElement
  const modeCaption = document.createElement('span')
  modeCaption.textContent = '表示'
  const defaultMode = document.createElement('button')
  defaultMode.type = 'button'
  defaultMode.className = 'filter'
  defaultMode.textContent = '通史'
  defaultMode.setAttribute('role', 'radio')
  defaultMode.setAttribute('aria-checked', 'true')
  defaultMode.addEventListener('click', () => setViewMode('history'))
  const inoButton = document.createElement('button')
  inoButton.type = 'button'
  inoButton.className = 'filter'
  inoButton.textContent = '伊能忠敬'
  inoButton.setAttribute('role', 'radio')
  inoButton.setAttribute('aria-checked', 'false')
  inoButton.title = '測量に関わる人物と出来事だけを見る'
  inoButton.addEventListener('click', () => setViewMode('ino'))
  const meijiButton = document.createElement('button')
  meijiButton.type = 'button'
  meijiButton.className = 'filter'
  meijiButton.textContent = '明治政府樹立'
  meijiButton.setAttribute('role', 'radio')
  meijiButton.setAttribute('aria-checked', 'false')
  meijiButton.title = '明治政府の樹立に関わる人物と出来事だけを見る'
  meijiButton.addEventListener('click', () => setViewMode('meiji'))
  const bungoButton = document.createElement('button')
  bungoButton.type = 'button'
  bungoButton.className = 'filter'
  bungoButton.textContent = '文豪'
  bungoButton.setAttribute('role', 'radio')
  bungoButton.setAttribute('aria-checked', 'false')
  bungoButton.title = '文豪30人と、その人の出来事だけを見る'
  bungoButton.addEventListener('click', () => setViewMode('bungo'))
  const hosomichiButton = document.createElement('button')
  hosomichiButton.type = 'button'
  hosomichiButton.className = 'filter'
  hosomichiButton.textContent = '奥の細道'
  hosomichiButton.setAttribute('role', 'radio')
  hosomichiButton.setAttribute('aria-checked', 'false')
  hosomichiButton.title = '松尾芭蕉の奥の細道だけを見る'
  hosomichiButton.addEventListener('click', () => setViewMode('hosomichi'))
  modeSwitch.append(modeCaption, defaultMode, inoButton, meijiButton, bungoButton, hosomichiButton)
  const inoLegend =
    '<span><i class="swatch-line ino"></i>伊能忠敬</span><span><i class="swatch-line mamiya"></i>間宮林蔵</span><span><i class="swatch-line sadabei"></i>坂部貞兵衛</span><span><i class="swatch-line hideso"></i>伊能秀蔵</span><span><i class="swatch-line yaoji"></i>坂部八百次</span><span><i class="swatch-line gunzo"></i>平山郡蔵</span>'
  const hosomichiLegend = '<span><i class="swatch-line hosomichi"></i>奥の細道</span>'
  const trailLegend = document.createElement('div')
  trailLegend.className = 'trail-legend'
  trailLegend.hidden = true
  trailLegend.innerHTML = inoLegend
  ;(app.querySelector('#map') as HTMLElement).append(trailLegend)

  let eraFilter: number | null = null
  const eraFilters = app.querySelector('#era-filters') as HTMLElement
  const eraCaption = document.createElement('span')
  eraCaption.textContent = '時代'
  const allEras = document.createElement('button')
  allEras.type = 'button'
  allEras.className = 'filter'
  allEras.textContent = 'すべて'
  allEras.setAttribute('aria-pressed', 'true')
  allEras.addEventListener('click', () => {
    eraFilter = null
    paintEraFilters()
    applyVisibleRange()
    render(false)
  })
  const eraButtons = ERAS.map((era, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'filter'
    button.textContent = era.name
    button.setAttribute('aria-pressed', 'false')
    button.addEventListener('click', () => {
      const next = eraFilter === index ? null : index
      if (next !== null && viewMode !== 'history') setViewMode('history')
      eraFilter = next
      paintEraFilters()
      if (eraFilter !== null) {
        playing = false
        stopLoop()
        bar.setPlaying(false)
        monthFloat = firstMonthInEra(eraFilter)
      }
      applyVisibleRange()
      render(false)
    })
    return button
  })
  eraFilters.append(eraCaption, allEras, ...eraButtons)

  function paintEraFilters(): void {
    const history = viewMode === 'history'
    allEras.setAttribute('aria-pressed', history && eraFilter === null ? 'true' : 'false')
    eraButtons.forEach((button, index) => {
      button.setAttribute('aria-pressed', history && eraFilter === index ? 'true' : 'false')
    })
  }

  function paintMode(): void {
    defaultMode.setAttribute('aria-checked', viewMode === 'history' ? 'true' : 'false')
    inoButton.setAttribute('aria-checked', viewMode === 'ino' ? 'true' : 'false')
    meijiButton.setAttribute('aria-checked', viewMode === 'meiji' ? 'true' : 'false')
    bungoButton.setAttribute('aria-checked', viewMode === 'bungo' ? 'true' : 'false')
    hosomichiButton.setAttribute('aria-checked', viewMode === 'hosomichi' ? 'true' : 'false')
    trailLegend.hidden = viewMode !== 'ino' && viewMode !== 'hosomichi'
    trailLegend.innerHTML = viewMode === 'hosomichi' ? hosomichiLegend : inoLegend
  }

  function setViewMode(next: ViewMode): void {
    if (viewMode === next) return
    viewMode = next
    paintMode()
    const roster =
      next === 'meiji' ? MEIJI_CIRCLE : next === 'ino' ? INO_CIRCLE : next === 'bungo' ? BUNGO_CIRCLE : next === 'hosomichi' ? HOSOMICHI_CIRCLE : null
    eventList.setRoster(roster)
    prepared = prepare({ ...data, events: eventsForMode() })
    shownEventKey = ''
    glide.clear()
    flightClock.clear()
    flightHold = 0
    if (flightFrame) cancelAnimationFrame(flightFrame)
    flightFrame = 0
    playing = false
    stopLoop()
    bar.setPlaying(false)
    if (next !== 'history') eraFilter = null
    paintEraFilters()
    if (next === 'meiji' && (monthFloat < MEIJI_START || monthFloat > TIMELINE_END)) monthFloat = MEIJI_FOCUS
    if (next === 'bungo' && (monthFloat < bungoStart || monthFloat > bungoEnd)) monthFloat = dateToIndex(1001, 1)
    if (next === 'hosomichi' && (monthFloat < hosomichiStart || monthFloat > hosomichiEnd)) monthFloat = hosomichiStart
    applyVisibleRange()
    render(false)
  }

  function applyVisibleRange(): void {
    if (viewMode === 'ino') {
      rangeStart = surveyStart
      rangeEnd = surveyEnd
    } else if (viewMode === 'meiji') {
      rangeStart = MEIJI_START
      rangeEnd = TIMELINE_END
    } else if (viewMode === 'bungo') {
      rangeStart = bungoStart
      rangeEnd = bungoEnd
    } else if (viewMode === 'hosomichi') {
      rangeStart = hosomichiStart
      rangeEnd = hosomichiEnd
    } else if (eraFilter !== null) {
      rangeStart = ERAS[eraFilter].index
      const next = ERAS[eraFilter + 1]?.index
      rangeEnd = next === undefined ? TIMELINE_END : next - 1
    } else {
      rangeStart = 0
      rangeEnd = TIMELINE_END
    }
    if (monthFloat < rangeStart) monthFloat = rangeStart
    if (monthFloat > rangeEnd) monthFloat = rangeEnd
    bar.setRange(rangeStart, rangeEnd)
  }

  function accepts(category: Category): boolean {
    if (category === 'bushi') return showBushi
    if (COURT.has(category)) return showCourt
    return showNotable
  }

  function previousEventMonth(months: number[], month: number): number | undefined {
    for (let i = months.length - 1; i >= 0; i--) {
      if (months[i] < month) return months[i]
    }
    return undefined
  }

  function matchingEventMonths(): number[] {
    const months: number[] = []
    for (const event of prepared.events) {
      if (!eventMatches(event)) continue
      if (months.at(-1) !== event.index) months.push(event.index)
    }
    return months
  }

  function visibleEventMonths(): number[] {
    return matchingEventMonths().filter((eventMonth) => eventMonth >= rangeStart && eventMonth <= rangeEnd)
  }

  function stepEvent(direction: -1 | 1): void {
    const month = clampMonth(monthFloat, rangeStart, rangeEnd)
    const months = visibleEventMonths()
    const target = direction < 0 ? previousEventMonth(months, month) : months.find((eventMonth) => eventMonth > month)
    if (target === undefined) return
    monthFloat = target
    render(false)
    eventList.revealCurrent()
  }

  function activeSpan(id: string): { start: number; end: number } | null {
    const track = prepared.tracks.get(id)
    if (!track || track.length === 0) return null
    const death = prepared.deaths.get(id)
    const depart = prepared.departures.get(id)
    let end = TIMELINE_END
    if (death !== undefined) end = Math.min(end, death)
    if (depart !== undefined) end = Math.min(end, depart)
    return { start: track[0].index, end }
  }

  function inSelectedEra(id: string): boolean {
    if (eraFilter === null) return true
    const span = activeSpan(id)
    return span !== null && eraOverlaps(span.start, span.end, eraFilter, TIMELINE_END)
  }

  function firstMonthInEra(eraIndex: number): number {
    const open = ERAS[eraIndex].index
    const close = ERAS[eraIndex + 1]?.index ?? TIMELINE_END + 1
    let best = open
    let found = false
    for (const person of prepared.people) {
      if (!accepts(person.category)) continue
      if (selectedPeople.size > 0 && !selectedPeople.has(person.id)) continue
      const span = activeSpan(person.id)
      if (!span || !eraOverlaps(span.start, span.end, eraIndex, TIMELINE_END)) continue
      const from = Math.max(span.start, open)
      if (from >= close) continue
      if (!found || from < best) {
        best = from
        found = true
      }
    }
    return best
  }

  function personShown(id: string): boolean {
    const person = peopleById.get(id)
    if (!person || !accepts(person.category)) return false
    if (viewMode === 'meiji' && !MEIJI_CIRCLE.has(id)) return false
    if (viewMode === 'ino' && !INO_CIRCLE.has(id)) return false
    if (viewMode === 'bungo' && !BUNGO_CIRCLE.has(id)) return false
    if (viewMode === 'hosomichi' && !HOSOMICHI_CIRCLE.has(id)) return false
    if (!inSelectedEra(id)) return false
    return selectedPeople.size === 0 || selectedPeople.has(id)
  }

  function latestMatchingMonth(): number | undefined {
    let latest = -1
    for (const event of prepared.events) {
      if (event.index < rangeStart || event.index > rangeEnd) continue
      if (!eventMatches(event)) continue
      if (event.index > latest) latest = event.index
    }
    return latest < 0 ? undefined : latest
  }

  function eventMatches(event: Dataset['events'][number]): boolean {
    const names = event.personIds.map((id) => {
      const person = peopleById.get(id)
      return person ? `${person.name}${person.kana}` : ''
    }).join('')
    const place = placesById.get(event.placeId)
    const placeName = place ? placeNameAt(place, data.placeNames, event.index) : ''
    if (!eventVisible(event, eventQuery, eventTypes, `${names}${placeName}`)) return false
    if (viewMode === 'ino' && !event.personIds.some((id) => INO_CIRCLE.has(id))) return false
    if (viewMode === 'meiji' && !event.personIds.some((id) => MEIJI_CIRCLE.has(id))) return false
    if (viewMode === 'bungo' && !event.personIds.some((id) => BUNGO_CIRCLE.has(id))) return false
    if (viewMode === 'hosomichi' && !event.personIds.some((id) => HOSOMICHI_CIRCLE.has(id))) return false
    if (event.personIds.length === 0) return selectedPeople.size === 0
    return event.personIds.some((id) => personShown(id))
  }

  function render(animate: boolean): void {
    const month = clampMonth(monthFloat, rangeStart, rangeEnd)
    const monthChanged = month !== painted
    if (monthChanged) {
      painted = month
      const time = describeTime(month, data.nengo)
      dateLabel.textContent = time.date
      gengoLabel.textContent = [time.gengo, time.era].filter(Boolean).join(' · ')
      bar.setMonth(month)
    }
    const eventsSoFar = eventsUntil(prepared, month)
    const visibleEvents = eventsSoFar.filter(eventMatches)
    const narrowed = eventQuery.trim() !== '' || eventTypes.size < EVENT_TYPES.length
    const filtered = eraFilter !== null || selectedPeople.size > 0 || !showBushi || !showCourt || !showNotable || narrowed || viewMode !== 'history'
    eventList.setSummary(visibleEvents.length, eventsSoFar.length, filtered)
    eventList.setEmpty(narrowed && visibleEvents.length === 0)
    const eventKey = visibleEvents.map((event) => event.id).join('|')
    if (eventKey !== shownEventKey) {
      shownEventKey = eventKey
      eventList.setEvents(visibleEvents, month)
    } else if (monthChanged) {
      eventList.setCurrent(month)
    }
    const eventMonths = visibleEventMonths()
    eventList.setNav(
      eventMonths.some((eventMonth) => eventMonth < month),
      eventMonths.some((eventMonth) => eventMonth > month),
    )
    advanceFlights(0)
    const markers = peopleAt(animate, animate ? clockDelta : 0)
    mapView.sync({
      people: [...markers, ...headsAt()],
      spots: spotsAt(month),
      pulses: pulsesAt(month),
      trails: [...surveyTrails(markers), ...hosomichiTrails(markers), ...headTrails()],
    })
    ensureFlightLoop()
  }

  let clockDelta = 0

  function peopleAt(animate: boolean, delta: number): MapPerson[] {
    const markers: MapPerson[] = []
    const live = new Set<string>()
    for (const person of prepared.people) {
      if (!personShown(person.id)) continue
      const placement = placementAt(prepared, person.id, monthFloat)
      if (!placement) continue
      const place = prepared.placesById.get(placement.placeId)
      if (!place) continue
      let lat = place.lat
      let lng = place.lng
      if (placement.fromPlaceId) {
        const from = prepared.placesById.get(placement.fromPlaceId)
        if (from) {
          const t = smoothstep(placement.t)
          lat = from.lat + (place.lat - from.lat) * t
          lng = from.lng + (place.lng - from.lng) * t
        }
      }
      if (animate && !reduceMotion) {
        const previous = glide.get(person.id)
        if (previous) {
          const blend = 1 - Math.exp(-delta / 0.45)
          lat = previous.lat + (lat - previous.lat) * blend
          lng = previous.lng + (lng - previous.lng) * blend
        }
      }
      glide.set(person.id, { lat, lng })
      live.add(person.id)
      markers.push({
        id: person.id,
        name: person.name,
        category: person.category,
        summary: person.summary,
        lat,
        lng,
      })
    }
    for (const id of glide.keys()) {
      if (!live.has(id)) glide.delete(id)
    }
    return markers
  }

  function surveyTrails(markers: MapPerson[]): MapTrail[] {
    if (viewMode !== 'ino') return []
    const surveyors = [
      { id: 'tadataka', home: 'edo', color: '#9c3b2e', dash: '' },
      { id: 'mamiya', home: 'edo', color: '#1d4f91', dash: '8 6' },
      { id: 'sadabei', home: 'edo', color: '#2f7d4a', dash: '' },
      { id: 'hideso', home: 'edo', color: '#c47a2c', dash: '4 4' },
      { id: 'yaoji', home: 'edo', color: '#7a3e9d', dash: '2 5' },
      { id: 'gunzo', home: 'edo', color: '#0e7c86', dash: '6 4' },
    ]
    const trails: MapTrail[] = []
    for (const surveyor of surveyors) {
      if (!personShown(surveyor.id)) continue
      const placement = placementAt(prepared, surveyor.id, monthFloat)
      const marker = markers.find((person) => person.id === surveyor.id)
      const towardCoast = placement?.fromPlaceId && placement.placeId !== surveyor.home
      const leavingHome = placement?.fromPlaceId === surveyor.home
      const tip =
        marker && placement?.fromPlaceId && (towardCoast || leavingHome)
          ? { fromId: placement.fromPlaceId, lat: marker.lat, lng: marker.lng }
          : null
      surveyTrail(prepared.tracks.get(surveyor.id), prepared.placesById, monthFloat, surveyor.home, tip).forEach(
        (points, index) => {
          trails.push({ id: `${surveyor.id}-${index}`, points, color: surveyor.color, dash: surveyor.dash })
        },
      )
    }
    return trails
  }

  function hosomichiTrails(markers: MapPerson[]): MapTrail[] {
    if (viewMode !== 'hosomichi' || !personShown('basho')) return []
    const placement = placementAt(prepared, 'basho', monthFloat)
    const marker = markers.find((person) => person.id === 'basho')
    const tip =
      marker && placement?.fromPlaceId
        ? { fromId: placement.fromPlaceId, lat: marker.lat, lng: marker.lng }
        : null
    return surveyTrail(prepared.tracks.get('basho'), prepared.placesById, monthFloat, '', tip).map((points, index) => ({
      id: `basho-road-${index}`,
      points,
      color: '#3e5c3a',
      dash: '',
    }))
  }

  function spotsAt(month: number): MapSpot[] {
    const spots: MapSpot[] = []
    for (const place of prepared.places) {
      if ((place.kind === 'capital' || place.kind === 'strategic') && showPlaces) {
        spots.push({
          id: place.id,
          name: placeNameAt(place, data.placeNames, month),
          lord: '',
          lat: place.lat,
          lng: place.lng,
          tone: place.kind === 'capital' ? 'capital' : 'strategic',
        })
      }
      if (place.kind === 'castle' && showCastles && castleVisible(prepared.castles.get(place.id), month)) {
        spots.push({
          id: place.id,
          name: placeNameAt(place, data.placeNames, month),
          lord: castleLordNames(data.castleLords, peopleById, place.id, month),
          lat: place.lat,
          lng: place.lng,
          tone: 'castle',
        })
      }
    }
    return spots
  }

  function pulsesAt(month: number): MapPulse[] {
    const byPlace = new Map<string, { name: string; titles: string[]; lat: number; lng: number }>()
    for (const event of prepared.events) {
      if (event.index !== month || !eventMatches(event)) continue
      const place = prepared.placesById.get(event.placeId)
      if (!place) continue
      const entry = byPlace.get(place.id) ?? {
        name: placeNameAt(place, data.placeNames, month),
        titles: [],
        lat: place.lat,
        lng: place.lng,
      }
      entry.titles.push(event.title)
      byPlace.set(place.id, entry)
    }
    return [...byPlace.entries()].map(([id, entry]) => ({
      id,
      label: entry.name,
      name: entry.titles.join('、'),
      lat: entry.lat,
      lng: entry.lng,
    }))
  }

  function advanceFlights(delta: number): void {
    const live = new Set<string>()
    for (const [personId, points] of prepared.flights) {
      const placement = headPlacement(points, monthFloat)
      if (!placement?.flying || !personShown(personId)) continue
      live.add(personId)
      if (!flightClock.has(personId)) flightClock.set(personId, reduceMotion ? 1 : 0)
      if (reduceMotion || delta === 0) continue
      const next = Math.min(1, (flightClock.get(personId) ?? 0) + delta / 1.6)
      flightClock.set(personId, next)
    }
    for (const id of flightClock.keys()) {
      if (!live.has(id)) flightClock.delete(id)
    }
  }

  function flightPending(): boolean {
    for (const [personId, points] of prepared.flights) {
      if (!personShown(personId)) continue
      if (!headPlacement(points, monthFloat)?.flying) continue
      if ((flightClock.get(personId) ?? 0) < 1) return true
    }
    return false
  }

  function nextFlightMonth(after: number): number | null {
    const floor = Math.floor(after)
    let soonest: number | null = null
    for (const [personId, points] of prepared.flights) {
      if (!personShown(personId) || points.length < 2) continue
      for (let i = 1; i < points.length; i++) {
        const at = points[i].index
        if (at <= floor) continue
        if (soonest === null || at < soonest) soonest = at
      }
    }
    return soonest
  }

  function headsAt(): MapPerson[] {
    const heads: MapPerson[] = []
    for (const [personId, points] of prepared.flights) {
      if (!personShown(personId)) continue
      const placement = headPlacement(points, monthFloat)
      if (!placement) continue
      const person = peopleById.get(personId)
      const place = prepared.placesById.get(placement.placeId)
      if (!person || !place) continue
      let lat = place.lat
      let lng = place.lng
      if (placement.flying && placement.fromPlaceId) {
        const from = prepared.placesById.get(placement.fromPlaceId)
        if (from) {
          const point = flightPoint(from, place, smoothstep(flightClock.get(personId) ?? 0))
          lat = point.lat
          lng = point.lng
        }
      }
      heads.push({
        id: `${personId}-head`,
        name: `${person.name}の首`,
        category: person.category,
        summary: person.summary,
        lat,
        lng,
        kind: 'head',
      })
    }
    return heads
  }

  function headTrails(): MapTrail[] {
    const trails: MapTrail[] = []
    for (const [personId, points] of prepared.flights) {
      if (!personShown(personId)) continue
      const placement = headPlacement(points, monthFloat)
      if (!placement?.flying || !placement.fromPlaceId) continue
      const from = prepared.placesById.get(placement.fromPlaceId)
      const to = prepared.placesById.get(placement.placeId)
      if (!from || !to) continue
      const traveled = flightClock.get(personId) ?? 0
      const samples: [number, number][] = []
      for (let step = 0; step <= 24; step++) {
        const point = flightPoint(from, to, (step / 24) * traveled)
        samples.push([point.lat, point.lng])
      }
      if (samples.length >= 2) trails.push({ id: `${personId}-head`, points: samples, color: '#9c3b2e', dash: '2 5' })
    }
    return trails
  }

  function ensureFlightLoop(): void {
    if (reduceMotion || playing || flightFrame || !flightPending()) return
    flightLast = performance.now()
    flightFrame = requestAnimationFrame(tickFlight)
  }

  function tickFlight(now: number): void {
    flightFrame = 0
    if (playing) return
    const delta = Math.min(0.05, (now - flightLast) / 1000)
    flightLast = now
    advanceFlights(delta)
    render(false)
  }

  function startLoop(): void {
    if (frame) return
    lastTick = performance.now()
    frame = requestAnimationFrame(tick)
  }

  function stopLoop(): void {
    cancelAnimationFrame(frame)
    frame = 0
  }

  function tick(now: number): void {
    frame = 0
    if (!playing) return
    clockDelta = Math.min(0.25, (now - lastTick) / 1000)
    lastTick = now
    if (flightPending()) {
      advanceFlights(clockDelta)
      flightHold = 0.45
    } else if (flightHold > 0) {
      flightHold = Math.max(0, flightHold - clockDelta)
    } else {
      const landing = nextFlightMonth(monthFloat)
      let next = monthFloat + clockDelta * speed.monthsPerSecond
      if (landing !== null && monthFloat < landing && next > landing) next = landing
      monthFloat = Math.min(rangeEnd, next)
      advanceFlights(0)
      if (flightPending()) flightHold = 0.45
    }
    render(true)
    if (monthFloat >= rangeEnd) {
      playing = false
      bar.setPlaying(false)
      return
    }
    frame = requestAnimationFrame(tick)
  }

  render(false)
}

function addFilter(
  root: HTMLElement,
  label: string,
  swatchClass: string,
  initial: boolean,
  onChange: (on: boolean) => void,
): void {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'filter'
  button.setAttribute('aria-pressed', initial ? 'true' : 'false')
  const swatch = document.createElement('span')
  swatch.className = swatchClass
  swatch.setAttribute('aria-hidden', 'true')
  button.append(swatch, document.createTextNode(label))
  button.addEventListener('click', () => {
    const next = button.getAttribute('aria-pressed') !== 'true'
    button.setAttribute('aria-pressed', next ? 'true' : 'false')
    onChange(next)
  })
  root.append(button)
}

function clampMonth(monthFloat: number, start = 0, end = TIMELINE_END): number {
  return Math.max(start, Math.min(end, Math.floor(monthFloat)))
}

function smoothstep(t: number): number {
  const clamped = Math.max(0, Math.min(1, t))
  return clamped * clamped * (3 - 2 * clamped)
}

void main()
