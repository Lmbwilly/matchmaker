<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import { playerColor, playerInitials } from '@/lib/colors'
import type { Player } from '@/types'

const props = defineProps<{
  players: Player[]
  invalidIds: ReadonlySet<string>
  errorId?: string
}>()

const emit = defineEmits<{
  rename: [id: string, name: string]
  remove: [id: string]
}>()

const { t } = useI18n()

function onRename(event: Event, id: string): void {
  const target = event.target as HTMLInputElement
  emit('rename', id, target.value)
}

function onNameKeydown(event: KeyboardEvent): void {
  if (event.isComposing) return
  if (event.key === 'Enter') event.preventDefault()
}
</script>

<template>
  <div class="player-list">
    <ul v-if="props.players.length > 0" class="stack stack--sm">
      <li v-for="(player, index) in props.players" :key="player.id" class="player-row">
        <span
          class="avatar"
          :style="{ '--player-color': playerColor(player.name) }"
          aria-hidden="true"
        >
          {{ playerInitials(player.name) }}
        </span>

        <label class="sr-only" :for="`player-name-${player.id}`">
          {{ t('setup.playerName', { number: index + 1 }) }}
        </label>
        <input
          :id="`player-name-${player.id}`"
          class="name-input"
          type="text"
          :value="player.name"
          maxlength="40"
          autocomplete="off"
          autocapitalize="words"
          spellcheck="false"
          :aria-invalid="props.invalidIds.has(player.id) ? 'true' : undefined"
          :aria-describedby="
            props.invalidIds.has(player.id) && props.errorId ? props.errorId : undefined
          "
          @input="onRename($event, player.id)"
          @keydown="onNameKeydown"
        />

        <button
          type="button"
          class="icon-btn icon-btn--danger"
          :aria-label="
            t('setup.removePlayer', {
              name: player.name || t('common.players'),
            })
          "
          @click="emit('remove', player.id)"
        >
          <AppIcon name="trash" :size="15" />
        </button>
      </li>
    </ul>

    <div v-else class="empty-state">
      <span class="empty-state__icon" aria-hidden="true">
        <AppIcon name="users" :size="18" />
      </span>
      <p>{{ t('setup.emptyPlayers') }}</p>
    </div>
  </div>
</template>
