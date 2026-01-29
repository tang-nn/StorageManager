<script setup lang="ts">
import packageJson from '../../package.json'
import { isFirefox } from '~/env'

function openOptionsPage() {
  browser.runtime.openOptionsPage()
}

async function openSidePanel() {
  if (isFirefox) {
    // Firefox side panel (sidebar) typically can't be opened programmatically as easily as Chrome's sidePanel
    // but we can try browser.sidebarAction.open() if supported
    try {
      await (browser as any).sidebarAction.open()
    }
    catch (err) {
      console.error('Failed to open sidebar in Firefox:', err)
      // Fallback or message to user
    }
  }
  else {
    // Chrome Side Panel API
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
    if (tab?.id && (browser as any).sidePanel?.open) {
      await (browser as any).sidePanel.open({ tabId: tab.id })
      window.close() // Close popup after opening side panel
    }
  }
}
</script>

<template>
  <main class="w-[300px] px-4 py-5 text-center text-gray-700">
    <Logo />
    <h1 class="text-xl font-bold mb-1">
      StorageManager
    </h1>

    <div class="flex flex-col gap-2 mt-4">
      <button
        class="btn bg-blue-600 text-white hover:bg-blue-700 py-2 rounded font-bold transition-colors"
        @click="openSidePanel"
      >
        打开侧边栏面板
      </button>

      <button
        class="btn bg-gray-100 text-gray-700 hover:bg-gray-200 py-2 rounded transition-colors"
        @click="openOptionsPage"
      >
        打开选项页面
      </button>
    </div>

    <div class="mt-4 pt-4 border-t border-gray-100 text-xs text-center">
      <div class="opacity-50">
        v{{ packageJson.version }}
      </div>
      <div class="mt-2 text-[10px] opacity-40 italic flex items-center justify-center gap-1">
        <div class="i-carbon-user-avatar text-[8px]" />
        Created by {{ packageJson.author }}
      </div>
    </div>
  </main>
</template>
