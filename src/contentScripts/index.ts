/* eslint-disable no-console */

// =====================================================================
// ⚠️ 重要：必须在脚本最顶层、任何 Import 之前注册原生监听器
// 这样即使后面的 webext-bridge 加载失败，直接通信也能正常工作
// =====================================================================
import { onMessage } from 'webext-bridge/content-script'
import '../logic/messages'

if (typeof browser !== 'undefined' && browser.runtime && browser.runtime.onMessage) {
  browser.runtime.onMessage.addListener((message: any, _sender: any): any => {
    // 立即响应心跳
    if (message.type === 'ping') {
      return Promise.resolve('pong')
    }

    // 处理存储请求
    if (message.type === 'get-storage-data') {
      if (message.storageType === 'indexeddb') {
        return getIndexedDBData()
      }
      try {
        const storage = message.storageType === 'local' ? localStorage : sessionStorage
        const result: Record<string, string> = {}
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i)!
          result[key] = storage.getItem(key)!
        }
        return Promise.resolve(result)
      }
      catch (_e) {
        return Promise.reject(_e)
      }
    }

    if (message.type === 'set-storage-data') {
      if (message.storageType === 'indexeddb') {
        return setIndexedDBData(message.dbName, message.storeName, message.key, message.value)
      }
      try {
        const storage = message.storageType === 'local' ? localStorage : sessionStorage
        storage.setItem(message.key, message.value)
        return Promise.resolve({ success: true })
      }
      catch (_e) {
        return Promise.reject(_e)
      }
    }

    if (message.type === 'delete-storage-data') {
      if (message.storageType === 'indexeddb') {
        return deleteIndexedDBData(message.dbName, message.storeName, message.key)
      }
      try {
        const storage = message.storageType === 'local' ? localStorage : sessionStorage
        storage.removeItem(message.key)
        return Promise.resolve({ success: true })
      }
      catch (_e) {
        return Promise.reject(_e)
      }
    }

    if (message.type === 'clear-storage') {
      if (message.storageType === 'indexeddb') {
        return clearIndexedDBData(message.dbName, message.storeName)
      }
      try {
        const storage = message.storageType === 'local' ? localStorage : sessionStorage
        storage.clear()
        return Promise.resolve({ success: true })
      }
      catch (_e) {
        return Promise.reject(_e)
      }
    }
  })
}

console.log('[StorageManager] Content Script initialized at:', new Date().toLocaleTimeString());

// Firefox `browser.tabs.executeScript()` requires scripts return a primitive value
(() => {
  console.info('[StorageManager] Hello world from content script')

  // ========================================
  // 重要：注册 webext-bridge 消息监听器
  // ========================================
  console.log('[ContentScript] Initializing webext-bridge listeners...')

  onMessage('get-storage-data', async ({ data }: any) => {
    console.log('[ContentScript] Received get-storage-data request', data)
    if (data.storageType === 'indexeddb') {
      return await getIndexedDBData()
    }
    try {
      const storage = data.storageType === 'local' ? localStorage : sessionStorage
      if (data.key) {
        return storage.getItem(data.key)
      }
      else {
        const result: Record<string, string> = {}
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i)!
          result[key] = storage.getItem(key)!
        }
        return result
      }
    }
    catch (_e) {
      console.error('[ContentScript] get-storage-data error:', _e)
      throw _e
    }
  })

  // 响应心跳检查，用于确保通信链路已建立
  onMessage('ping', () => {
    return 'pong'
  })

  onMessage('set-storage-data', async ({ data }: any): Promise<any> => {
    console.log('[ContentScript] Received set-storage-data request', data.key)
    if (data.storageType === 'indexeddb') {
      return await setIndexedDBData(data.dbName, data.storeName, data.key, data.value)
    }
    try {
      const storage = data.storageType === 'local' ? localStorage : sessionStorage
      storage.setItem(data.key, data.value)
      return { success: true }
    }
    catch (_e) {
      console.error('[ContentScript] set-storage-data error:', _e)
      throw _e
    }
  })

  onMessage('delete-storage-data', async ({ data }: any): Promise<any> => {
    console.log('[ContentScript] Received delete-storage-data request', data.key)
    if (data.storageType === 'indexeddb') {
      return await deleteIndexedDBData(data.dbName, data.storeName, data.key)
    }
    try {
      const storage = data.storageType === 'local' ? localStorage : sessionStorage
      storage.removeItem(data.key)
      return { success: true }
    }
    catch (_e) {
      console.error('[ContentScript] delete-storage-data error:', _e)
      throw _e
    }
  })

  onMessage('clear-storage', async ({ data }: any): Promise<any> => {
    console.log('[ContentScript] Received clear-storage request', data.storageType)
    if (data.storageType === 'indexeddb') {
      return await clearIndexedDBData(data.dbName, data.storeName)
    }
    try {
      const storage = data.storageType === 'local' ? localStorage : sessionStorage
      const beforeCount = storage.length

      const keys: string[] = []
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i)
        if (key)
          keys.push(key)
      }
      keys.forEach(key => storage.removeItem(key))
      storage.clear()

      return { success: true, cleared: beforeCount, remaining: storage.length }
    }
    catch (_e) {
      console.error('[ContentScript] clear-storage error:', _e)
      throw _e
    }
  })

  console.log('[ContentScript] Message listener registered successfully')

  // communication example: send previous tab title from background page
  onMessage('tab-prev', ({ data }) => {
    console.log(`[vitesse-webext] Navigate from page "${data.title}"`)
  })
})()

