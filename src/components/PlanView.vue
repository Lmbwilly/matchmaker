<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import CopyButton from './CopyButton.vue'
import PlayerStats from './PlayerStats.vue'
import RoundCard from './RoundCard.vue'
import type { Lineup, Plan, TeamSize } from '@/lib/matchmaker'
import type { Player, Winner } from '@/types'

const props = defineProps<{
  plan: Plan
  players: Player[]
  teamSize: TeamSize
  seed: number
  shareUrl: string
  planText: string
  winners: readonly Winner[]
  activeRound: number
}>()

const emit = defineEmits<{
  regenerate: []
  setWinner: [index: number, winner: Winner]
  'update:activeRound': [index: number]
}>()

const { t } = useI18n()
const navRef = ref<HTMLElement>()

const playerMap = computed(() => new Map(props.players.map(player => [player.id, player])))
const metrics = computed(() => props.plan.metrics)
const roundsCount = computed(() => props.plan.rounds.length)
const benchSize = computed(() => props.players.length - props.teamSize * 2)
const activeIndex = computed(() =>
  Math.min(Math.max(props.activeRound, 0), Math.max(0, roundsCount.value - 1)),
)
const activeLineup = computed<Lineup>(
  () => props.plan.rounds[activeIndex.value] ?? { blue: [], orange: [], bench: [] },
)
const activeWinner = computed(() => props.winners[activeIndex.value] ?? null)
const activeKey = computed(() => `${props.seed}-${activeIndex.value}`)
const modeLabel = computed(() => t('common.matchup', { size: props.teamSize }))

const playedCounts = computed(() => metrics.value.playerStats.map(stat => stat.played))
const benchCounts = computed(() => metrics.value.playerStats.map(stat => stat.benched))
const playedMin = computed(() => Math.min(...playedCounts.value))
const playedMax = computed(() => Math.max(...playedCounts.value))
const benchMin = computed(() => Math.min(...benchCounts.value))
const benchMax = computed(() => Math.max(...benchCounts.value))

const playedValue = computed(() =>
  playedMin.value === playedMax.value ? `${playedMin.value}×` : `${playedMin.value}–${playedMax.value}×`,
)

const benchValue = computed(() => {
  if (benchSize.value === 0) return '–'
  return benchMin.value === benchMax.value
    ? `${benchMin.value}×`
    : `${benchMin.value}–${benchMax.value}×`
})

const decidedCount = computed(
  () => props.plan.rounds.filter((_, index) => Boolean(props.winners[index])).length,
)
const blueWins = computed(
  () => props.winners.slice(0, roundsCount.value).filter(winner => winner === 'blue').length,
)
const orangeWins = computed(
  () => props.winners.slice(0, roundsCount.value).filter(winner => winner === 'orange').length,
)

const subtitle = computed(() =>
  [
    modeLabel.value,
    t('common.playerCount', { count: props.players.length }, props.players.length),
    benchSize.value > 0
      ? t('common.benchCount', { count: benchSize.value }, benchSize.value)
      : t('common.allPlayShort'),
  ].join(' · '),
)

const badges = computed(() => {
  const items: string[] = []
  if (benchSize.value > 0 && metrics.value.playedSpread <= 1) items.push(t('plan.badgeEqual'))
  if (benchSize.value > 0 && metrics.value.benchSpread <= 1) items.push(t('plan.badgeBench'))
  if (metrics.value.partnerPairsUsed === metrics.value.partnerPairsPossible) {
    items.push(t('plan.badgePairs'))
  }
  if (benchSize.value === 0) items.push(t('plan.badgeAllPlay'))
  return items
})

const resultsSub = computed(() =>
  decidedCount.value === 0
    ? t('plan.metricResultsOpen')
    : t('plan.metricResultsSplit', { blue: blueWins.value, orange: orangeWins.value }),
)

watch(
  activeIndex,
  async () => {
    await nextTick()
    const nav = navRef.value
    const chip = nav?.querySelectorAll<HTMLElement>('.round-chip')[activeIndex.value]
    if (!nav || !chip) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const navRect = nav.getBoundingClientRect()
    const chipRect = chip.getBoundingClientRect()
    nav.scrollTo({
      left:
        nav.scrollLeft +
        (chipRect.left - navRect.left) -
        (nav.clientWidth - chip.clientWidth) / 2,
      behavior: reduced ? 'auto' : 'smooth',
    })
  },
  { immediate: true },
)

