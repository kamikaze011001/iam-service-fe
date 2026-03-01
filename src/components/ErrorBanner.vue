<template>
  <div
    class="flex items-center justify-between gap-4 border-3 border-danger bg-surface p-4"
    style="box-shadow: 4px 4px 0px #ff3333"
  >
    <span class="font-bold text-danger text-sm uppercase tracking-wide">{{ message }}</span>
    <button
      class="text-danger font-black text-lg leading-none hover:text-white transition-colors"
      @click="$emit('dismiss')"
    >
      ×
    </button>
  </div>
</template>

<script setup lang="ts">
defineProps<{ message: string }>()
defineEmits<{ dismiss: [] }>()
</script>
