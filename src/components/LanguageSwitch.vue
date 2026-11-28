<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import type { Locale } from '@/i18n'

const { t, locale } = useI18n()

function setLocale(next: Locale): void {
  locale.value = next
}
</script>

<template>
  <div class="lang-switch" role="group" :aria-label="t('a11y.language')">
    <AppIcon name="globe" :size="12" />
    <button
      type="button"
      lang="de"
      :aria-pressed="locale === 'de'"
      @click="setLocale('de')"
    >
      DE
    </button>
    <button
      type="button"
      lang="en"
      :aria-pressed="locale === 'en'"
      @click="setLocale('en')"
    >
      EN
    </button>
  </div>
</template>