function roundChipLabel(index: number): string {
  const base = t('common.roundOf', { current: index + 1, total: roundsCount.value })
  const winner = props.winners[index]
  if (!winner) return base
  return `${base} – ${winner === 'blue' ? t('team.blue') : t('team.orange')}`
}

function goTo(index: number): void {
  if (index < 0 || index >= roundsCount.value) return
  emit('update:activeRound', index)
}

function previousRound(): void {
  goTo(activeIndex.value - 1)
}

function nextRound(): void {
  goTo(activeIndex.value + 1)
}

function onSetWinner(winner: Winner): void {
  emit('setWinner', activeIndex.value, winner)
}

function onStageKeydown(event: KeyboardEvent): void {
  if (event.target !== event.currentTarget) return
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    previousRound()
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    nextRound()
  }
}
</script>

<template>
  <div class="plan-view">
    <section class="panel panel--dark plan-hero" aria-labelledby="plan-title">
      <div class="plan-hero__head">
        <div>
          <p class="plan-kicker">{{ t('plan.kicker') }}</p>
          <h2 id="plan-title" class="plan-title" tabindex="-1">{{ t('plan.title') }}</h2>
          <p class="plan-subtitle">{{ subtitle }}</p>
        </div>
        <div class="plan-meta" :aria-label="t('plan.kicker')">
          <span class="pill pill--dark pill--mono">
            {{ t('common.roundCount', { count: roundsCount }, roundsCount) }}
          </span>
          <span class="pill pill--dark pill--mono">{{ props.teamSize }}v{{ props.teamSize }}</span>
          <span class="pill pill--dark">
            {{ t('common.playerCount', { count: props.players.length }, props.players.length) }}
          </span>
        </div>
      </div>

      <div v-if="badges.length > 0" class="plan-badges">
        <span v-for="badge in badges" :key="badge" class="badge">
          <AppIcon name="check" :size="11" />
          {{ badge }}
        </span>
      </div>

      <div class="plan-actions">
        <button type="button" class="btn btn--lime btn--sm" @click="emit('regenerate')">
          <AppIcon name="shuffle" :size="15" />
          {{ t('plan.shuffle') }}
        </button>
        <CopyButton
          :text="props.shareUrl"
          :label="t('plan.copyLink')"
          :success-label="t('plan.copyLinkSuccess')"
          icon="link"
          tone="dark"
          small
        />
        <CopyButton
          :text="props.planText"
          :label="t('plan.copyText')"
          :success-label="t('plan.copyTextSuccess')"
          icon="copy"
          tone="dark"
          small
        />
      </div>
    </section>

    <section class="rounds-section" aria-labelledby="rounds-title">
      <div class="section-head">
        <div>
          <p class="kicker">{{ t('plan.roundsKicker') }}</p>
          <h3 id="rounds-title">{{ t('plan.roundsTitle') }}</h3>
        </div>
        <p class="section-note">{{ t('plan.roundsNote') }}</p>
      </div>

      <nav :aria-label="t('plan.roundNav')">
        <ol ref="navRef" class="round-nav">
          <li v-for="(_, index) in props.plan.rounds" :key="index">
            <button
              type="button"
              class="round-chip"
              :class="{
                'is-active': index === activeIndex,
                'is-decided': Boolean(props.winners[index]),
              }"
              :aria-current="index === activeIndex ? 'step' : undefined"
              :aria-label="roundChipLabel(index)"
              @click="goTo(index)"
            >
              <span>{{ index + 1 }}</span>
              <AppIcon v-if="props.winners[index]" name="check" :size="9" />
            </button>
          </li>
        </ol>
      </nav>

      <div
        class="round-stage"
        tabindex="0"
        role="group"
        :aria-label="t('plan.roundNav')"
        @keydown="onStageKeydown"
      >
        <button
          type="button"
          class="icon-btn round-arrow round-arrow--prev"
          :disabled="activeIndex === 0"
          :aria-label="t('a11y.previousRound')"
          @click="previousRound"
        >
          <AppIcon name="chevronLeft" :size="15" />
        </button>

        <Transition name="round-fade" mode="out-in">
          <div :key="activeKey" class="round-slide">
            <RoundCard
              :lineup="activeLineup"
              :index="activeIndex"
              :total-rounds="roundsCount"
              :team-size="props.teamSize"
              :player-map="playerMap"
              :winner="activeWinner"
              @set-winner="onSetWinner"
            />
          </div>
        </Transition>

        <button
          type="button"
          class="icon-btn round-arrow round-arrow--next"
          :disabled="activeIndex === roundsCount - 1"
          :aria-label="t('a11y.nextRound')"
          @click="nextRound"
        >
          <AppIcon name="chevronRight" :size="15" />
        </button>
      </div>

      <p class="round-progress">
        <strong>{{ t('round.current', { current: activeIndex + 1, total: roundsCount }) }}</strong>
        <span aria-hidden="true">·</span>
        <span>{{ t('plan.metricResultsProgress', { decided: decidedCount, total: roundsCount }) }}</span>
      </p>
      <p class="sr-only" aria-live="polite">
        {{ t('round.current', { current: activeIndex + 1, total: roundsCount }) }}
      </p>
    </section>

    <section class="metric-grid" :aria-label="t('plan.title')">
      <article class="panel panel--tight metric metric--blue">
        <div class="metric__top">
          <span class="metric__label">{{ t('plan.metricPlay') }}</span>
          <AppIcon name="users" :size="16" />
        </div>
        <strong class="metric__value">{{ playedValue }}</strong>
        <p class="metric__sub">
          {{
            metrics.playedSpread <= 1
              ? t('plan.metricPlayEqual')
              : t('plan.metricPlaySpread', { count: metrics.playedSpread })
          }}
        </p>
      </article>

      <article class="panel panel--tight metric metric--violet">
        <div class="metric__top">
          <span class="metric__label">{{ t('plan.metricBench') }}</span>
          <AppIcon name="chair" :size="16" />
        </div>
        <strong class="metric__value">{{ benchValue }}</strong>
        <p class="metric__sub">
          {{
            benchSize === 0
              ? t('plan.metricBenchNone')
              : metrics.benchSpread <= 1
                ? t('plan.metricBenchFair')
                : t('plan.metricBenchSpread', { count: metrics.benchSpread })
          }}
        </p>
      </article>

      <article class="panel panel--tight metric metric--orange">
        <div class="metric__top">
          <span class="metric__label">{{ t('plan.metricPairs') }}</span>
          <AppIcon name="handshake" :size="16" />
        </div>
        <strong class="metric__value">{{ metrics.partnerPairsUsed }}</strong>
        <p class="metric__sub">
          {{
            metrics.partnerPairsUsed === metrics.partnerPairsPossible
              ? t('plan.metricPairsAll', { count: metrics.partnerPairsPossible })
              : t('plan.metricPairsSome', {
                  used: metrics.partnerPairsUsed,
                  total: metrics.partnerPairsPossible,
                })
          }}
        </p>
      </article>

      <article class="panel panel--tight metric metric--green">
        <div class="metric__top">
          <span class="metric__label">{{ t('plan.metricResults') }}</span>
          <AppIcon name="flagCheckered" :size="16" />
        </div>
        <strong class="metric__value">{{ decidedCount }}/{{ roundsCount }}</strong>
        <p class="metric__sub">{{ resultsSub }}</p>
      </article>
    </section>

    <PlayerStats :plan="props.plan" :players="props.players" :winners="props.winners" />

    <section class="panel panel--lime share-panel" aria-labelledby="share-title">
      <div class="share-mark" aria-hidden="true">
        <AppIcon name="link" :size="20" />
      </div>
      <div class="share-copy">
        <p class="kicker">{{ t('plan.shareKicker') }}</p>
        <h3 id="share-title">{{ t('plan.shareTitle') }}</h3>
        <p>{{ t('plan.shareText') }}</p>
      </div>
      <div class="share-actions">
        <CopyButton
          :text="props.shareUrl"
          :label="t('plan.copyLink')"
          :success-label="t('plan.copyLinkSuccess')"
          icon="link"
          tone="primary"
        />
        <CopyButton
          :text="props.planText"
          :label="t('plan.copyText')"
          :success-label="t('plan.copyTextSuccess')"
          icon="copy"
        />
      </div>
    </section>
  </div>
</template>
