<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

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

// 搜索功能相关
const showSearchBar = ref(false)
const searchQuery = ref('')
const searchInput = ref<HTMLInputElement | null>(null)
const editorTextarea = ref<HTMLTextAreaElement | null>(null)
const matches = ref<number[]>([])
const currentMatchIndex = ref(-1)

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
  // 当切换数据时，重置搜索
  if (showSearchBar.value) {
    performSearch()
  }
})

// 初始化时也格式化
localValue.value = tryFormatJson(props.modelValue)

function onSave() {
  // 如果是 JSON，压缩后保存
  const valueToSave = isJson.value ? compressJson(localValue.value) : localValue.value
  emit('update:modelValue', valueToSave)
  emit('save')
}

// 搜索逻辑
function performSearch() {
  if (!searchQuery.value) {
    matches.value = []
    currentMatchIndex.value = -1
    return
  }

  const text = localValue.value
  const query = searchQuery.value
  const newMatches: number[] = []
  let pos = text.indexOf(query)

  while (pos !== -1) {
    newMatches.push(pos)
    pos = text.indexOf(query, pos + 1)
  }

  matches.value = newMatches
  if (newMatches.length > 0) {
    currentMatchIndex.value = 0
    highlightMatch()
  }
  else {
    currentMatchIndex.value = -1
  }
}

function highlightMatch() {
  if (currentMatchIndex.value === -1 || !editorTextarea.value)
    return

  const start = matches.value[currentMatchIndex.value]
  const end = start + searchQuery.value.length

  // 记录搜索框当前的光标位置，以便切换回来时恢复
  const inputEl = searchInput.value
  const selectionStart = inputEl?.selectionStart
  const selectionEnd = inputEl?.selectionEnd

  nextTick(() => {
    // 1. 暂时聚焦编辑器以显示“强高亮”
    editorTextarea.value?.focus()
    editorTextarea.value?.setSelectionRange(start, end)

    // 2. 滚动到可见区域
    const lineHeight = 20
    const line = localValue.value.substring(0, start).split('\n').length
    editorTextarea.value!.scrollTop = (line - 5) * lineHeight

    // 3. 立即将焦点切回搜索框，并恢复光标位置
    if (inputEl) {
      inputEl.focus()
      if (typeof selectionStart === 'number' && typeof selectionEnd === 'number') {
        inputEl.setSelectionRange(selectionStart, selectionEnd)
      }
    }
  })
}

function nextMatch() {
  if (matches.value.length === 0)
    return
  currentMatchIndex.value = (currentMatchIndex.value + 1) % matches.value.length
  highlightMatch()
}

function prevMatch() {
  if (matches.value.length === 0)
    return
  currentMatchIndex.value = (currentMatchIndex.value - 1 + matches.value.length) % matches.value.length
  highlightMatch()
}

function closeSearch() {
  showSearchBar.value = false
  searchQuery.value = ''
  matches.value = []
  currentMatchIndex.value = -1
}

function handleGlobalKeyDown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
    // 只有在编辑器区域或编辑器已经显示时才触发
    if (props.title) {
      e.preventDefault()
      showSearchBar.value = true
      nextTick(() => {
        searchInput.value?.focus()
        searchInput.value?.select()
      })
    }
  }
  else if (e.key === 'Escape' && showSearchBar.value) {
    closeSearch()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeyDown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleGlobalKeyDown)
})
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
      <!-- 搜索栏 -->
      <div
        v-if="showSearchBar"
        class="absolute top-4 right-4 z-20 flex items-center gap-2 px-2 py-1.5 bg-white border border-gray-300 rounded shadow-lg animate-fade-in"
      >
        <div class="i-carbon-search text-gray-400 text-xs ml-1" />
        <input
          ref="searchInput" v-model="searchQuery" type="text" placeholder="Find..."
          class="w-32 text-xs border-none focus:ring-0 focus:outline-none p-0 text-gray-800" @input="performSearch"
          @keydown.enter="nextMatch"
        >
        <span class="text-[10px] text-gray-400 min-w-[30px] text-center">
          {{ matches.length > 0 ? `${currentMatchIndex + 1}/${matches.length}` : '0/0' }}
        </span>
        <div class="flex items-center border-l border-gray-200 pl-1 ml-1">
          <button class="p-1 hover:bg-gray-100 rounded text-gray-500" @click="prevMatch">
            <div class="i-carbon-chevron-up text-xs" />
          </button>
          <button class="p-1 hover:bg-gray-100 rounded text-gray-500" @click="nextMatch">
            <div class="i-carbon-chevron-down text-xs" />
          </button>
          <button class="p-1 hover:bg-gray-100 rounded text-gray-500 ml-1" @click="closeSearch">
            <div class="i-carbon-close text-xs" />
          </button>
        </div>
      </div>

      <!-- 复制按钮 -->
      <button
        v-show="(showCopyButton || copySuccess) && !showSearchBar"
        class="absolute top-6 right-6 p-2 rounded transition-all z-10"
        :class="copySuccess ? 'bg-green-500 text-white' : 'bg-gray-200 hover:bg-gray-300 text-gray-700'"
        :title="copySuccess ? 'Copied!' : 'Copy to clipboard'" @click="copyToClipboard"
      >
        <div v-if="copySuccess" class="i-carbon-checkmark text-sm" />
        <div v-else class="i-carbon-copy text-sm" />
      </button>

      <!-- 编辑器 -->
      <textarea
        ref="editorTextarea" v-model="localValue"
        class="w-full h-full p-3 text-sm border border-gray-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none text-gray-900 custom-cursor"
        style="caret-color: #2563eb; background-color: #fafafa;" spellcheck="false"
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
