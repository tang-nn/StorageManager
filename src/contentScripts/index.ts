/* eslint-disable no-console */
import { onMessage } from 'webext-bridge/content-script'

// Firefox `browser.tabs.executeScript()` requires scripts return a primitive value
(() => {
  console.info('[vitesse-webext] Hello world from content script')

  // ========================================
  // 重要：立即注册消息监听器，必须在最前面
  // ========================================
  console.log('[ContentScript] Registering message listener...')

  browser.runtime.onMessage.addListener((message: any, sender, sendResponse): true => {
    console.log('[ContentScript] ===== Received message =====', message)

    try {
      if (message.type === 'get-storage-data') {
        const storage = message.storageType === 'local' ? localStorage : sessionStorage
        if (message.key) {
          const value = storage.getItem(message.key)
          console.log('[ContentScript] Getting item:', message.key, '=', value)
          sendResponse(value)
        }
        else {
          const result: Record<string, string> = {}
          for (let i = 0; i < storage.length; i++) {
            const key = storage.key(i)!
            result[key] = storage.getItem(key)!
          }
          console.log('[ContentScript] Returning storage data:', Object.keys(result).length, 'items')
          sendResponse(result)
        }
        return true
      }

      if (message.type === 'set-storage-data') {
        const storage = message.storageType === 'local' ? localStorage : sessionStorage
        console.log('[ContentScript] Setting item:', message.key, '=', message.value)
        storage.setItem(message.key, message.value)
        sendResponse({ success: true })
        return true
      }

      if (message.type === 'delete-storage-data') {
        const storage = message.storageType === 'local' ? localStorage : sessionStorage
        console.log('[ContentScript] Deleting item:', message.key)
        storage.removeItem(message.key)
        sendResponse({ success: true })
        return true
      }

      if (message.type === 'clear-storage') {
        const storage = message.storageType === 'local' ? localStorage : sessionStorage
        const beforeCount = storage.length
        console.log('[ContentScript] ===== CLEARING ALL STORAGE =====', message.storageType)
        console.log('[ContentScript] Items before clear:', beforeCount)

        // 手动清除所有项（更可靠）
        const keys: string[] = []
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i)
          if (key)
            keys.push(key)
        }
        console.log('[ContentScript] Keys to remove:', keys)

        keys.forEach(key => storage.removeItem(key))

        // 再次调用 clear() 确保清除
        storage.clear()

        const afterCount = storage.length
        console.log('[ContentScript] Items after clear:', afterCount)
        console.log('[ContentScript] ===== CLEAR COMPLETE =====', afterCount === 0 ? 'SUCCESS' : 'FAILED')

        sendResponse({ success: true, cleared: beforeCount, remaining: afterCount })
        return true
      }
    }
    catch (error) {
      console.error('[ContentScript] Error handling message:', error)
      sendResponse({ success: false, error: String(error) })
      return true
    }

    // 如果消息类型未识别，返回 true 保持通道开放
    sendResponse({ success: false, error: 'Unknown message type' })
    return true
  })

  console.log('[ContentScript] Message listener registered successfully')

  // communication example: send previous tab title from background page
  onMessage('tab-prev', ({ data }) => {
    console.log(`[vitesse-webext] Navigate from page "${data.title}"`)
  })
})()
