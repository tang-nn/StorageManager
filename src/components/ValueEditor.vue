<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  modelValue: string
  title: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'save'): void
}>()

const localValue = ref(props.modelValue)
const isJson = ref(false)
const showCopyButton = ref(false)
const copySuccess = ref(false)

// 尝试格式化 JSON
function tryFormatJson(value: string): string {
  try {
    const parsed = JSON.parse(value)
    isJson.value = true
    return JSON.stringify(parsed, null, 2)
  }
  catch {
    isJson.value = false
    return value
  }
}

// 压缩 JSON
function compressJson(value: string): string {
  try {
    const parsed = JSON.parse(value)
    return JSON.stringify(parsed)
  }
  catch {
    return value
  }
}

// 复制到剪贴板
async function copyToClipboard() {
  try {
    await navigator.clipboard.writeText(localValue.value)
    copySuccess.value = true
    setTimeout(() => {
      copySuccess.value = false
    }, 2000)
  }
  catch {
    // 复制失败
  }
}

watch(() => props.modelValue, (val) => {
  localValue.value = tryFormatJson(val)
})

// 初始化时也格式化
localValue.value = tryFormatJson(props.modelValue)

function onSave() {
  // 如果是 JSON，压缩后保存
  const valueToSave = isJson.value ? compressJson(localValue.value) : localValue.value
  emit('update:modelValue', valueToSave)
  emit('save')
}
</script>

<template>
  <div class="flex flex-col h-full bg-white border-l border-gray-200">
    <div class="flex items-center justify-between px-3 py-2 border-b border-gray-200 bg-gray-50 h-[48px]">
      <span class="text-xs font-bold text-gray-500 uppercase">{{ title || 'No key selected' }}</span>
      <button
        v-if="title"
        class="px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors my-1"
        @click="onSave"
      >
        Save Changes
      </button>
    </div>
    <div
      v-if="title" class="flex-1 p-4 overflow-hidden relative" @mouseenter="showCopyButton = true"
      @mouseleave="showCopyButton = false"
    >
      <!-- 复制按钮 -->
      <button
        v-show="showCopyButton || copySuccess" class="absolute top-6 right-6 p-2 rounded transition-all z-10"
        :class="copySuccess ? 'bg-green-500 text-white' : 'bg-gray-200 hover:bg-gray-300 text-gray-700'"
        :title="copySuccess ? 'Copied!' : 'Copy to clipboard'" @click="copyToClipboard"
      >
        <div v-if="copySuccess" class="i-carbon-checkmark text-sm" />
        <div v-else class="i-carbon-copy text-sm" />
      </button>

      <!-- 编辑器 -->
      <textarea
        v-model="localValue"
        class="w-full h-full p-3 font-mono text-sm border border-gray-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none text-gray-900 custom-cursor"
        style="caret-color: #2563eb; background-color: #fafafa; font-family: monospace;" spellcheck="false"
      />
    </div>
    <div v-else class="flex-1 flex items-center justify-center text-gray-400 italic text-sm">
      ~ please select a node from the tree ~
    </div>
  </div>
</template>

<style scoped>
.custom-cursor {
  cursor: text;
}

.custom-cursor:hover {
  cursor: text;
  background-color: #f5f5f5 !important;
  transition: background-color 0.15s ease;
}

.custom-cursor:focus {
  background-color: #ffffff !important;
}
</style>
