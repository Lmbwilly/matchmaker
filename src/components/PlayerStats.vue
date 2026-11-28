<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import { playerColor, playerInitials } from '@/lib/colors'
import type { Plan } from '@/lib/matchmaker'
import type { Player, Winner } from '@/types'

const props = defineProps<{
  plan: Plan
  players: Player[]
  winners: readonly Winner[]
}>()

const { t, locale } = useI18n()

const rounds = computed(() => props.plan.rounds.length)
const decidedRounds = computed(
  () => props.plan.rounds.filter((_, index) => Boolean(props.winners[index])).length,
)
const hasResults = computed(() => decidedRounds.value > 0)

const rows = computed(() => {
  const stats = new Map(props.plan.metrics.playerStats.map(stat => [stat.id, stat]))
  const wins = new Map<string, number>()
  const decidedGames = new Map<string, number>()

  props.plan.rounds.forEach((lineup, index) => {
    const winner = props.winners[index] ?? null
    if (!winner) return
    const winningTeam = winner === 'blue' ? lineup.blue : lineup.orange
    for (const id of winningTeam) wins.set(id, (wins.get(id) ?? 0) + 1)
    for (const id of [...lineup.blue, ...lineup.orange]) {
      decidedGames.set(id, (decidedGames.get(id) ?? 0) + 1)
    }
  })

  const rows = props.players.map((player, order) => {
    const stat = stats.get(player.id)
    const playerWins = wins.get(player.id) ?? 0
    const playerDecided = decidedGames.get(player.id) ?? 0
    return {
      player,
      order,
      played: stat?.played ?? 0,
      benched: stat?.benched ?? 0,
      wins: playerWins,
      winRate: playerDecided > 0 ? Math.round((playerWins / playerDecided) * 100) : null,
    }
  })

  if (!hasResults.value) return rows

  return rows.sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins
    if (b.played !== a.played) return b.played - a.played
    return a.player.name.localeCompare(b.player.name, locale.value)
  })
})

const maxWins = computed(() => Math.max(...rows.value.map(row => row.wins), 0))

function isLeader(wins: number): boolean {
  return hasResults.value && wins > 0 && wins === maxWins.value
}
</script>

<template>
  <section class="panel stats-panel" aria-labelledby="stats-title">
    <div class="section-head">
      <div>
        <p class="kicker">{{ t('stats.kicker') }}</p>
        <h3 id="stats-title">{{ t('stats.title') }}</h3>
      </div>
      <p class="section-note">
        {{
          hasResults
            ? t('plan.metricResultsProgress', {
                decided: decidedRounds,
                total: rounds,
              })
            : t('stats.note')
        }}
      </p>
    </div>

    <div class="table-wrap">
      <table class="stats-table">
        <caption class="sr-only">
          {{ t('stats.title') }}
        </caption>
        <thead>
          <tr>
            <th scope="col">{{ t('stats.player') }}</th>
            <th scope="col">{{ t('stats.played') }}</th>
            <th scope="col">{{ t('stats.bench') }}</th>
            <th scope="col">{{ t('stats.wins') }}</th>
            <th scope="col">{{ t('stats.rate') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.player.id"
            :class="{ 'is-leader': isLeader(row.wins) }"
          >
            <th scope="row">
              <span class="stats-player">
                <span
                  class="avatar"
                  :style="{ '--player-color': playerColor(row.player.name) }"
                  aria-hidden="true"
                >
                  {{ playerInitials(row.player.name) }}
                </span>
                {{ row.player.name }}
                <AppIcon v-if="isLeader(row.wins)" name="crown" :size="12" />
              </span>
            </th>
            <td>
              <span class="row">
                <strong class="mono">{{ row.played }}×</strong>
                <span class="stats-bar" aria-hidden="true">
                  <span
                    :style="{ inlineSize: `${rounds > 0 ? (row.played / rounds) * 100 : 0}%` }"
                  ></span>
                </span>
              </span>
            </td>
            <td><span class="pill pill--violet">{{ row.benched }}×</span></td>
            <td>
              <span class="stats-wins">
                <AppIcon v-if="row.wins > 0" name="trophy" :size="12" />
                {{ row.wins }}
              </span>
            </td>
            <td class="mono">{{ row.winRate === null ? '–' : `${row.winRate} %` }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-if="!hasResults" class="hint">{{ t('stats.noResults') }}</p>
  </section>
</template>
