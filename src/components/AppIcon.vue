<script setup lang="ts">
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

import { icons, type IconName } from '@/lib/icons'

withDefaults(
  defineProps<{
    name: IconName
    size?: number
  }>(),
  {
    size: 16,
  },
)
</script>

<template>
  <FontAwesomeIcon
    :icon="icons[name]"
    :style="{ fontSize: `${size}px` }"
    fixed-width
    aria-hidden="true"
  />
</template>
