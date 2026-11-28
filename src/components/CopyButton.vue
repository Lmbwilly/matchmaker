<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import type { IconName } from '@/lib/icons'

type Tone = 'default' | 'primary' | 'dark'

const props = withDefaults(
  defineProps<{
    text: string
    label: string
    successLabel?: string
    failLabel?: string
    icon?: 'link' | 'copy'
    tone?: Tone
    small?: boolean
  }>(),
  {
    successLabel: undefined,
    failLabel: undefined,
    icon: 'copy',
    tone: 'default',
    small: false,
  },
)

const { t } = useI18n()
const status = ref<'idle' | 'ok' | 'fail'>('idle')
const announcement = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
let lastAnnounced = ''

const successText = computed(() => props.successLabel || t('copy.copied'))
const failText = computed(() => props.failLabel || t('copy.failed'))

const iconName = computed<IconName>(() => {
  if (status.value === 'ok') return 'check'
  if (status.value === 'fail') return 'alert'
  return props.icon
})

const buttonClasses = computed(() => {
  const classes = ['btn', 'copy-btn']
  if (props.small) classes.push('btn--sm')
  if (props.tone === 'primary') classes.push('btn--primary')
  if (props.tone === 'dark') classes.push('btn--dark')
  return classes
})

async function copy(): Promise<void> {
  const text = props.text
  if (!text) {
    report(false)
    return
  }

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      report(true)
      return
    }
    if (legacyCopy(text)) {
      report(true)
      return
    }
    report(false)
  } catch {
    if (legacyCopy(text)) report(true)
    else report(false)
  }
}

function report(ok: boolean): void {
  if (timer) clearTimeout(timer)
  status.value = ok ? 'ok' : 'fail'

  let text = ok ? successText.value : failText.value
  if (text === lastAnnounced) text += '\u00a0'
  lastAnnounced = text
  announcement.value = text

  timer = setTimeout(() => {
    status.value = 'idle'
    announcement.value = ''
    timer = undefined
  }, 2600)
}

function legacyCopy(text: string): boolean {
  const previousFocus = document.activeElement
  const field = Object.assign(document.createElement('textarea'), { value: text })
  field.setAttribute('readonly', '')
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0'
  document.body.append(field)
  field.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    field.remove()
    if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true })
  }
}

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <span class="copy" :class="{ 'copy--dark': props.tone === 'dark' }">
    <button
      type="button"
      :class="buttonClasses"
      :data-state="status === 'idle' ? undefined : status"
      @click="copy"
    >
      <AppIcon :name="iconName" :size="15" />
      <span>{{ props.label }}</span>
    </button>
    <span class="copy__bubble" role="status">{{ announcement }}</span>
  </span>
</template>
