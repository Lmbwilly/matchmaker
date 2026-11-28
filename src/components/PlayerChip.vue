<script setup lang="ts">
import { computed } from 'vue'

import { playerColor, playerInitials } from '@/lib/colors'
import type { Player } from '@/types'

const props = withDefaults(
  defineProps<{
    player: Player
    compact?: boolean
  }>(),
  {
    compact: false,
  },
)

const color = computed(() => playerColor(props.player.name))
const initials = computed(() => playerInitials(props.player.name))
</script>

<template>
  <span
    class="player-chip"
    :class="{ 'player-chip--compact': props.compact }"
    :style="{ '--player-color': color }"
  >
    <span class="avatar" aria-hidden="true">{{ initials }}</span>
    <span>{{ props.player.name }}</span>
  </span>
</template>
