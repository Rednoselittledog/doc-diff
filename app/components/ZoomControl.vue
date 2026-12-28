<script setup lang="ts">
import { ZoomIn, ZoomOut } from 'lucide-vue-next'

const zoom = defineModel<number>({ required: true })
defineProps<{ label: 'before' | 'after' }>()
const step = (d: number) => { zoom.value = Math.min(3, Math.max(0.3, Math.round((zoom.value + d) * 10) / 10)) }
</script>

<template>
  <ButtonGroup :aria-label="t(`Zoom ${label} document`)">
    <Button variant="outline" size="icon-sm" :aria-label="t('Zoom out')" :disabled="zoom <= 0.3" @click="step(-0.1)">
      <ZoomOut />
    </Button>
    <Tooltip>
      <TooltipTrigger as-child>
        <Button variant="outline" size="sm" class="w-14 tabular-nums" @click="zoom = 1">
          {{ Math.round(zoom * 100) }}%
        </Button>
      </TooltipTrigger>
      <TooltipContent>{{ t('Reset to 100% · Ctrl + scroll to zoom') }}</TooltipContent>
    </Tooltip>
    <Button variant="outline" size="icon-sm" :aria-label="t('Zoom in')" :disabled="zoom >= 3" @click="step(0.1)">
      <ZoomIn />
    </Button>
  </ButtonGroup>
</template>
