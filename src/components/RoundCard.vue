<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import PlayerChip from './PlayerChip.vue'
import type { Lineup, TeamSize } from '@/lib/matchmaker'
import type { Player, Winner } from '@/types'

const props = defineProps<{
  lineup: Lineup
  index: number
  totalRounds: number
  teamSize: TeamSize
  playerMap: ReadonlyMap<string, Player>
  winner: Winner
}>()

const emit = defineEmits<{
  setWinner: [winner: Winner]
}>()

const { t } = useI18n()

const blue = computed(() => props.lineup.blue.map(id => props.playerMap.get(id)).filter(isPlayer))
const orange = computed(() =>
  props.lineup.orange.map(id => props.playerMap.get(id)).filter(isPlayer),
)
const bench = computed(() => props.lineup.bench.map(id => props.playerMap.get(id)).filter(isPlayer))
const benchLabel = computed(() =>
  bench.value.length === 1 ? t('team.benchOne') : t('team.benchMany'),
)
const roundLabel = computed(() =>
  t('common.roundOf', { current: props.index + 1, total: props.totalRounds }),
)

function isPlayer(player: Player | undefined): player is Player {
  return player !== undefined
}

function toggle(team: Exclude<Winner, null>): void {
  emit('setWinner', props.winner === team ? null : team)
}
</script>

<template>
  <article class="panel match-card" :aria-label="roundLabel">
    <header class="match-card__head">
      <div class="round-heading">
        <span>{{ t('round.label') }}</span>
        <strong>{{ props.index + 1 }}</strong>
        <small>/ {{ props.totalRounds }}</small>
      </div>
      <div class="row">
        <span class="pill pill--mono">{{ props.teamSize }}v{{ props.teamSize }}</span>
        <span class="pill" :class="props.winner ? 'pill--ok' : ''">
          <AppIcon :name="props.winner ? 'trophy' : 'flag'" :size="11" />
          {{ props.winner ? t('round.decided') : t('round.open') }}
        </span>
      </div>
    </header>

    <div class="match">
      <div class="team team--blue" :class="{ 'is-winner': props.winner === 'blue' }">
        <h4 class="team__title">
          <i aria-hidden="true"></i>
          {{ t('team.blue') }}
          <AppIcon v-if="props.winner === 'blue'" name="trophy" :size="11" />
        </h4>
        <div class="team__players">
          <PlayerChip v-for="player in blue" :key="player.id" :player="player" compact />
        </div>
      </div>

      <div class="vs" aria-hidden="true">{{ t('common.vs') }}</div>

      <div class="team team--orange" :class="{ 'is-winner': props.winner === 'orange' }">
        <h4 class="team__title">
          <i aria-hidden="true"></i>
          {{ t('team.orange') }}
          <AppIcon v-if="props.winner === 'orange'" name="trophy" :size="11" />
        </h4>
        <div class="team__players">
          <PlayerChip v-for="player in orange" :key="player.id" :player="player" compact />
        </div>
      </div>
    </div>

    <div v-if="bench.length > 0" class="bench">
      <span class="bench__label">
        <AppIcon name="chair" :size="13" />
        {{ benchLabel }}
      </span>
      <div class="bench__players">
        <PlayerChip v-for="player in bench" :key="player.id" :player="player" compact />
      </div>
    </div>
    <div v-else class="bench bench--none">
      <AppIcon name="chair" :size="13" />
      <span>{{ t('team.allPlay') }}</span>
    </div>

    <div class="result">
      <p class="result__label">{{ t('round.whoWon') }}</p>
      <div class="result__buttons">
        <button
          type="button"
          class="result-btn result-btn--blue"
          :aria-pressed="props.winner === 'blue'"
          @click="toggle('blue')"
        >
          <AppIcon name="trophy" :size="12" />
          {{ t('team.blue') }}
        </button>
        <button
          type="button"
          class="result-btn result-btn--orange"
          :aria-pressed="props.winner === 'orange'"
          @click="toggle('orange')"
        >
          <AppIcon name="trophy" :size="12" />
          {{ t('team.orange') }}
        </button>
        <button
          v-if="props.winner"
          type="button"
          class="icon-btn result-clear"
          :aria-label="t('round.clear')"
          @click="emit('setWinner', null)"
        >
          <AppIcon name="close" :size="13" />
        </button>
      </div>
    </div>
  </article>
</template>
