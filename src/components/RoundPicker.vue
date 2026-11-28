<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import { MAX_ROUNDS, recommendedRounds } from '@/lib/matchmaker'

const props = defineProps<{
  modelValue: number
  playerCount: number
  benchSize: number
  teamSize: number
}>()

const emit = defineEmits<{
  'update:modelValue': [value: number]
}>()

const { t } = useI18n()

const recommended = computed(() => recommendedRounds(props.playerCount))
const mode = computed(() => t('common.matchup', { size: props.teamSize }))

const hint = computed(() => {
  if (props.playerCount === 0) return t('setup.roundsEmpty')
  if (props.playerCount < props.teamSize * 2) {
    const missing = props.teamSize * 2 - props.playerCount
    return t('setup.shortage', { count: missing, mode: mode.value }, missing)
  }
  if (props.benchSize === 0) return t('setup.roundsAllPlay')
  return props.benchSize === 1
    ? t('setup.benchOne')
    : t('setup.benchMany', { count: props.benchSize })
})

function setRounds(value: number): void {
  const next = Math.min(MAX_ROUNDS, Math.max(1, Math.round(value)))
  emit('update:modelValue', next)
}

function onRange(event: Event): void {
  setRounds(Number((event.target as HTMLInputElement).value))
}
</script>

<template>
  <fieldset class="field-group">
    <legend class="sr-only">{{ t('setup.roundsLabel') }}</legend>
    <div class="round-head">
      <span class="field-label">{{ t('setup.roundsLabel') }}</span>
      <output class="round-value" for="round-range">
        {{ props.modelValue }}
        <span>{{ t('common.rounds', { count: props.modelValue }, props.modelValue) }}</span>
      </output>
    </div>

    <div class="round-controls">
      <button
        type="button"
        class="round-step"
        :aria-label="t('setup.lessRounds')"
        :disabled="props.modelValue <= 1"
        @click="setRounds(props.modelValue - 1)"
      >
        <AppIcon name="minus" :size="14" />
      </button>

      <input
        id="round-range"
        class="round-range"
        type="range"
        min="1"
        :max="MAX_ROUNDS"
        step="1"
        :value="props.modelValue"
        :aria-label="t('setup.roundsLabel')"
        :aria-valuetext="
          t('common.roundCount', { count: props.modelValue }, props.modelValue)
        "
        @input="onRange"
      />

      <button
        type="button"
        class="round-step"
        :aria-label="t('setup.moreRounds')"
        :disabled="props.modelValue >= MAX_ROUNDS"
        @click="setRounds(props.modelValue + 1)"
      >
        <AppIcon name="plus" :size="14" />
      </button>
    </div>

    <div class="round-meta">
      <p class="hint">{{ hint }}</p>
      <button
        v-if="props.playerCount > 0 && recommended !== props.modelValue"
        type="button"
        class="round-recommend"
        @click="setRounds(recommended)"
      >
        {{ t('common.roundCount', { count: recommended }, recommended) }}
      </button>
    </div>

    <p
      v-if="props.benchSize > 0 && props.playerCount >= props.teamSize * 2"
      class="callout callout--tip round-tip"
    >
      <AppIcon name="magic" :size="13" />
      <span>{{ t('setup.roundsTip', { count: recommended }) }}</span>
    </p>
  </fieldset>
</template>
