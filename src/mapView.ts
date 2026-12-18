import L from 'leaflet'
import type { Map as LeafletMap, Marker } from 'leaflet'
import type { Category } from './types.ts'

export interface MapPerson {
  id: string
  name: string
  category: Category
  summary: string
  lat: number
  lng: number
  kind?: 'head'
}

export interface MapSpot {
  id: string
  name: string
  lord: string
  lat: number
  lng: number
  tone: 'castle' | 'capital' | 'strategic'
}

export interface MapPulse {
  id: string
  name: string
  label: string
  lat: number
  lng: number
}

export interface MapTrail {
  id: string
  points: [number, number][]
  color: string
  dash?: string
}

export interface MapView {
  sync(state: { people: MapPerson[]; spots: MapSpot[]; pulses: MapPulse[]; trails: MapTrail[] }): void
  destroy(): void
}

interface PinRecord {
  marker: Marker
  signature: string
}

export async function createMap(element: HTMLElement): Promise<MapView> {
  const map: LeafletMap = L.map(element, {
    zoomControl: true,
    minZoom: 4,
    maxZoom: 12,
    maxBounds: L.latLngBounds([20, 118], [50, 156]),
    attributionControl: true,
  })
  map.attributionControl.addAttribution('海岸線 Natural Earth')

  try {
    const response = await fetch(`${import.meta.env.BASE_URL}geo/japan.geojson`)
    if (!response.ok) throw new Error('geojson')
    const geo = await response.json()
    L.geoJSON(geo, {
      style: {
        color: '#8d7b5e',
        weight: 1,
        fillColor: '#e4d5b5',
        fillOpacity: 1,
      },
    }).addTo(map)
    map.fitBounds(L.latLngBounds([24.2, 127.5], [45.6, 145.8]), { padding: [18, 18] })
  } catch {
    map.setView([37.2, 137.5], 5)
  }

  const people = new Map<string, PinRecord>()
  const spots = new Map<string, PinRecord>()
  const pulses = new Map<string, PinRecord>()
  const trailLayer = L.layerGroup().addTo(map)
  const trailLines = new Map<string, L.Polyline>()

  const sync: MapView['sync'] = (state) => {
    const groups = new Map<string, MapPerson[]>()
    for (const person of state.people) {
      const key = `${person.lat.toFixed(3)},${person.lng.toFixed(3)}`
      const list = groups.get(key) ?? []
      list.push(person)
      groups.set(key, list)
    }
    const offsets = new Map<string, string>()
    for (const group of groups.values()) {
      group.forEach((person, index) => {
        offsets.set(person.id, ringOffset(index, group.length))
      })
    }

    upsert(map, people, state.people, (person) => personHtml(person, offsets.get(person.id) ?? '0,0'), 400)
    upsert(
      map,
      spots,
      state.spots,
      (spot) => spotHtml(spot),
      (spot) => (spot.tone === 'castle' ? 240 : 80),
    )
    syncPulses(map, pulses, state.pulses)
    syncTrails(trailLayer, trailLines, state.trails)
  }

  const onResize = () => map.invalidateSize()
  window.addEventListener('resize', onResize)
  const resizeObserver = new ResizeObserver(onResize)
  resizeObserver.observe(map.getContainer())
  requestAnimationFrame(onResize)

  return {
    sync,
    destroy() {
      resizeObserver.disconnect()
      window.removeEventListener('resize', onResize)
      map.remove()
    },
  }
}

function ringOffset(index: number, count: number): string {
  const step = 18
  const dy = (index - (count - 1) / 2) * step - 14
  return `0,${dy}`
}

function personHtml(person: MapPerson, offset: string): string {
  const [x, y] = offset.split(',')
  const shift = `translate(${Number(x) - 6}px, ${Number(y) - 6}px)`
  if (person.kind === 'head') {
    return `<div class="pin head" style="transform:${shift}" title="${escapeHtml(person.summary)}"><span class="dot"></span><span class="label">${escapeHtml(person.name)}</span></div>`
  }
  return `<div class="pin person ${person.category}" style="transform:${shift}" title="${escapeHtml(person.summary)}"><span class="dot"></span><span class="label">${escapeHtml(person.name)}</span></div>`
}

