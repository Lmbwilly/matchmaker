<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import { TEAM_SIZES, type TeamSize } from '@/lib/matchmaker'

const props = defineProps<{
  modelValue: TeamSize
}>()

const emit = defineEmits<{
  'update:modelValue': [value: TeamSize]
}>()

const { t } = useI18n()

function select(value: TeamSize): void {
  emit('update:modelValue', value)
}
</script>

<template>
  <fieldset class="field-group">
    <legend class="field-label">{{ t('setup.format') }}</legend>
    <div class="mode-grid">
      <label
        v-for="size in TEAM_SIZES"
        :key="size"
        class="mode-option"
        :class="{ 'is-active': props.modelValue === size }"
      >
        <input
          class="sr-only"
          type="radio"
          name="team-size"
          :value="size"
          :checked="props.modelValue === size"
          @change="select(size)"
        />
        <span class="mode-option__top">
          <span class="mode-option__value">{{ size }}<span>v</span>{{ size }}</span>
          <AppIcon class="mode-option__check" name="check" :size="11" />
        </span>
        <span class="mode-option__label">{{ t('common.matchup', { size }) }}</span>
        <span class="mode-option__meta">{{ t('setup.minPlayers', { count: size * 2 }) }}</span>
      </label>
    </div>
  </fieldset>
</template>
