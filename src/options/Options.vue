<script setup lang="ts">
import { ref } from 'vue'
import logo from '~/assets/logo.svg'
import { customFonts, defaultFonts } from '~/logic/storage'

const newFont = ref('')
const draggedIndex = ref<number | null>(null)

function addFont() {
  if (newFont.value && !customFonts.value.includes(newFont.value)) {
    customFonts.value.push(newFont.value)
    newFont.value = ''
  }
}

function removeFont(font: string) {
  customFonts.value = customFonts.value.filter(f => f !== font)
}

function selectFont(font: string) {
  const index = customFonts.value.indexOf(font)
  if (index > -1) {
    const list = [...customFonts.value]
    const [item] = list.splice(index, 1)
    list.unshift(item)
    customFonts.value = list
  }
}

function resetDefaults() {
  customFonts.value = [...defaultFonts]
}

// 拖拽逻辑
function handleDragStart(index: number) {
  draggedIndex.value = index
}

function handleDragOver(event: DragEvent) {
  event.preventDefault()
}

function handleDrop(targetIndex: number) {
  if (draggedIndex.value !== null && draggedIndex.value !== targetIndex) {
    const list = [...customFonts.value]
    const [movedItem] = list.splice(draggedIndex.value, 1)
    list.splice(targetIndex, 0, movedItem)
    customFonts.value = list
  }
  draggedIndex.value = null
}
</script>

<template>
  <main class="px-8 py-10 text-gray-700 dark:text-gray-200 max-w-2xl mx-auto">
    <div class="flex items-center justify-between mb-8">
      <div class="flex items-center gap-4">
        <img :src="logo" class="w-10 h-10" alt="extension icon">
        <h1 class="text-2xl font-bold">
          StorageManager Options
        </h1>
      </div>
      <button
        class="px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors flex items-center gap-2"
        @click="resetDefaults"
      >
        <div class="i-carbon-reset" />
        恢复默认
      </button>
    </div>

    <section class="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-sm border border-gray-100 dark:border-gray-700">
      <h2 class="text-lg font-bold mb-4 flex items-center gap-2">
        <div class="i-carbon-text-font" />
        全局字体配置
      </h2>

      <div class="space-y-4">
        <!-- 字体列表 -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            v-for="(font, index) in customFonts" :key="font" draggable="true"
            class="flex items-center justify-between p-3 border rounded-md transition-all cursor-move group relative"
            :class="[
              index === 0 ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50',
              draggedIndex === index ? 'opacity-40' : 'opacity-100',
            ]" @click="selectFont(font)" @dragstart="handleDragStart(index)" @dragover="handleDragOver"
            @drop="handleDrop(index)"
          >
            <div class="flex items-center gap-3 overflow-hidden">
              <div class="i-carbon-draggable opacity-0 group-hover:opacity-30 transition-opacity flex-shrink-0" />
              <div class="flex flex-col overflow-hidden">
                <span :style="{ fontFamily: font }" class="truncate font-medium">{{ font }}</span>
                <span v-if="index === 0" class="text-[10px] text-blue-500 font-bold uppercase tracking-wider">Priority 1
                  (Active)</span>
                <span v-else class="text-[10px] text-gray-400 uppercase tracking-wider">Priority {{ index + 1 }}</span>
              </div>
            </div>
            <button
              class="p-1 hover:text-red-500 transition-colors flex-shrink-0" title="删除"
              @click.stop="removeFont(font)"
            >
              <div class="i-carbon-trash-can" />
            </button>
          </div>
        </div>

        <!-- 添加新字体 -->
        <div class="flex gap-2 mt-6">
          <input
            v-model="newFont" type="text" placeholder="输入字体名称 (例如: 'Inter', sans-serif)"
            class="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-transparent focus:ring-2 focus:ring-blue-500 outline-none"
            @keyup.enter="addFont"
          >
          <button
            class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 font-bold transition-colors flex items-center gap-2"
            @click="addFont"
          >
            <div class="i-carbon-add" />
            添加字体
          </button>
        </div>
      </div>

      <p class="mt-4 text-xs text-gray-500">
        * 请确保您的系统中已安装该字体。选择后，插件的所有页面（Popup, Sidepanel, Options）将应用此字体。
      </p>
    </section>

    <div class="mt-10 text-center opacity-50 text-sm italic">
      Powered by Vite <pixelarticons-zap class="align-middle inline-block" />
    </div>
  </main>
</template>
