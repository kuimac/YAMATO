import type { Category, EventType } from './types.ts'

export const CATEGORY_LABEL: Record<Category, string> = {
  bushi: '武将',
  emperor: '天皇',
  imperial: '皇族',
  notable: '重要人物',
}

export const CATEGORY_ORDER: Category[] = ['bushi', 'emperor', 'imperial', 'notable']

export const EVENT_TYPE_LABEL: Record<EventType, string> = {
  appear: '登場',
  move: '移動',
  death: '死去',
  depart: '帰国',
  battle: '合戦',
  castle_built: '築城',
  castle_fallen: '落城',
  note: '出来事',
}

export type SortKey = 'category' | 'era' | 'kana'

export const SORTS: { id: SortKey; label: string }[] = [
  { id: 'category', label: '属性' },
  { id: 'era', label: '時代' },
  { id: 'kana', label: '五十音' },
]
