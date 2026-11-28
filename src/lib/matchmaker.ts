/**
 * Der Kern von matchmaker.
 *
 * "Optimal" heißt hier: gleiche Einsätze, faire Bank, wechselnde Partner und
 * möglichst neue Gegner. Die Suche arbeitet pro Runde greedy, startet aber
 * viele deterministische Durchläufe mit unterschiedlichem Zufall und behält
 * den besten Gesamtplan. Dadurch bleibt ein Plan bei gleichem Seed
 * reproduzierbar (wichtig für Links).
 */

export type TeamSize = 2 | 3 | 4

export const TEAM_SIZES: readonly TeamSize[] = [2, 3, 4]
export const MAX_PLAYERS = 16
export const MAX_ROUNDS = 24
export const MIN_ROUNDS = 1

export interface Lineup {
  blue: string[]
  orange: string[]
  bench: string[]
}

export interface PlayerStat {
  id: string
  played: number
  benched: number
  partners: number
  opponents: number
}

export interface PlanMetrics {
  playerStats: PlayerStat[]
  benchSpread: number
  playedSpread: number
  partnerPairsUsed: number
  partnerPairsPossible: number
  partnerPairSlots: number
  opponentPairsUsed: number
  opponentPairsPossible: number
}

export interface Plan {
  seed: number
  rounds: Lineup[]
  metrics: PlanMetrics
}

const BENCH_WEIGHT = 120
const BENCH_STREAK_WEIGHT = 48
const PARTNER_WEIGHT = 24
const PARTNER_CONSECUTIVE_WEIGHT = 72
const OPPONENT_WEIGHT = 2.6
const OPPONENT_CONSECUTIVE_WEIGHT = 9
const JITTER = 1.1
const FINAL_BENCH_WEIGHT = 620

const TARGET_CANDIDATE_EVALUATIONS = 300_000
const MIN_ITERATIONS = 8
const MAX_ITERATIONS = 260
const MAX_BENCH_CHOICES = 260

interface SearchState {
  played: Uint16Array
  benched: Uint16Array
  benchStreak: Uint16Array
  partnerCount: Uint16Array
  opponentCount: Uint16Array
  lastPartnerRound: Int16Array
  lastOpponentRound: Int16Array
}

interface IndexLineup {
  blue: number[]
  orange: number[]
  bench: number[]
}

export function recommendedRounds(playerCount: number): number {
  return Math.min(MAX_ROUNDS, Math.max(5, playerCount))
}

