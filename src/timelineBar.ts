import { ERAS, RANGE_END_YEAR, RANGE_START_YEAR, indexToDate, type Speed } from './timeline.ts'

export interface TimelineBar {
  setMonth(month: number): void
  setPlaying(playing: boolean): void
  setRange(start: number, end: number): void
}

export function createTimelineBar(
  root: HTMLElement,
  options: {
    end: number
    speeds: Speed[]
    initialSpeedId: string
    onToggle(): void
    onSpeed(speed: Speed): void
    onScrubStart(): void
    onScrub(month: number): void
    onScrubEnd(): void
  },
): TimelineBar {
  root.innerHTML = ''
  const play = document.createElement('button')
  play.type = 'button'
  play.className = 'play'
  play.textContent = '再生'

  const scrub = document.createElement('div')
  scrub.className = 'scrub'
  const start = document.createElement('span')
  start.textContent = String(RANGE_START_YEAR)
  const column = document.createElement('div')
  column.className = 'scrub-col'
  const seekWrap = document.createElement('div')
  seekWrap.className = 'seek-wrap'
  const yearLabel = document.createElement('span')
  yearLabel.className = 'seek-year'
  const seek = document.createElement('input')
  seek.type = 'range'
  seek.min = '0'
  seek.max = String(options.end)
  seek.step = '1'
  seek.value = '0'
  seek.setAttribute('aria-label', '年月')
  const eras = document.createElement('div')
  eras.className = 'era-ruler'
  eras.setAttribute('role', 'group')
  eras.setAttribute('aria-label', '時代')
  const marks: HTMLButtonElement[] = []
  for (let i = 0; i < ERAS.length; i++) {
    const era = ERAS[i]
    const next = ERAS[i + 1]?.index ?? options.end
    const mark = document.createElement('button')
    mark.type = 'button'
    mark.className = 'era-mark'
    mark.style.setProperty('--span', String(Math.max(1, next - era.index)))
    mark.textContent = era.name
    mark.title = era.name
    mark.addEventListener('click', () => options.onScrub(era.index))
    marks.push(mark)
    eras.append(mark)
  }
  const tail = document.createElement('div')
  tail.className = 'era-tail'
  tail.hidden = true
  const markCurrent = (month: number) => {
    let current = 0
    for (let i = 0; i < ERAS.length; i++) {
      if (ERAS[i].index <= month) current = i
    }
    marks.forEach((mark, index) => mark.classList.toggle('is-current', index === current))
    for (const copy of tail.querySelectorAll('button')) {
      copy.classList.toggle('is-current', copy.textContent === marks[current]?.textContent)
    }
  }
  let fitted = ''
  const fitEras = () => {
    if (eras.clientWidth === 0) return
    for (const mark of marks) {
      mark.classList.remove('is-narrow')
      mark.removeAttribute('aria-hidden')
    }
    const clipped = marks.filter((mark) => mark.scrollWidth > mark.clientWidth + 1)
    const key = clipped.map((mark) => mark.textContent).join('|')
    if (key === fitted) {
      for (const mark of clipped) {
        mark.classList.add('is-narrow')
        mark.setAttribute('aria-hidden', 'true')
      }
      return
    }
    fitted = key
    tail.replaceChildren()
    tail.hidden = clipped.length === 0
    for (const mark of clipped) {
      mark.classList.add('is-narrow')
      mark.setAttribute('aria-hidden', 'true')
      const copy = document.createElement('button')
      copy.type = 'button'
      copy.className = 'era-mark era-tail-mark'
      copy.textContent = mark.textContent
      copy.title = mark.textContent ?? ''
      copy.addEventListener('click', () => mark.click())
      tail.append(copy)
    }
    markCurrent(Number(seek.value))
  }
  seekWrap.append(yearLabel, seek)
  column.append(seekWrap, eras, tail)
  const end = document.createElement('span')
  end.textContent = String(RANGE_END_YEAR)
  scrub.append(start, column, end)

  const speeds = document.createElement('div')
  speeds.className = 'speeds'
  speeds.setAttribute('role', 'group')
  speeds.setAttribute('aria-label', '再生速度。1秒あたりの進み')
  const caption = document.createElement('span')
  caption.className = 'speed-caption'
  caption.textContent = '1秒あたり'
  speeds.append(caption)
  for (const speed of options.speeds) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = speed.label
    button.dataset.speed = speed.id
    button.setAttribute('aria-pressed', speed.id === options.initialSpeedId ? 'true' : 'false')
    button.addEventListener('click', () => {
      for (const peer of speeds.querySelectorAll('button')) peer.setAttribute('aria-pressed', 'false')
      button.setAttribute('aria-pressed', 'true')
      options.onSpeed(speed)
    })
    speeds.append(button)
  }

  play.addEventListener('click', options.onToggle)
  seek.addEventListener('pointerdown', () => {
    options.onScrubStart()
    const finish = () => {
      window.removeEventListener('pointerup', finish)
      options.onScrubEnd()
    }
    window.addEventListener('pointerup', finish)
  })
  seek.addEventListener('input', () => options.onScrub(Number(seek.value)))

  const placeYear = (month: number) => {
    yearLabel.textContent = `${indexToDate(month).year}年`
    const width = seek.clientWidth
    if (width === 0) return
    const min = Number(seek.min)
    const max = Number(seek.max)
    const ratio = max === min ? 0 : (month - min) / (max - min)
    const thumb = 16
    const center = ratio * (width - thumb) + thumb / 2
    const half = yearLabel.offsetWidth / 2
    const left = Math.min(Math.max(center, half), width - half)
    yearLabel.style.left = `${left}px`
  }
  root.append(play, scrub, speeds)
  fitEras()
  placeYear(Number(seek.value))
  new ResizeObserver(() => {
    fitEras()
    placeYear(Number(seek.value))
  }).observe(seekWrap)
  return {
    setMonth(month: number) {
      if (document.activeElement !== seek) seek.value = String(month)
      markCurrent(month)
      placeYear(month)
    },
    setPlaying(playing: boolean) {
      play.textContent = playing ? '停止' : '再生'
      play.setAttribute('aria-pressed', playing ? 'true' : 'false')
    },
    setRange(from: number, to: number) {
      seek.min = String(from)
      seek.max = String(to)
      start.textContent = String(indexToDate(from).year)
      end.textContent = String(indexToDate(to).year)
      const full = from === 0 && to === options.end
      eras.hidden = !full
      if (full) {
        fitted = ''
        fitEras()
      } else {
        tail.hidden = true
      }
      const month = Math.min(to, Math.max(from, Number(seek.value)))
      seek.value = String(month)
      markCurrent(month)
      placeYear(month)
    },
  }
}
