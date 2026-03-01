<template>
  <div
    class="flex items-center justify-between gap-4 border-3 border-white bg-surface p-4 transition-transform duration-100"
    style="box-shadow: 4px 4px 0px #CCFF00"
  >
    <div class="flex flex-col gap-1">
      <span class="font-black text-white uppercase tracking-wide">
        {{ displayName || 'Unnamed Key' }}
      </span>
      <span class="text-xs text-white/50">
        Created {{ formatDate(createdAt) }}
        <span v-if="lastUsedAt"> · Last used {{ formatDate(lastUsedAt) }}</span>
      </span>
    </div>
    <button
      class="border-3 px-3 py-1.5 font-black text-xs uppercase tracking-wide transition-all duration-100"
      :class="confirming
        ? 'border-danger text-danger hover:bg-danger hover:text-black'
        : 'border-white text-white hover:border-accent hover:text-accent'"
      style="box-shadow: 3px 3px 0 currentColor"
      @click="handleDelete"
    >
      {{ confirming ? 'CONFIRM?' : 'DELETE' }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{
  id: string
  displayName: string
  createdAt: string
  lastUsedAt: string | null
}>()

const emit = defineEmits<{ delete: [id: string] }>()
const confirming = ref(false)

function handleDelete() {
  if (!confirming.value) {
    confirming.value = true
    setTimeout(() => (confirming.value = false), 3000)
    return
  }
  emit('delete', props.id)
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
  })
}
</script>
