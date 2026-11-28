import type { Plan, TeamSize } from './matchmaker'
import { MAX_PLAYERS, MAX_ROUNDS, MIN_ROUNDS } from './matchmaker'
import type { Winner } from '../types'

export interface SharedState {
  players: string[]
  teamSize: TeamSize
  rounds: number
  seed?: number
  winners: Winner[]
  activeRound: number
}

interface EncodedState {
  v: 1
  n: string[]
  t: TeamSize
  r: number
  d?: number
  w?: string
  a?: number
}

export interface PlanTextLabels {
  heading: string
  round: (round: number) => string
  teamBlue: string
  teamOrange: string
  bench: string
  allPlay: string
  winner: string
}

export function encodeSharedState(state: SharedState): string {
  const payload: EncodedState = {
    v: 1,
    n: state.players.map(name => name.trim()),
    t: state.teamSize,
    r: state.rounds,
  }

  if (typeof state.seed === 'number' && Number.isInteger(state.seed) && state.seed >= 0) {
    payload.d = state.seed >>> 0
  }

  const winners = state.winners.slice(0, state.rounds)
  let lastWinner = winners.length - 1
  while (lastWinner >= 0 && winners[lastWinner] === null) lastWinner--
  if (lastWinner >= 0) {
    payload.w = winners
      .slice(0, lastWinner + 1)
      .map(winner => (winner === 'blue' ? 'b' : winner === 'orange' ? 'o' : '-'))
      .join('')
  }

  if (state.activeRound > 0) {
    payload.a = Math.min(state.activeRound, state.rounds - 1)
  }

  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)))
}

export function decodeSharedState(value: string | null | undefined): SharedState | null {
  if (!value || value.length > 24_000) return null

  try {
    const json = new TextDecoder().decode(base64UrlToBytes(value))
    const parsed: unknown = JSON.parse(json)
    if (!isObject(parsed) || parsed.v !== 1) return null

    const names = parsed.n
    const teamSize = parsed.t
    const rounds = parsed.r

    if (!Array.isArray(names) || names.length < 1 || names.length > MAX_PLAYERS) return null
    if (!isTeamSize(teamSize)) return null
    if (
      typeof rounds !== 'number' ||
      !Number.isInteger(rounds) ||
      rounds < MIN_ROUNDS ||
      rounds > MAX_ROUNDS
    ) {
      return null
    }

    const players: string[] = []
    for (const name of names) {
      if (typeof name !== 'string') return null
      const trimmed = name.trim().slice(0, 40)
      if (!trimmed) return null
      players.push(trimmed)
    }

    const winners = decodeWinners(parsed.w, rounds)
    const activeRound =
      typeof parsed.a === 'number' && Number.isInteger(parsed.a)
        ? Math.min(Math.max(parsed.a, 0), rounds - 1)
        : 0

    const seed = parsed.d
    return {
      players,
      teamSize,
      rounds,
      seed:
        typeof seed === 'number' && Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff
          ? seed
          : undefined,
      winners,
      activeRound,
    }
  } catch {
    return null
  }
}

export function buildShareUrl(
  state: SharedState,
  baseUrl = window.location.href,
  locale?: string,
): string {
  const url = new URL(baseUrl)
  url.search = ''
  url.hash = ''
  url.searchParams.set('p', encodeSharedState(state))
  if (locale) url.searchParams.set('lang', locale)
  return url.toString()
}

export function buildPlanText(options: {
  plan: Plan
  names: ReadonlyMap<string, string>
  shareUrl: string
  winners: readonly Winner[]
  labels: PlanTextLabels
}): string {
  const lines: string[] = [options.labels.heading, '']

  options.plan.rounds.forEach((lineup, index) => {
    lines.push(options.labels.round(index + 1))
    lines.push(`${options.labels.teamBlue}: ${namesFor(lineup.blue, options.names)}`)
    lines.push(`${options.labels.teamOrange}: ${namesFor(lineup.orange, options.names)}`)
    lines.push(
      `${options.labels.bench}: ${
        lineup.bench.length > 0 ? namesFor(lineup.bench, options.names) : options.labels.allPlay
      }`,
    )
    const winner = options.winners[index] ?? null
    if (winner) {
      lines.push(
        `${options.labels.winner}: ${
          winner === 'blue' ? options.labels.teamBlue : options.labels.teamOrange
        }`,
      )
    }
    if (index < options.plan.rounds.length - 1) lines.push('')
  })

  lines.push('')
  lines.push(options.shareUrl)
  return lines.join('\n')
}

function decodeWinners(value: unknown, rounds: number): Winner[] {
  const winners: Winner[] = Array.from({ length: rounds }, () => null)
  if (typeof value !== 'string') return winners

  for (let index = 0; index < Math.min(value.length, rounds); index++) {
    const char = value[index]
    if (char === 'b') winners[index] = 'blue'
    else if (char === 'o') winners[index] = 'orange'
  }
  return winners
}

function namesFor(ids: readonly string[], names: ReadonlyMap<string, string>): string {
  return ids.map(id => names.get(id) ?? '?').join(' & ')
}

function isTeamSize(value: unknown): value is TeamSize {
  return value === 2 || value === 3 || value === 4
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}