async function getIndexedDBData() {
  console.log('[ContentScript] Scanning IndexedDB databases...')
  const result: Record<string, string> = {}
  if (!indexedDB.databases) {
    console.warn('[ContentScript] indexedDB.databases() is not supported in this browser.')
    return result
  }

  try {
    const dbs = await indexedDB.databases()
    console.log(`[ContentScript] Found ${dbs.length} databases`)
    for (const dbInfo of dbs) {
      if (!dbInfo.name)
        continue

      try {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open(dbInfo.name!)
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error)
        })

        const storeNames = Array.from(db.objectStoreNames)
        for (const storeName of storeNames) {
          try {
            const transaction = db.transaction(storeName, 'readonly')
            const store = transaction.objectStore(storeName)

            const allData = await new Promise<any[]>((resolve, reject) => {
              const req = store.getAll()
              req.onsuccess = () => resolve(req.result)
              req.onerror = () => reject(req.error)
            })

            const allKeys = await new Promise<any[]>((resolve, reject) => {
              const req = store.getAllKeys()
              req.onsuccess = () => resolve(req.result)
              req.onerror = () => reject(req.error)
            })

            allKeys.forEach((key, index) => {
              const fullKey = `${dbInfo.name} > ${storeName} > ${key}`
              const val = allData[index]
              result[fullKey] = typeof val === 'object' ? JSON.stringify(val) : String(val)
            })
          }
          catch (e) {
            console.error(`Error reading store ${storeName} from db ${dbInfo.name}:`, e)
          }
        }
        db.close()
      }
      catch (e) {
        console.error(`Error opening db ${dbInfo.name}:`, e)
      }
    }
  }
  catch (e) {
    console.error('Error listing databases:', e)
  }
  return result
}

async function setIndexedDBData(dbName: string, storeName: string, key: string, value: any) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName)
    request.onsuccess = () => {
      const db = request.result
      try {
        const transaction = db.transaction(storeName, 'readwrite')
        const store = transaction.objectStore(storeName)

        // 尝试解析 JSON
        let parsedValue = value
        try {
          if (typeof value === 'string')
            parsedValue = JSON.parse(value)
        }
        catch { /* not json */ }

        const req = store.put(parsedValue, key)
        req.onsuccess = () => {
          db.close()
          resolve({ success: true })
        }
        req.onerror = () => {
          db.close()
          reject(req.error)
        }
      }
      catch (_e) {
        db.close()
        reject(_e)
      }
    }
    request.onerror = () => reject(request.error)
  })
}

async function deleteIndexedDBData(dbName: string, storeName: string, key: string) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName)
    request.onsuccess = () => {
      const db = request.result
      try {
        const transaction = db.transaction(storeName, 'readwrite')
        const store = transaction.objectStore(storeName)
        const req = store.delete(key)
        req.onsuccess = () => {
          db.close()
          resolve({ success: true })
        }
        req.onerror = () => {
          db.close()
          reject(req.error)
        }
      }
      catch (_e) {
        db.close()
        reject(_e)
      }
    }
    request.onerror = () => reject(request.error)
  })
}

async function clearIndexedDBData(dbName?: string, storeName?: string) {
  // 如果提供了特定的 db 和 store，则清除特定的
  if (dbName && storeName) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName)
      request.onsuccess = () => {
        const db = request.result
        try {
          const transaction = db.transaction(storeName, 'readwrite')
          const store = transaction.objectStore(storeName)
          const req = store.clear()
          req.onsuccess = () => {
            db.close()
            resolve({ success: true })
          }
          req.onerror = () => {
            db.close()
            reject(req.error)
          }
        }
        catch (e) {
          db.close()
          reject(e)
        }
      }
      request.onerror = () => reject(request.error)
    })
  }

  // 否则，目前暂不支持清除所有数据库（太危险且复杂）
  return { success: false, error: 'Must specify DB and Store to clear IndexedDB' }
}
