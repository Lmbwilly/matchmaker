<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/components/AppIcon.vue'
import LanguageSwitch from '@/components/LanguageSwitch.vue'
import ModePicker from '@/components/ModePicker.vue'
import PlayerChip from '@/components/PlayerChip.vue'
import PlayerList from '@/components/PlayerList.vue'
import PlanView from '@/components/PlanView.vue'
import RoundPicker from '@/components/RoundPicker.vue'
import { LOCALE_STORAGE_KEY, type Locale } from '@/i18n'
import {
  generatePlan,
  makeSeed,
  MAX_PLAYERS,
  recommendedRounds,
  type Plan,
  type TeamSize,
} from '@/lib/matchmaker'
import {
  buildPlanText,
  buildShareUrl,
  decodeSharedState,
  encodeSharedState,
  type PlanTextLabels,
  type SharedState,
} from '@/lib/share'
import type { Player, Winner } from '@/types'

const { t, locale } = useI18n()

const initialParam = new URLSearchParams(window.location.search).get('p')
const initialShared = decodeSharedState(initialParam)

let playerCounter = 0

function createPlayer(name: string): Player {
  playerCounter += 1
  return { id: `p${playerCounter}`, name }
}

const players = ref<Player[]>(
  initialShared ? initialShared.players.map(name => createPlayer(name)) : [],
)
const teamSize = ref<TeamSize>(initialShared?.teamSize ?? 2)
const rounds = ref(initialShared?.rounds ?? 5)
const seed = ref<number | null>(initialShared?.seed ?? null)
const winners = ref<Winner[]>(
  initialShared ? normalizeWinners(initialShared.winners, initialShared.rounds) : [],
)
const activeRound = ref(initialShared?.activeRound ?? 0)
const roundsTouched = ref(Boolean(initialShared))
const restoredPlan = ref(
  Boolean(
    initialShared &&
      initialShared.seed !== undefined &&
      initialShared.players.length >= initialShared.teamSize * 2 &&
      initialShared.players.length <= MAX_PLAYERS,
  ),
)

let initialNotice: 'settings' | 'invalid' | null = null
if (initialParam) {
  initialNotice = initialShared ? (initialShared.seed === undefined ? 'settings' : null) : 'invalid'
}
const linkNotice = ref(initialNotice)

const draftName = ref('')
const draftInput = ref<HTMLInputElement>()
const addError = ref('')
const formError = ref('')
const errorRef = ref<HTMLElement>()
const planSection = ref<HTMLElement>()
const liveMessage = ref('')

const currentLocale = computed<Locale>(() => (locale.value === 'en' ? 'en' : 'de'))
const modeLabel = computed(() => t('common.matchup', { size: teamSize.value }))
const minPlayers = computed(() => teamSize.value * 2)
const benchSize = computed(() => Math.max(0, players.value.length - minPlayers.value))
const shortage = computed(() => Math.max(0, minPlayers.value - players.value.length))

