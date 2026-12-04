export type FlightKind = 'edit' | 'shell' | 'web' | 'other'

export type Flight = { kind: FlightKind; at: number }

// The cloud deck moving from one level (0 clear, 1 full) to another since `at`.
export type Weather = { from: number; to: number; at: number }

export type SceneState = {
  now?: number
  working?: boolean
  changedAt?: number
  startedAt?: number
  flights?: readonly Flight[]
  cloudAt?: number
  weather?: Weather
  clearedAt?: number
}

export const ARRIVE_SECONDS: number
export const SETTLE_SECONDS: number
export const FLIGHT_SECONDS: number
export const STAR_SECONDS: number
export const CLOUD_SECONDS: number
export const WEATHER_SECONDS: number
export const CLEARING_SECONDS: number
export const FLARE_SECONDS: number

export function deckLook(level: number): { opacity: number; y: number }

export function buildScene(state?: SceneState): string