export function makeSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const values = new Uint32Array(1)
    crypto.getRandomValues(values)
    return values[0] || 1
  }
  return (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function combinationCount(n: number, k: number): number {
  if (k < 0 || k > n) return 0
  const kk = Math.min(k, n - k)
  let result = 1
  for (let i = 1; i <= kk; i++) {
    result = (result * (n - kk + i)) / i
  }
  return Math.round(result)
}

function* combinations<T>(items: readonly T[], k: number): Generator<T[]> {
  if (k < 0 || k > items.length) return
  if (k === 0) {
    yield []
    return
  }
  const result = new Array<number>(k)
  const indexes = new Array<number>(k)

  const pick = function* (start: number, depth: number): Generator<T[]> {
    if (depth === k) {
      for (let i = 0; i < k; i++) result[i] = indexes[i]!
      yield result.map(index => items[index]!)
      return
    }
    const limit = items.length - (k - depth)
    for (let i = start; i <= limit; i++) {
      indexes[depth] = i
      yield* pick(i + 1, depth + 1)
    }
  }

  yield* pick(0, 0)
}

export function generatePlan(
  playerIds: readonly string[],
  teamSize: TeamSize,
  roundCount: number,
  seed: number,
): Plan {
  const n = playerIds.length
  const playersPerRound = teamSize * 2
  if (n < playersPerRound) {
    throw new Error(`At least ${playersPerRound} players are required.`)
  }
  if (n > MAX_PLAYERS) {
    throw new Error(`At most ${MAX_PLAYERS} players are supported.`)
  }

  const roundsCount = clampInteger(roundCount, MIN_ROUNDS, MAX_ROUNDS)
  const benchSize = n - playersPerRound

  const benchChoiceEstimate = Math.min(combinationCount(n, benchSize), MAX_BENCH_CHOICES)
  const partitionsPerBench = combinationCount(playersPerRound, teamSize) / 2
  const estimatedCandidates = Math.max(1, benchChoiceEstimate * partitionsPerBench)
  const iterations = clampInteger(
    Math.floor(TARGET_CANDIDATE_EVALUATIONS / (estimatedCandidates * roundsCount)),
    MIN_ITERATIONS,
    MAX_ITERATIONS,
  )

  let bestRounds: IndexLineup[] | null = null
  let bestScore = Number.POSITIVE_INFINITY

  for (let iteration = 0; iteration < iterations; iteration++) {
    const rng = mulberry32((seed + Math.imul(iteration + 1, 0x9e3779b1)) >>> 0)
    const state = createState(n)
    const rounds: IndexLineup[] = []
    let score = 0

    for (let round = 0; round < roundsCount; round++) {
      const chosen = chooseRound(n, teamSize, benchSize, round, state, rng)
      score += chosen.baseScore
      rounds.push(chosen.lineup)
      applyLineup(chosen.lineup, round, state)
    }

    const benchIdeal = (roundsCount * benchSize) / n
    let benchVariance = 0
    for (let p = 0; p < n; p++) {
      const diff = state.benched[p]! - benchIdeal
      benchVariance += diff * diff
    }
    score += benchVariance * FINAL_BENCH_WEIGHT

    if (score < bestScore - 1e-9) {
      bestScore = score
      bestRounds = rounds
    }
  }

  const lineups = (bestRounds ?? []).map(lineup => ({
    blue: lineup.blue.map(index => playerIds[index]!),
    orange: lineup.orange.map(index => playerIds[index]!),
    bench: lineup.bench.map(index => playerIds[index]!),
  }))

  return {
    seed,
    rounds: lineups,
    metrics: computeMetrics(playerIds, teamSize, lineups),
  }
}

function createState(n: number): SearchState {
  return {
    played: new Uint16Array(n),
    benched: new Uint16Array(n),
    benchStreak: new Uint16Array(n),
    partnerCount: new Uint16Array(n * n),
    opponentCount: new Uint16Array(n * n),
    lastPartnerRound: new Int16Array(n * n).fill(-1),
    lastOpponentRound: new Int16Array(n * n).fill(-1),
  }
}

function chooseRound(
  n: number,
  teamSize: TeamSize,
  benchSize: number,
  round: number,
  state: SearchState,
  rng: () => number,
): { lineup: IndexLineup; baseScore: number } {
  const benchChoices = buildBenchChoices(n, benchSize, state, rng)
  let bestLineup: IndexLineup | null = null
  let bestBase = Number.POSITIVE_INFINITY
  let bestNoisy = Number.POSITIVE_INFINITY

  for (const bench of benchChoices) {
    const benchSet = new Set(bench)
    const active: number[] = []
    for (let p = 0; p < n; p++) {
      if (!benchSet.has(p)) active.push(p)
    }

    const anchor = active[0]!
    const rest = active.slice(1)
    for (const partnerChoices of combinations(rest, teamSize - 1)) {
      const blue = [anchor, ...partnerChoices]
      const blueSet = new Set(blue)
      const orange = active.filter(player => !blueSet.has(player))

      const base = scoreLineup(blue, orange, bench, round, state)
      const noisy = base + rng() * JITTER
      if (noisy < bestNoisy) {
        bestNoisy = noisy
        bestBase = base
        bestLineup = { blue, orange, bench }
      }
    }
  }

  if (!bestLineup) {
    // Sollte bei gültigen Eingaben nie passieren.
    const active = Array.from({ length: n }, (_, index) => index)
    const blue = active.slice(0, teamSize)
    const orange = active.slice(teamSize, teamSize * 2)
    const bench = active.slice(teamSize * 2)
    return { lineup: { blue, orange, bench }, baseScore: 0 }
  }

  return { lineup: bestLineup, baseScore: bestBase }
}

function buildBenchChoices(
  n: number,
  benchSize: number,
  state: SearchState,
  rng: () => number,
): number[][] {
  if (benchSize === 0) return [[]]
  if (benchSize === n) return [Array.from({ length: n }, (_, index) => index)]

  const randomKeys = Array.from({ length: n }, () => rng())
  const order = Array.from({ length: n }, (_, index) => index).sort((a, b) => {
    const benchDiff = state.benched[a]! - state.benched[b]!
    if (benchDiff !== 0) return benchDiff
    const streakDiff = state.benchStreak[b]! - state.benchStreak[a]!
    if (streakDiff !== 0) return streakDiff
    return randomKeys[a]! - randomKeys[b]!
  })

  // Nur die Spieler mit den wenigsten Bank-Einsätzen kommen als Bank in Frage.
  // Das hält die Suche klein und die Rotation automatisch fair.
  const pool = order.slice(0, Math.min(n, benchSize + 3))
  const choices: number[][] = []

  if (combinationCount(pool.length, benchSize) <= MAX_BENCH_CHOICES) {
    for (const choice of combinations(pool, benchSize)) choices.push(choice)
    return choices
  }

  for (const choice of combinations(pool, benchSize)) {
    choices.push(choice)
  }
  shuffle(choices, rng)
  return choices.slice(0, MAX_BENCH_CHOICES)
}

function scoreLineup(
  blue: readonly number[],
  orange: readonly number[],
  bench: readonly number[],
  round: number,
  state: SearchState,
): number {
  const n = state.played.length
  let score = 0

  for (const player of bench) {
    score += state.benched[player]! * BENCH_WEIGHT
    score += state.benchStreak[player]! * BENCH_STREAK_WEIGHT
  }

  score += teamPairScore(blue, round, state, n)
  score += teamPairScore(orange, round, state, n)

  for (const bluePlayer of blue) {
    for (const orangePlayer of orange) {
      const pair = pairIndex(bluePlayer, orangePlayer, n)
      score += state.opponentCount[pair]! * OPPONENT_WEIGHT
      if (state.lastOpponentRound[pair] === round - 1) {
        score += OPPONENT_CONSECUTIVE_WEIGHT
      }
    }
  }

  return score
}

function teamPairScore(
  team: readonly number[],
  round: number,
  state: SearchState,
  n: number,
): number {
  let score = 0
  for (let i = 0; i < team.length; i++) {
    const a = team[i]!
    for (let j = i + 1; j < team.length; j++) {
      const b = team[j]!
      const pair = pairIndex(a, b, n)
      score += state.partnerCount[pair]! * PARTNER_WEIGHT
      if (state.lastPartnerRound[pair] === round - 1) {
        score += PARTNER_CONSECUTIVE_WEIGHT
      }
    }
  }
  return score
}

function applyLineup(lineup: IndexLineup, round: number, state: SearchState): void {
  const n = state.played.length

  for (const player of lineup.bench) {
    state.benched[player]!++
    state.benchStreak[player]!++
  }

  const playing = [...lineup.blue, ...lineup.orange]
  for (const player of playing) {
    state.played[player]!++
    state.benchStreak[player] = 0
  }

  applyTeamPairs(lineup.blue, round, state, n)
  applyTeamPairs(lineup.orange, round, state, n)

  for (const bluePlayer of lineup.blue) {
    for (const orangePlayer of lineup.orange) {
      const pair = pairIndex(bluePlayer, orangePlayer, n)
      state.opponentCount[pair]!++
      state.lastOpponentRound[pair] = round
    }
  }
}

function applyTeamPairs(
  team: readonly number[],
  round: number,
  state: SearchState,
  n: number,
): void {
  for (let i = 0; i < team.length; i++) {
    const a = team[i]!
    for (let j = i + 1; j < team.length; j++) {
      const pair = pairIndex(a, team[j]!, n)
      state.partnerCount[pair]!++
      state.lastPartnerRound[pair] = round
    }
  }
}

function pairIndex(a: number, b: number, n: number): number {
  return a < b ? a * n + b : b * n + a
}

function computeMetrics(
  playerIds: readonly string[],
  teamSize: TeamSize,
  rounds: readonly Lineup[],
): PlanMetrics {
  const n = playerIds.length
  const idToIndex = new Map(playerIds.map((id, index) => [id, index]))
  const played = new Uint16Array(n)
  const benched = new Uint16Array(n)
  const partnerCount = new Uint16Array(n * n)
  const opponentCount = new Uint16Array(n * n)
  const partnerPerPlayer = new Uint16Array(n)
  const opponentPerPlayer = new Uint16Array(n)

  for (const lineup of rounds) {
    const blue = lineup.blue.map(id => idToIndex.get(id)!)
    const orange = lineup.orange.map(id => idToIndex.get(id)!)

    for (const id of lineup.blue) {
      const player = idToIndex.get(id)!
      played[player]!++
    }
    for (const id of lineup.orange) {
      const player = idToIndex.get(id)!
      played[player]!++
    }
    for (const id of lineup.bench) {
      const player = idToIndex.get(id)!
      benched[player]!++
    }

    for (const team of [blue, orange]) {
      for (let i = 0; i < team.length; i++) {
        const a = team[i]!
        for (let j = i + 1; j < team.length; j++) {
          const b = team[j]!
          const pair = pairIndex(a, b, n)
          partnerCount[pair]!++
        }
      }
    }

    for (const a of blue) {
      for (const b of orange) {
        const pair = pairIndex(a, b, n)
        opponentCount[pair]!++
      }
    }
  }

  let partnerPairsUsed = 0
  let opponentPairsUsed = 0
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      const pair = a * n + b
      if (partnerCount[pair]! > 0) {
        partnerPairsUsed++
        partnerPerPlayer[a]!++
        partnerPerPlayer[b]!++
      }
      if (opponentCount[pair]! > 0) {
        opponentPairsUsed++
        opponentPerPlayer[a]!++
        opponentPerPlayer[b]!++
      }
    }
  }

  const benchValues = Array.from(benched)
  const playedValues = Array.from(played)
  const partnerPairsPossible = combinationCount(n, 2)

  return {
    playerStats: playerIds.map((id, index) => ({
      id,
      played: played[index]!,
      benched: benched[index]!,
      partners: partnerPerPlayer[index]!,
      opponents: opponentPerPlayer[index]!,
    })),
    benchSpread: Math.max(...benchValues) - Math.min(...benchValues),
    playedSpread: Math.max(...playedValues) - Math.min(...playedValues),
    partnerPairsUsed,
    partnerPairsPossible,
    partnerPairSlots: rounds.length * teamSize * (teamSize - 1),
    opponentPairsUsed,
    opponentPairsPossible: partnerPairsPossible,
  }
}

function shuffle<T>(items: T[], rng: () => number): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const temp = items[i]!
    items[i] = items[j]!
    items[j] = temp
  }
}

function clampInteger(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}