const invalidIds = computed(() => {
  const counts = new Map<string, number>()
  for (const player of players.value) {
    const key = normalizeName(player.name)
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const invalid = new Set<string>()
  for (const player of players.value) {
    const key = normalizeName(player.name)
    if (!key || (counts.get(key) ?? 0) > 1) invalid.add(player.id)
  }
  return invalid
})

const firstDuplicateName = computed(() => {
  const seen = new Set<string>()
  for (const player of players.value) {
    const key = normalizeName(player.name)
    if (!key) continue
    if (seen.has(key)) return player.name.trim()
    seen.add(key)
  }
  return ''
})

const playerNames = computed(
  () => new Map(players.value.map(player => [player.id, player.name.trim() || '?'])),
)

const plan = computed<Plan | null>(() => {
  if (seed.value === null || players.value.length < minPlayers.value) return null
  try {
    return generatePlan(
      players.value.map(player => player.id),
      teamSize.value,
      rounds.value,
      seed.value,
    )
  } catch {
    return null
  }
})

const planKey = computed(
  () =>
    `${plan.value?.seed ?? 'none'}|${teamSize.value}|${rounds.value}|${players.value
      .map(player => player.id)
      .join(',')}`,
)

const shareState = computed<SharedState>(() => ({
  players: players.value.map(player => player.name.trim() || '?'),
  teamSize: teamSize.value,
  rounds: rounds.value,
  seed: plan.value ? (seed.value ?? undefined) : undefined,
  winners: plan.value ? normalizeWinners(winners.value, plan.value.rounds.length) : [],
  activeRound: plan.value ? Math.min(activeRound.value, plan.value.rounds.length - 1) : 0,
}))

const shareUrl = computed(() =>
  buildShareUrl(shareState.value, window.location.href, currentLocale.value),
)

const planText = computed(() => {
  if (!plan.value) return ''

  const roundsLabel = t(
    'common.roundCount',
    { count: plan.value.rounds.length },
    plan.value.rounds.length,
  )
  const labels: PlanTextLabels = {
    heading: `matchmaker · ${modeLabel.value} · ${roundsLabel}`,
    round: round => t('planText.round', { round }),
    teamBlue: t('planText.teamBlue'),
    teamOrange: t('planText.teamOrange'),
    bench: t('planText.bench'),
    allPlay: t('planText.allPlay'),
    winner: t('planText.winner'),
  }

  return buildPlanText({
    plan: plan.value,
    names: playerNames.value,
    shareUrl: shareUrl.value,
    winners: winners.value,
    labels,
  })
})

const demoBlue = [
  { id: 'demo-lena', name: 'Lena' },
  { id: 'demo-jonas', name: 'Jonas' },
]
const demoOrange = [
  { id: 'demo-mia', name: 'Mia' },
  { id: 'demo-finn', name: 'Finn' },
]
const demoBench = { id: 'demo-noah', name: 'Noah' }

watch(
  () => players.value.length,
  count => {
    if (!roundsTouched.value) rounds.value = recommendedRounds(count)
  },
)

watch(
  [players, teamSize, rounds],
  () => {
    if (formError.value) formError.value = ''
  },
  { deep: true },
)

watch(planKey, () => {
  winners.value = []
  activeRound.value = 0
})

let urlTimer: ReturnType<typeof setTimeout> | undefined

watch(
  [players, teamSize, rounds, seed, winners, activeRound, currentLocale],
  () => {
    if (urlTimer) clearTimeout(urlTimer)
    urlTimer = setTimeout(updateUrl, 400)
  },
  { deep: true },
)

watch(
  currentLocale,
  value => {
    document.documentElement.lang = value
    document.title = t('meta.title')
    setMeta('name', 'description', t('meta.description'))
    setMeta('property', 'og:title', t('meta.title'))
    setMeta('property', 'og:description', t('meta.description'))
    setMeta('property', 'og:locale', value === 'de' ? 'de_DE' : 'en_US')
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, value)
    } catch {
      // localStorage can be unavailable in strict privacy modes.
    }
  },
  { immediate: true },
)

onMounted(() => {
  if (restoredPlan.value) {
    nextTick(() => {
      scrollToPlan(false)
      announce(t('announce.sharedPlan'))
    })
  }
})

onBeforeUnmount(() => {
  if (urlTimer) clearTimeout(urlTimer)
})

function normalizeName(name: string): string {
  return name.trim().toLocaleLowerCase(currentLocale.value)
}

function normalizeWinners(source: readonly Winner[] | undefined, length: number): Winner[] {
  return Array.from({ length }, (_, index) => source?.[index] ?? null)
}

function setMeta(attribute: 'name' | 'property', key: string, content: string): void {
  document.querySelector(`meta[${attribute}="${key}"]`)?.setAttribute('content', content)
}

function addPlayer(): void {
  const name = draftName.value.trim().replace(/\s+/g, ' ')
  if (!name) {
    addError.value = t('errors.nameRequired')
    draftInput.value?.focus()
    return
  }
  if (players.value.length >= MAX_PLAYERS) {
    addError.value = t('errors.maxPlayers', { max: MAX_PLAYERS })
    return
  }
  if (players.value.some(player => normalizeName(player.name) === normalizeName(name))) {
    addError.value = t('errors.duplicateAdd', { name })
    draftInput.value?.focus()
    return
  }

  players.value.push(createPlayer(name))
  draftName.value = ''
  addError.value = ''
  nextTick(() => draftInput.value?.focus())
}

function onDraftKeydown(event: KeyboardEvent): void {
  if (event.isComposing) return
  if (event.key === 'Enter') {
    event.preventDefault()
    addPlayer()
  }
}

function renamePlayer(id: string, name: string): void {
  const player = players.value.find(item => item.id === id)
  if (player) player.name = name
}

function removePlayer(id: string): void {
  players.value = players.value.filter(player => player.id !== id)
  addError.value = ''
}

