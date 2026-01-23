<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'

const props = defineProps<{
  message: string
  type?: 'success' | 'error' | 'info' | 'warning'
  duration?: number
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const visible = ref(false)
const isHovering = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null

const typeConfig = {
  success: {
    icon: 'i-carbon-checkmark-filled',
    bgColor: 'bg-green-500',
    textColor: 'text-white',
  },
  error: {
    icon: 'i-carbon-close-filled',
    bgColor: 'bg-red-500',
    textColor: 'text-white',
  },
  info: {
    icon: 'i-carbon-information-filled',
    bgColor: 'bg-blue-500',
    textColor: 'text-white',
  },
  warning: {
    icon: 'i-carbon-warning-filled',
    bgColor: 'bg-orange-500',
    textColor: 'text-white',
  },
}

const config = typeConfig[props.type || 'info']

function startTimer() {
  if (timer) {
    clearTimeout(timer)
  }

  timer = setTimeout(() => {
    close()
  }, props.duration || 3000)
}

function handleMouseEnter() {
  isHovering.value = true
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
}

function handleMouseLeave() {
  isHovering.value = false
  startTimer()
}

function close() {
  visible.value = false
  setTimeout(() => {
    emit('close')
  }, 300)
}

onMounted(() => {
  visible.value = true
  startTimer()
})

watch(() => props.message, () => {
  if (!isHovering.value) {
    startTimer()
  }
})
</script>

<template>
  <transition
    enter-active-class="transition-all duration-300 ease-out"
    enter-from-class="transform translate-y-2 opacity-0" enter-to-class="transform translate-y-0 opacity-100"
    leave-active-class="transition-all duration-300 ease-in" leave-from-class="transform translate-y-0 opacity-100"
    leave-to-class="transform translate-y-2 opacity-0"
  >
    <div
      v-if="visible" class="flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg min-w-[300px] max-w-md"
      :class="[config.bgColor, config.textColor]" @mouseenter="handleMouseEnter" @mouseleave="handleMouseLeave"
    >
      <div :class="config.icon" class="text-xl flex-shrink-0" />
      <div class="flex-1 text-sm font-medium">
        {{ message }}
      </div>
      <button class="p-0.5 hover:bg-white hover:bg-opacity-20 rounded transition-colors flex-shrink-0" @click="close">
        <div class="i-carbon-close text-sm" />
      </button>
    </div>
  </transition>
</template>