function spotHtml(spot: MapSpot): string {
  const lord = spot.lord ? `<span class="lord">城主 ${escapeHtml(spot.lord)}</span>` : ''
  return `<div class="pin ${spot.tone}" style="transform:translate(-6px,-6px)"><span class="dot"></span><span class="label">${escapeHtml(spot.name)}${lord}</span></div>`
}

function upsert<T extends { id: string; lat: number; lng: number }>(
  map: LeafletMap,
  records: Map<string, PinRecord>,
  items: T[],
  html: (item: T) => string,
  zIndexOffset: number | ((item: T) => number),
): void {
  const live = new Set(items.map((item) => item.id))
  for (const [id, record] of records) {
    if (!live.has(id)) {
      record.marker.remove()
      records.delete(id)
    }
  }
  for (const item of items) {
    const signature = html(item)
    const existing = records.get(item.id)
    if (!existing) {
      const marker = L.marker([item.lat, item.lng], {
        icon: L.divIcon({ className: 'yamato-icon', html: signature, iconSize: [12, 12], iconAnchor: [6, 6] }),
        zIndexOffset: typeof zIndexOffset === 'function' ? zIndexOffset(item) : zIndexOffset,
        keyboard: false,
      }).addTo(map)
      records.set(item.id, { marker, signature })
      continue
    }
    existing.marker.setLatLng([item.lat, item.lng])
    if (existing.signature !== signature) {
      existing.marker.setIcon(
        L.divIcon({ className: 'yamato-icon', html: signature, iconSize: [12, 12], iconAnchor: [6, 6] }),
      )
      existing.signature = signature
    }
  }
}

function syncPulses(map: LeafletMap, records: Map<string, PinRecord>, pulses: MapPulse[]): void {
  const live = new Set(pulses.map((pulse) => pulse.id))
  for (const [id, record] of records) {
    if (!live.has(id)) {
      record.marker.remove()
      records.delete(id)
    }
  }
  for (const pulse of pulses) {
    const signature = `${pulse.label}\n${pulse.name}`
    const existing = records.get(pulse.id)
    if (!existing) {
      const marker = L.marker([pulse.lat, pulse.lng], {
        icon: highlightIcon(signature, pulse),
        zIndexOffset: 500,
        interactive: false,
        keyboard: false,
      }).addTo(map)
      records.set(pulse.id, { marker, signature })
      continue
    }
    existing.marker.setLatLng([pulse.lat, pulse.lng])
    if (existing.signature !== signature) {
      existing.marker.setIcon(highlightIcon(signature, pulse))
      existing.signature = signature
    }
  }
}

function syncTrails(layer: L.LayerGroup, lines: Map<string, L.Polyline>, trails: MapTrail[]): void {
  const live = new Set(trails.map((trail) => trail.id))
  for (const [id, line] of lines) {
    if (!live.has(id)) {
      line.remove()
      lines.delete(id)
    }
  }
  for (const trail of trails) {
    const existing = lines.get(trail.id)
    if (!existing) {
      const line = L.polyline(trail.points, trailOptions(trail)).addTo(layer)
      line.bringToFront()
      lines.set(trail.id, line)
      continue
    }
    existing.setLatLngs(trail.points)
    existing.setStyle(trailOptions(trail))
    existing.bringToFront()
  }
}

function trailOptions(trail: MapTrail): L.PolylineOptions {
  return {
    color: trail.color,
    weight: trail.dash ? 3.5 : 2.5,
    opacity: 0.95,
    dashArray: trail.dash || undefined,
    interactive: false,
  }
}

function highlightIcon(signature: string, pulse: MapPulse): L.DivIcon {
  return L.divIcon({
    className: 'yamato-icon',
    html: `<div class="place-highlight" title="${escapeHtml(signature)}"><span class="ring"></span><span class="caption"><b>${escapeHtml(pulse.label)}</b><br>${escapeHtml(pulse.name)}</span></div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  })
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