function setTeamSize(value: TeamSize): void {
  teamSize.value = value
}

function setRounds(value: number): void {
  rounds.value = value
  roundsTouched.value = true
}

function setActiveRound(index: number): void {
  if (!plan.value) return
  activeRound.value = Math.min(Math.max(index, 0), plan.value.rounds.length - 1)
}

function setWinner(index: number, winner: Winner): void {
  if (!plan.value || index < 0 || index >= plan.value.rounds.length) return

  const next = normalizeWinners(winners.value, plan.value.rounds.length)
  next[index] = winner
  winners.value = next

  if (winner) {
    const team = winner === 'blue' ? t('team.blue') : t('team.orange')
    announce(t('announce.winner', { round: index + 1, team }))
  } else {
    announce(t('announce.winnerCleared', { round: index + 1 }))
  }
}

function loadExample(): void {
  players.value = ['Lena', 'Jonas', 'Mia', 'Finn', 'Noah'].map(name => createPlayer(name))
  teamSize.value = 2
  rounds.value = 5
  roundsTouched.value = true
  seed.value = makeSeed()
  winners.value = []
  activeRound.value = 0
  addError.value = ''
  formError.value = ''
  announce(t('announce.example'))
  void scrollToPlan(true)
}

async function onGenerate(): Promise<void> {
  if (!validate()) return

  seed.value = makeSeed()
  winners.value = []
  activeRound.value = 0
  formError.value = ''
  announce(t('announce.planCreated'))
  await scrollToPlan(true)
}

function validate(): boolean {
  if (players.value.length < minPlayers.value) {
    const missing = minPlayers.value - players.value.length
    const missingText =
      missing === 1 ? t('errors.missingOne') : t('errors.missingMany', { count: missing })
    return fail(
      `${t('errors.tooFew', { mode: modeLabel.value, min: minPlayers.value })} ${missingText}`,
    )
  }
  if (players.value.length > MAX_PLAYERS) {
    return fail(t('errors.tooMany', { max: MAX_PLAYERS }))
  }
  if (invalidIds.value.size > 0) {
    return fail(
      firstDuplicateName.value
        ? t('errors.duplicate', { name: firstDuplicateName.value })
        : t('errors.emptyNames'),
    )
  }
  return true
}

function fail(message: string): false {
  formError.value = message
  nextTick(() => errorRef.value?.focus())
  return false
}

function regenerate(): void {
  if (!plan.value) return
  seed.value = makeSeed()
  winners.value = []
  activeRound.value = 0
  announce(t('announce.regenerated'))
}

let lastAnnouncement = ''

function announce(message: string): void {
  liveMessage.value = message === lastAnnouncement ? `${message}\u00a0` : message
  lastAnnouncement = message
}

async function scrollToPlan(smooth: boolean): Promise<void> {
  await nextTick()
  if (!planSection.value) return

  const root = document.documentElement
  const previousBehavior = root.style.scrollBehavior
  const useSmooth = smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  root.style.scrollBehavior = useSmooth ? 'smooth' : 'auto'
  planSection.value.scrollIntoView({ behavior: useSmooth ? 'smooth' : 'auto', block: 'start' })
  document.getElementById('plan-title')?.focus({ preventScroll: true })

  if (!useSmooth) {
    requestAnimationFrame(() => {
      root.style.scrollBehavior = previousBehavior
    })
  }
}

function updateUrl(): void {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('lang', currentLocale.value)
  if (players.value.length > 0) {
    url.searchParams.set('p', encodeSharedState(shareState.value))
  }
  window.history.replaceState(null, '', url)
}
</script>

<template>
  <a class="skip-link" href="#setup">{{ t('a11y.skip') }}</a>

  <header class="site-header">
    <div class="container header-bar">
      <a class="brand" href="#" :aria-label="t('header.home')">
        <span class="brand__mark" aria-hidden="true">
          <svg viewBox="0 0 40 40" fill="none">
            <rect x="1" y="1" width="38" height="38" rx="12" fill="currentColor" />
            <circle cx="16" cy="20" r="7.2" fill="var(--blue)" />
            <circle cx="25" cy="20" r="7.2" fill="var(--orange)" fill-opacity="0.9" />
            <circle cx="20.5" cy="20" r="2.2" fill="var(--surface)" />
          </svg>
        </span>
        <span class="brand__word">matchmaker<span>.</span></span>
      </a>

      <div class="header-tools">
        <LanguageSwitch />
        <a class="btn btn--primary btn--sm" href="#setup">{{ t('header.cta') }}</a>
      </div>
    </div>
  </header>

  <main>
    <div v-if="linkNotice" class="container">
      <div class="notice" :class="{ 'notice--warn': linkNotice === 'invalid' }">
        <AppIcon :name="linkNotice === 'invalid' ? 'alert' : 'info'" :size="17" />
        <p v-if="linkNotice === 'settings'" role="status">{{ t('notice.settings') }}</p>
        <p v-else role="alert">{{ t('notice.invalid') }}</p>
        <button
          type="button"
          class="icon-btn"
          :aria-label="t('a11y.dismiss')"
          @click="linkNotice = null"
        >
          <AppIcon name="close" :size="14" />
        </button>
      </div>
    </div>

    <section class="hero container" aria-labelledby="hero-title">
      <div class="hero-copy">
        <p class="eyebrow"><i aria-hidden="true"></i> {{ t('hero.eyebrow') }}</p>
        <h1 id="hero-title" class="hero-title">
          {{ t('hero.titleStart') }}
          <span class="hero-mark">{{ t('hero.titleAccent') }}</span>
        </h1>
        <p class="lead">{{ t('hero.lead') }}</p>

        <ul class="facts">
          <li class="fact"><AppIcon name="check" :size="13" /> {{ t('hero.factBench') }}</li>
          <li class="fact"><AppIcon name="check" :size="13" /> {{ t('hero.factPartners') }}</li>
          <li class="fact"><AppIcon name="check" :size="13" /> {{ t('hero.factLink') }}</li>
        </ul>

        <div class="hero-actions">
          <a class="btn btn--primary" href="#setup">
            {{ t('hero.cta') }}
            <AppIcon name="arrowRight" :size="16" />
          </a>
          <span>{{ t('hero.ctaNote') }}</span>
        </div>
      </div>

      <div class="hero-demo" aria-hidden="true">
        <div class="demo-back"></div>
        <div class="panel match-card demo-card">
          <div class="match-card__head">
            <div class="round-heading">
              <span>{{ t('round.label') }}</span>
              <strong>1</strong>
            </div>
            <span class="pill pill--mono">2v2</span>
          </div>

          <div class="match">
            <div class="team team--blue">
              <div class="team__title"><i></i>{{ t('team.blue') }}</div>
              <div class="team__players">
                <PlayerChip v-for="player in demoBlue" :key="player.id" :player="player" compact />
              </div>
            </div>

            <div class="vs">{{ t('common.vs') }}</div>

            <div class="team team--orange">
              <div class="team__title"><i></i>{{ t('team.orange') }}</div>
              <div class="team__players">
                <PlayerChip
                  v-for="player in demoOrange"
                  :key="player.id"
                  :player="player"
                  compact
                />
              </div>
            </div>
          </div>

          <div class="bench">
            <span class="bench__label">
              <AppIcon name="chair" :size="12" />
              {{ t('team.benchOne') }}
            </span>
            <PlayerChip :player="demoBench" compact />
          </div>
        </div>
        <div class="demo-sticker">
          <strong>{{ t('hero.stickerTop') }}</strong>
          <span>{{ t('hero.stickerBottom') }}</span>
        </div>
      </div>
    </section>

    <section
      id="setup"
      class="setup container"
      aria-labelledby="setup-title"
      tabindex="-1"
    >
      <div class="section-head">
        <div>
          <p class="kicker">{{ t('setup.kicker') }}</p>
          <h2 id="setup-title">{{ t('setup.title') }}</h2>
        </div>
        <p class="section-note">{{ t('setup.note') }}</p>
      </div>

      <form class="panel setup-card" novalidate @submit.prevent="onGenerate">
        <div class="setup-main">
          <div class="setup-step">
            <div class="step-title"><span class="step-number">01</span> {{ t('setup.stepPlayers') }}</div>

            <div class="add-player">
              <label class="sr-only" for="new-player">
                {{ t('setup.playerName', { number: players.length + 1 }) }}
              </label>
              <input
                id="new-player"
                ref="draftInput"
                v-model="draftName"
                class="input"
                type="text"
                maxlength="40"
                autocomplete="off"
                autocapitalize="words"
                spellcheck="false"
                enterkeyhint="done"
                :placeholder="t('setup.playerPlaceholder')"
                :aria-describedby="addError ? 'add-player-error' : undefined"
                :aria-invalid="addError ? 'true' : undefined"
                @input="addError = ''"
                @keydown="onDraftKeydown"
              />
              <button type="button" class="btn btn--primary" @click="addPlayer">
                <AppIcon name="plus" :size="15" />
                {{ t('setup.addPlayer') }}
              </button>
            </div>

            <p v-if="addError" id="add-player-error" class="inline-error" role="alert">
              {{ addError }}
            </p>

            <div class="player-meta">
              <span>{{ t('setup.playerCount', { count: players.length, max: MAX_PLAYERS }) }}</span>
              <button
                v-if="players.length === 0"
                type="button"
                class="text-btn"
                @click="loadExample"
              >
                {{ t('setup.examplePlayers') }}
              </button>
            </div>

            <PlayerList
              :players="players"
              :invalid-ids="invalidIds"
              :error-id="formError ? 'player-error' : undefined"
              @rename="renamePlayer"
              @remove="removePlayer"
            />

            <p class="callout callout--tip setup-tip">
              <AppIcon name="info" :size="15" />
              <span>{{ t('setup.tip') }}</span>
            </p>
          </div>
        </div>

        <div class="setup-side">
          <div class="setup-step">
            <div class="step-title"><span class="step-number">02</span> {{ t('setup.stepMode') }}</div>
            <ModePicker :model-value="teamSize" @update:model-value="setTeamSize" />

            <p class="callout" :class="{ 'callout--warn': shortage > 0 }">
              <AppIcon :name="shortage > 0 ? 'alert' : 'users'" :size="14" />
              <span v-if="shortage > 0">
                {{ t('setup.shortage', { count: shortage, mode: modeLabel }, shortage) }}
              </span>
              <span v-else-if="benchSize > 0">
                {{ t('setup.benchInfo', { playing: minPlayers, bench: benchSize }) }}
              </span>
              <span v-else>{{ t('setup.allPlay', { count: players.length }) }}</span>
            </p>
          </div>

          <div class="setup-step">
            <div class="step-title"><span class="step-number">03</span> {{ t('setup.stepRounds') }}</div>
            <RoundPicker
              :model-value="rounds"
              :player-count="players.length"
              :bench-size="benchSize"
              :team-size="teamSize"
              @update:model-value="setRounds"
            />
          </div>

          <div class="setup-submit">
            <button type="submit" class="btn btn--accent btn--block">
              <AppIcon name="magic" :size="17" />
              <span>{{ t('setup.generate') }}</span>
              <AppIcon name="arrowRight" :size="17" />
            </button>
            <p>{{ t('setup.generateNote') }}</p>
          </div>
        </div>

        <p
          v-if="formError"
          id="player-error"
          ref="errorRef"
          class="callout callout--error form-error"
          role="alert"
          tabindex="-1"
        >
          <AppIcon name="alert" :size="16" />
          <span>{{ formError }}</span>
        </p>
      </form>
    </section>

    <section
      v-if="plan"
      id="plan"
      ref="planSection"
      class="plan-section container"
      :aria-label="t('plan.title')"
    >
      <PlanView
        :plan="plan"
        :players="players"
        :team-size="teamSize"
        :seed="plan.seed"
        :share-url="shareUrl"
        :plan-text="planText"
        :winners="winners"
        :active-round="activeRound"
        @regenerate="regenerate"
        @set-winner="setWinner"
        @update:active-round="setActiveRound"
      />
    </section>
  </main>

  <footer class="site-footer">
    <div class="container footer-bar">
      <a class="brand brand--small" href="#" :aria-label="t('header.home')">
        <span class="brand__mark" aria-hidden="true">
          <svg viewBox="0 0 40 40" fill="none">
            <rect x="1" y="1" width="38" height="38" rx="12" fill="currentColor" />
            <circle cx="16" cy="20" r="7.2" fill="var(--blue)" />
            <circle cx="25" cy="20" r="7.2" fill="var(--orange)" fill-opacity="0.9" />
            <circle cx="20.5" cy="20" r="2.2" fill="var(--surface)" />
          </svg>
        </span>
        <span class="brand__word">matchmaker<span>.</span></span>
      </a>
      <p>{{ t('footer.tagline') }}</p>
      <p class="footer-meta">{{ t('footer.local') }}</p>
    </div>
  </footer>

  <p class="sr-only" aria-live="polite">{{ liveMessage }}</p>
</template>
