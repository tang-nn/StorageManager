<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { sendMessage } from 'webext-bridge/popup'
import Toast from '../components/Toast.vue'
import { isFirefox } from '~/env'
import '../logic/messages'

type StorageType = 'local' | 'session' | 'cookies' | 'indexeddb'

interface ToastItem {
  id: number
  message: string
  type: 'success' | 'error' | 'info' | 'warning'
  duration?: number
}

const currentType = ref<StorageType>('session')
const showTypeDropdown = ref(false)
const storageTypes: { value: StorageType, label: string, icon: string }[] = [
  { value: 'session', label: 'Session', icon: 'i-carbon-time' },
  { value: 'local', label: 'Local', icon: 'i-carbon-database' },
  { value: 'cookies', label: 'Cookies', icon: 'i-carbon-cookie' },
  { value: 'indexeddb', label: 'IDB', icon: 'i-carbon-container-software' },
]

const currentTypeLabel = computed(() => {
  return storageTypes.find(t => t.value === currentType.value)?.label || currentType.value
})

const currentTypeIcon = computed(() => {
  const iconMap: Record<StorageType, string> = {
    session: 'i-carbon-time',
    local: 'i-carbon-data-base',
    cookies: 'i-carbon-cookie',
    indexeddb: 'i-carbon-container-software',
  }
  return iconMap[currentType.value] || 'i-carbon-help'
})

function selectType(type: StorageType) {
  currentType.value = type
  showTypeDropdown.value = false
}

const items = ref<Record<string, string>>({})
const selectedKey = ref('')
const selectedValue = ref('')
const selectedPropertyPath = ref('')
const searchQuery = ref('')
const debouncedSearchQuery = ref('')
const currentUrl = ref('')
const isExpanded = ref(true)
const showClearConfirm = ref(false)
const showCopyTabsModal = ref(false)
const showExportModal = ref(false)
const showExportAllModal = ref(false)
const showImportModal = ref(false)
const showCopyConfirmModal = ref(false)
const copyTargetTabId = ref<number | null>(null)
const currentTabId = ref<number | null>(null)
const allTabs = ref<Array<{ id: number, title: string, url: string }>>([])
const currentTime = ref('')
const storageSize = ref({ current: 0, total: 0 })
const matchedPaths = ref<Set<string>>(new Set())
const toasts = ref<ToastItem[]>([])
let toastIdCounter = 0

// 拖拽调整宽度相关
const leftPanelWidth = ref(40) // 初始宽度百分比
const isResizing = ref(false)

function startResizing() {
  isResizing.value = true
  document.addEventListener('mousemove', handleMouseMove)
  document.addEventListener('mouseup', stopResizing)
  // 防止拖拽时选中文字
  document.body.style.userSelect = 'none'
  document.body.style.cursor = 'col-resize'
}

function handleMouseMove(e: MouseEvent) {
  if (!isResizing.value)
    return

  // 计算左侧面板占窗口宽度的百分比
  const newWidth = (e.clientX / window.innerWidth) * 100

  // 限制最小和最大宽度
  if (newWidth > 15 && newWidth < 85) {
    leftPanelWidth.value = newWidth
  }
}

function stopResizing() {
  isResizing.value = false
  document.removeEventListener('mousemove', handleMouseMove)
  document.removeEventListener('mouseup', stopResizing)
  document.body.style.userSelect = ''
  document.body.style.cursor = ''
}

// Toast 消息管理
function showToast(message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info', duration?: number) {
  const id = ++toastIdCounter
  toasts.value.push({ id, message, type, duration })
}

function removeToast(id: number) {
  const index = toasts.value.findIndex(t => t.id === id)
  if (index > -1) {
    toasts.value.splice(index, 1)
  }
}

// 处理复制 key
function handleCopyKey(key: string) {
  showToast(`已复制: ${key}`, 'success', 2000)
}

// 递归搜索 JSON 对象中的匹配项
function searchInObject(obj: any, query: string, parentPath: string = ''): string[] {
  const matches: string[] = []

  for (const [key, value] of Object.entries(obj)) {
    const currentPath = parentPath ? `${parentPath}.${key}` : key
    const keyStr = String(key).toLowerCase()
    const valueStr = String(value).toLowerCase()

    // 检查 key 或 value 是否匹配
    if (keyStr.includes(query) || valueStr.includes(query)) {
      matches.push(currentPath)
    }

    // 如果 value 是对象或数组，递归搜索
    if (typeof value === 'object' && value !== null) {
      const nestedMatches = searchInObject(value, query, currentPath)
      matches.push(...nestedMatches)
    }
  }

  return matches
}

// 清除搜索
function clearSearch() {
  searchQuery.value = ''
  debouncedSearchQuery.value = ''
  matchedPaths.value.clear()
}

// 打开复制标签页弹窗
async function openCopyTabsModal() {
  const tabs = await browser.tabs.query({})
  const [currentTab] = await browser.tabs.query({ active: true, currentWindow: true })
  currentTabId.value = currentTab?.id || null

  allTabs.value = tabs.map(tab => ({
    id: tab.id!,
    title: tab.title || 'Untitled',
    url: tab.url || '',
  }))
  showCopyTabsModal.value = true

  // 默认定位到当前标签
  nextTick(() => {
    const currentTabElement = document.querySelector('.current-tab-item')
    if (currentTabElement) {
      currentTabElement.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  })
}

// 获取所有类型的数据（用于导出全部）
async function getAllStorageData() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  if (!tab?.id || !tab.url)
    return null

  const result: any = {
    session: {},
    local: {},
    cookies: {},
    indexedDB: {},
  }

  // 获取 Local 和 Session
  try {
    result.local = await sendMessage('proxy-get-storage', { tabId: tab.id, storageType: 'local' }, 'background')
    result.session = await sendMessage('proxy-get-storage', { tabId: tab.id, storageType: 'session' }, 'background')

    // 获取 IndexedDB
    const idbData = await sendMessage('proxy-get-storage', { tabId: tab.id, storageType: 'indexeddb' }, 'background')
    if (idbData) {
      result.indexedDB = idbData
    }
  }
  catch (_e) {
    console.warn('[Sidepanel] Error fetching tab storage for export:', _e)
  }

  // 获取 Cookies
  try {
    const cookies = await sendMessage('get-cookies', { url: tab.url }, 'background')
    if (Array.isArray(cookies)) {
      cookies.forEach((c: any) => {
        result.cookies[c.name] = c.value
      })
    }
  }
  catch { /* Error fetching cookies */ }

  return result
}

// 处理文件选择变化
async function handleFileChange(e: any) {
  const file = e.target.files[0]
  if (!file)
    return
  const reader = new FileReader()
  reader.onload = async (event: any) => {
    await processImportData(event.target.result)
  }
  reader.readAsText(file)
}

// 导出功能
async function handleExportAction(scope: 'current' | 'all', target: 'clipboard' | 'file') {
  const data = await getAllStorageData()
  if (!data)
    return

  // 获取当前页面 URL 用于命名
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  const urlStr = tab?.url || currentUrl.value

  let hostAndPort = 'storage'
  if (urlStr && !urlStr.startsWith('chrome')) {
    try {
      const url = new URL(urlStr)
      hostAndPort = url.port ? `${url.hostname}_${url.port}` : url.hostname
    }
    catch {
      // URL parse error
    }
  }

  let exportData: any = { session: {}, local: {}, cookies: {}, indexedDB: {} }
  const typeLabel = scope === 'all' ? 'all' : (currentType.value === 'indexeddb' ? 'indexedDB' : currentType.value)

  if (scope === 'all') {
    exportData = data
  }
  else {
    // 仅导出当前选中的类型
    const storageKey = currentType.value === 'indexeddb' ? 'indexedDB' : currentType.value
    exportData[storageKey] = { ...items.value }
  }

  const jsonString = JSON.stringify(exportData, null, 2)

  if (target === 'clipboard') {
    try {
      await navigator.clipboard.writeText(jsonString)
      showToast('已导出到剪贴板', 'success')
    }
    catch { showToast('复制失败', 'error') }
  }
  else {
    const blob = new Blob([jsonString], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.style.display = 'none'
    document.body.appendChild(a)
    a.href = url
    // 最终格式：域名_端口_类型.json
    const finalFilename = `${hostAndPort}_${typeLabel}.json`
    a.download = finalFilename
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    showToast(`文件已导出: ${finalFilename}`, 'success')
  }
  showExportModal.value = false
  showExportAllModal.value = false
}

// 导入功能
async function handleImportAction(source: 'clipboard' | 'file') {
  let jsonString = ''

  if (source === 'clipboard') {
    try {
      jsonString = await navigator.clipboard.readText()
    }
    catch {
      showToast('无法读取剪贴板', 'error')
      return
    }
  }
  else {
    // 使用 DOM 中的隐藏 input 以获得更好的浏览器兼容性
    const fileInput = document.getElementById('import-file-input') as HTMLInputElement
    if (fileInput) {
      fileInput.value = ''
      fileInput.click()
    }
    showImportModal.value = false
    return
  }

  await processImportData(jsonString)
  showImportModal.value = false
}

// 处理导入的数据内容
async function processImportData(jsonString: string) {
  try {
    const data = JSON.parse(jsonString)
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id || !tab.url)
      return

    showToast('正在导入数据...', 'info')

    // 遍历所有存储类型进行写入
    const types = ['local', 'session', 'cookies', 'indexeddb']
    for (const type of types) {
      const storageKey = type === 'indexeddb' ? 'indexedDB' : type
      const itemsToImport = data[storageKey] || {}

      if (type === 'local' || type === 'session') {
        for (const [key, value] of Object.entries(itemsToImport)) {
          await sendMessage('proxy-set-storage', {
            tabId: tab.id,
            storageType: type as any,
            key,
            value: String(value),
          }, 'background')
        }
      }
      else if (type === 'indexeddb') {
        for (const [fullKey, value] of Object.entries(itemsToImport)) {
          const parts = fullKey.split(' > ')
          if (parts.length >= 3) {
            const dbName = parts[0]
            const storeName = parts[1]
            const key = parts.slice(2).join(' > ')
            await sendMessage('proxy-set-storage', {
              tabId: tab.id,
              storageType: 'indexeddb',
              dbName,
              storeName,
              key,
              value: String(value),
            }, 'background')
          }
        }
      }
      else if (type === 'cookies') {
        for (const [key, value] of Object.entries(itemsToImport)) {
          await sendMessage('set-cookie', { url: tab.url, name: key, value: String(value) }, 'background')
        }
      }
    }

    showToast('导入成功！', 'success')
    refresh()
  }
  catch {
    showToast('无效的 JSON 格式', 'error')
  }
}

// 处理标签页选择 - 显示确认对话框
function handleTabSelect(tabId: number) {
  copyTargetTabId.value = tabId
  showCopyConfirmModal.value = true
}

// 复制当前选中的数据类型
async function copyCurrentTypeFromTab(tabId: number) {
  await copyFromTab(tabId, currentType.value)
}

// 复制所有数据类型
async function copyAllTypesFromTab(tabId: number) {
  const allTypes: StorageType[] = ['session', 'local', 'indexeddb', 'cookies']
  let totalCopied = 0

  for (const type of allTypes) {
    const count = await copyFromTab(tabId, type, false)
    totalCopied += count
  }

  // 关闭弹窗并刷新
  showCopyConfirmModal.value = false
  showCopyTabsModal.value = false
  await refresh(0)
  showToast(`成功复制全部数据，共 ${totalCopied} 项！`, 'success')
}

// 从其他标签页复制数据
type CopyStorageType = 'session' | 'local' | 'indexeddb' | 'cookies'
async function copyFromTab(tabId: number, storageType: CopyStorageType, showNotification = true): Promise<number> {
  try {
    const [currentTab] = await browser.tabs.query({ active: true, currentWindow: true })
    if (!currentTab?.id)
      return 0

    let sourceData: Record<string, string> = {}

    // 获取源标签页的数据
    // Cookies 类型特殊处理：使用 background 代理获取
    if (storageType === 'cookies') {
      try {
        const sourceTab = await browser.tabs.get(tabId)
        if (sourceTab.url) {
          const cookies = await sendMessage('get-cookies', { url: sourceTab.url }, 'background')
          if (Array.isArray(cookies)) {
            cookies.forEach((c: any) => {
              sourceData[c.name] = c.value
            })
          }
        }
      }
      catch {
        if (showNotification) {
          showToast('无法获取源标签页的 Cookies', 'error')
        }
        return 0
      }
    }
    else {
      // Local/Session/IndexedDB 使用代理获取
      try {
        sourceData = await sendMessage('proxy-get-storage', {
          tabId,
          storageType,
        }, 'background') as Record<string, string>
      }
      catch {
        // 如果 webext-bridge 代理失败，尝试原生方式
        try {
          sourceData = await browser.tabs.sendMessage(tabId, {
            type: 'get-storage-data',
            storageType,
          })
        }
        catch {
          // 如果原生方式也失败，且是 Firefox，尝试原生代理
          if (isFirefox) {
            sourceData = await browser.runtime.sendMessage({
              type: 'native-proxy-get-storage',
              tabId,
              storageType,
            })
          }
          else {
            if (showNotification) {
              throw new Error('Failed to get source data')
            }
            return 0
          }
        }
      }
    }

    // 将数据写入当前标签页
    if (storageType === 'local' || storageType === 'session' || storageType === 'indexeddb') {
      for (const [key, value] of Object.entries(sourceData)) {
        const payload: any = {
          tabId: currentTab.id,
          storageType,
          key,
          value,
        }

        if (storageType === 'indexeddb') {
          const parts = key.split(' > ')
          if (parts.length >= 3) {
            payload.dbName = parts[0]
            payload.storeName = parts[1]
            payload.key = parts.slice(2).join(' > ')
          }
        }

        if (isFirefox) {
          try {
            await browser.tabs.sendMessage(currentTab.id, {
              type: 'set-storage-data',
              ...payload,
            })
          }
          catch {
            try {
              await sendMessage('proxy-set-storage', payload, 'background')
            }
            catch {
              await browser.runtime.sendMessage({
                type: 'native-proxy-set-storage',
                ...payload,
              })
            }
          }
        }
        else {
          // Chrome/Edge: 优先尝试直接通信，失败则使用代理
          try {
            await browser.tabs.sendMessage(currentTab.id, {
              type: 'set-storage-data',
              ...payload,
            })
          }
          catch {
            await sendMessage('proxy-set-storage', payload, 'background')
          }
        }
      }
    }
    else if (storageType === 'cookies') {
      // 写入 Cookies
      const targetUrl = currentTab.url || ''
      if (targetUrl) {
        try {
          // 尝试直接设置（Firefox 支持）
          const url = new URL(targetUrl)
          for (const [key, value] of Object.entries(sourceData)) {
            await browser.cookies.set({
              url: targetUrl,
              name: key,
              value,
              domain: url.hostname,
            })
          }
        }
        catch {
          // 如果直接设置失败，使用 background 代理（Chrome/Edge）
          for (const [key, value] of Object.entries(sourceData)) {
            await sendMessage('set-cookie', { url: targetUrl, name: key, value }, 'background')
          }
        }
      }
    }

    const copiedCount = Object.keys(sourceData).length

    if (showNotification) {
      // 关闭弹窗并刷新
      showCopyConfirmModal.value = false
      showCopyTabsModal.value = false
      await refresh(0)
      showToast(`成功复制 ${copiedCount} 项数据！`, 'success')
    }

    return copiedCount
  }
  catch (err) {
    console.error('[Sidepanel] Copy failed:', err)
    if (showNotification) {
      showToast(`复制失败`, 'error')
    }
    return 0
  }
}

// 搜索防抖
let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null
watch(searchQuery, (newQuery) => {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
  }

  // 如果清空搜索，立即更新
  if (!newQuery) {
    debouncedSearchQuery.value = ''
    return
  }

  // 否则延迟 300ms 更新
  searchDebounceTimer = setTimeout(() => {
    debouncedSearchQuery.value = newQuery
  }, 300)
})

const filteredItems = computed(() => {
  if (!debouncedSearchQuery.value) {
    return items.value
  }

  const query = debouncedSearchQuery.value.toLowerCase()
  const result: Record<string, string> = {}

  for (const [key, value] of Object.entries(items.value)) {
    const keyMatches = key.toLowerCase().includes(query)

    // 尝试解析 JSON 并搜索内部
    let hasNestedMatch = false

    try {
      const parsed = JSON.parse(value)
      if (typeof parsed === 'object' && parsed !== null) {
        const nestedMatchPaths = searchInObject(parsed, query)
        hasNestedMatch = nestedMatchPaths.length > 0
      }
    }
    catch {
      // 不是 JSON，只检查字符串匹配
    }

    const valueMatches = value.toLowerCase().includes(query)

    // 如果 key、value 或嵌套属性匹配，则包含该项
    if (keyMatches || valueMatches || hasNestedMatch) {
      result[key] = value
    }
  }

  return result
})

// 监听搜索结果更新匹配路径
watch([filteredItems, debouncedSearchQuery], () => {
  const allMatchedPaths = new Set<string>()

  if (!debouncedSearchQuery.value) {
    matchedPaths.value = allMatchedPaths
    return
  }

  const query = debouncedSearchQuery.value.toLowerCase()

  for (const [key, value] of Object.entries(filteredItems.value)) {
    const keyMatches = key.toLowerCase().includes(query)

    try {
      const parsed = JSON.parse(value)
      if (typeof parsed === 'object' && parsed !== null) {
        const nestedMatchPaths = searchInObject(parsed, query)
        nestedMatchPaths.forEach((path) => {
          allMatchedPaths.add(`${key}.${path}`)
        })
      }
    }
    catch {
      // 不是 JSON
    }

    if (keyMatches) {
      allMatchedPaths.add(key)
    }
  }

  matchedPaths.value = allMatchedPaths
})

// 格式化时间
function formatTime(): string {
  const now = new Date()
  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')
  const seconds = String(now.getSeconds()).padStart(2, '0')
  return `${hours}:${minutes}:${seconds}`
}

// 格式化字节大小
function formatBytes(bytes: number): string {
  if (bytes === 0)
    return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${(bytes / k ** i).toFixed(2)} ${sizes[i]}`
}

// 计算存储大小
function calculateStorageSize() {
  try {
    let currentSize = 0

    // 计算当前类型的存储大小
    for (const [key, value] of Object.entries(items.value)) {
      // 估算大小：key + value 的字符串长度 * 2（UTF-16）
      currentSize += (key.length + value.length) * 2
    }

    // 获取总的配额（大约值）
    let totalSize = 0
    if (currentType.value === 'local') {
      totalSize = 10 * 1024 * 1024 // localStorage 通常是 5-10MB
    }
    else if (currentType.value === 'session') {
      totalSize = 10 * 1024 * 1024 // sessionStorage 通常是 5-10MB
    }
    else if (currentType.value === 'cookies') {
      totalSize = 4 * 1024 // Cookies 每个域名约 4KB
    }
    else if (currentType.value === 'indexeddb') {
      totalSize = 50 * 1024 * 1024 // IndexedDB 通常很大，这里设个 50MB 示意
    }

    storageSize.value = { current: currentSize, total: totalSize }
  }
  catch {
    // Error calculating storage size
  }
}

// 更新时间
function updateTime() {
  currentTime.value = formatTime()
}

// 定时器
let timeInterval: ReturnType<typeof setInterval> | null = null

async function refresh(retryCount = 0) {
  // 显式确保 retryCount 是数字
  const currentRetry = typeof retryCount === 'number' ? retryCount : 0

  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true })

    if (!tab?.id || !tab.url) {
      items.value = {}
      return
    }

    // 切换类型时，或者初次加载时，先清空当前显示的数据，防止显示旧类型的残留数据
    if (currentRetry === 0) {
      items.value = {}
    }

    // 检查是否为受限页面（chrome:// 或 edge:// 等内部页面）
    if (tab.url.startsWith('chrome://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:')) {
      items.value = {}
      if (currentRetry === 0) {
        showToast('当前页面为浏览器内部页面，无法访问存储数据', 'warning')
      }
      return
    }

    currentUrl.value = tab.url

    let data: Record<string, string> = {}
    if (currentType.value === 'local' || currentType.value === 'session') {
      try {
        // 在火狐中，尝试多几次 ping 确保通道就绪
        let pingSuccess = false

        // 火狐环境下优先使用直接通信
        if (isFirefox) {
          // eslint-disable-next-line no-console
          console.log(`[Sidepanel] Firefox detected. TabID: ${tab.id}, URL: ${tab.url}`)
          // eslint-disable-next-line no-console
          console.log('[Sidepanel] Trying direct tab communication...')
          try {
            const res = await browser.tabs.sendMessage(tab.id, { type: 'ping' })
            if (res === 'pong') {
              // eslint-disable-next-line no-console
              console.log('[Sidepanel] Direct ping success')
              pingSuccess = true
            }
          }
          catch {
            console.warn('[Sidepanel] Direct ping failed, falling back to proxy path...')
          }
        }

        if (!pingSuccess) {
          for (let i = 0; i < 3; i++) {
            try {
              await sendMessage('proxy-ping', { tabId: tab.id }, 'background')
              pingSuccess = true
              break
            }
            catch {
              // 尝试原生方式 ping
              if (isFirefox) {
                try {
                  const res = await browser.runtime.sendMessage({
                    type: 'native-proxy-ping',
                    tabId: tab.id,
                  })
                  if (res === 'pong') {
                    pingSuccess = true
                    break
                  }
                }
                catch { /* ignore */ }
              }
              await new Promise(resolve => setTimeout(resolve, 500))
            }
          }
        }

        if (!pingSuccess && currentRetry === 0) {
          console.warn('[Sidepanel] Initial ping failed, background might be initializing...')
        }

        // 获取数据逻辑
        if (isFirefox) {
          try {
            // eslint-disable-next-line no-console
            console.log('[Sidepanel] Requesting data via direct tab message...')
            data = await browser.tabs.sendMessage(tab.id, {
              type: 'get-storage-data',
              storageType: currentType.value,
            })
          }
          catch {
            try {
              data = await sendMessage('proxy-get-storage', {
                tabId: tab.id,
                storageType: currentType.value,
              }, 'background')
            }
            catch {
              // eslint-disable-next-line no-console
              console.log('[Sidepanel] Bridge failed, trying native proxy...')
              data = await browser.runtime.sendMessage({
                type: 'native-proxy-get-storage',
                tabId: tab.id,
                storageType: currentType.value,
              })
            }
          }
        }
        else {
          data = await sendMessage('proxy-get-storage', {
            tabId: tab.id,
            storageType: currentType.value,
          }, 'background')
        }
      }
      catch (err: any) {
        // webext-bridge 的错误检查
        if (err.message?.includes('Could not establish connection')
          || err.message?.includes('Receiving end does not exist')
          || err.message?.includes('No handler registered')) {
          if (currentRetry < 3) {
            setTimeout(() => refresh(currentRetry + 1), 1000)
            return
          }
          else {
            showToast('无法连接到页面脚本，请刷新页面后重试', 'warning')
            items.value = {}
            return
          }
        }
        throw err
      }
    }
    else if (currentType.value === 'indexeddb') {
      try {
        // eslint-disable-next-line no-console
        console.log('[Sidepanel] Requesting IndexedDB data...')
        if (isFirefox) {
          try {
            data = await browser.tabs.sendMessage(tab.id, {
              type: 'get-storage-data',
              storageType: 'indexeddb',
            })
          }
          catch {
            console.warn('[Sidepanel] IDB direct request failed, trying bridge proxy...')
            data = await sendMessage('proxy-get-storage', {
              tabId: tab.id,
              storageType: 'indexeddb',
            }, 'background')
          }
        }
        else {
          data = await sendMessage('proxy-get-storage', {
            tabId: tab.id,
            storageType: 'indexeddb',
          }, 'background')
        }
        // eslint-disable-next-line no-console
        console.log(`[Sidepanel] Received IDB data: ${Object.keys(data || {}).length} keys`)
      }
      catch (err: any) {
        console.error('[Sidepanel] IndexedDB fetch error:', err)
        // 同样应用重试逻辑
        if (err.message?.includes('Could not establish connection')
          || err.message?.includes('Receiving end does not exist')
          || err.message?.includes('No handler registered')) {
          if (currentRetry < 3) {
            // eslint-disable-next-line no-console
            console.log(`[Sidepanel] IDB connection error, retrying (${currentRetry + 1}/3)...`)
            setTimeout(() => refresh(currentRetry + 1), 1000)
            return
          }
        }
      }
    }
    else if (currentType.value === 'cookies') {
      try {
        // 在侧边栏直接调用 Cookie API，无需经过后台中转，提高火狐下的稳定性
        const cookies = await browser.cookies.getAll({ url: tab.url })
        if (Array.isArray(cookies)) {
          cookies.forEach((c: any) => {
            data[c.name] = c.value
          })
        }
      }
      catch (err) {
        console.warn('[Sidepanel] Direct cookie access failed, trying background fallback...', err)
        const cookies = await sendMessage('get-cookies', { url: tab.url }, 'background')
        if (Array.isArray(cookies)) {
          cookies.forEach((c: any) => {
            data[c.name] = c.value
          })
        }
      }
    }

    // 强制赋值并触发 UI 更新
    items.value = { ...data }

    // 计算存储大小
    calculateStorageSize()

    if (selectedKey.value && items.value[selectedKey.value]) {
      selectedValue.value = items.value[selectedKey.value]
    }
    else {
      selectedKey.value = ''
      selectedValue.value = ''
    }
  }
  catch {
    // 只在少数几次重试后显示错误提示
    if (currentRetry < 3) {
      setTimeout(() => refresh(currentRetry + 1), 1500)
    }
    else {
      showToast('数据加载失败，请刷新页面后重试', 'error')
      items.value = {}
    }
  }
}

async function handleSelect(key: string, propertyPath?: string) {
  selectedKey.value = key
  selectedPropertyPath.value = propertyPath || ''

  const rawValue = items.value[key]

  // 如果选择了属性路径,则获取该属性的值
  if (propertyPath) {
    try {
      const parsed = JSON.parse(rawValue)

      // 使用路径解析函数获取嵌套属性的值
      const pathSegments = propertyPath.split('.')
      let propValue: any = parsed

      for (const segment of pathSegments) {
        if (propValue === null || propValue === undefined) {
          propValue = undefined
          break
        }
        propValue = propValue[segment]
      }

      // 如果属性值是对象或数组,格式化显示
      if (typeof propValue === 'object' && propValue !== null) {
        selectedValue.value = JSON.stringify(propValue, null, 2)
      }
      else if (propValue === undefined) {
        selectedValue.value = 'undefined'
      }
      else if (propValue === null) {
        selectedValue.value = 'null'
      }
      else {
        selectedValue.value = String(propValue)
      }
    }
    catch {
      selectedValue.value = rawValue
    }
  }
  else {
    selectedValue.value = rawValue
  }
}

async function handleDelete(key: string) {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  if (!tab?.id)
    return

  if (currentType.value === 'local' || currentType.value === 'session' || currentType.value === 'indexeddb') {
    try {
      const payload: any = {
        tabId: tab.id,
        storageType: currentType.value,
        key,
      }

      if (currentType.value === 'indexeddb') {
        const parts = key.split(' > ')
        if (parts.length >= 3) {
          payload.dbName = parts[0]
          payload.storeName = parts[1]
          payload.key = parts.slice(2).join(' > ')
        }
      }

      await sendMessage('proxy-delete-storage', payload, 'background')
    }
    catch (err) {
      if (isFirefox) {
        const payload: any = {
          type: 'native-proxy-delete-storage',
          tabId: tab.id,
          storageType: currentType.value,
          key,
        }

        if (currentType.value === 'indexeddb') {
          const parts = key.split(' > ')
          if (parts.length >= 3) {
            payload.dbName = parts[0]
            payload.storeName = parts[1]
            payload.key = parts.slice(2).join(' > ')
          }
        }

        await browser.runtime.sendMessage(payload)
      }
      else {
        throw err
      }
    }
  }
  else if (currentType.value === 'cookies') {
    try {
      await browser.cookies.remove({
        url: currentUrl.value,
        name: key,
      })
    }
    catch {
      console.warn('[Sidepanel] Direct cookie delete failed, trying background fallback...')
      await sendMessage('delete-cookie', { url: currentUrl.value, name: key }, 'background')
    }
  }

  // 从本地数据中移除
  delete items.value[key]
  items.value = { ...items.value }

  // 重新计算存储大小
  calculateStorageSize()

  // 如果删除的是当前选中的项，清空选择
  if (selectedKey.value === key) {
    selectedKey.value = ''
    selectedValue.value = ''
    selectedPropertyPath.value = ''
  }
}

async function handleSave() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  if (!tab?.id)
    return

  if (currentType.value === 'local' || currentType.value === 'session' || currentType.value === 'indexeddb') {
    try {
      const payload: any = {
        tabId: tab.id,
        storageType: currentType.value,
        key: selectedKey.value,
        value: selectedValue.value,
      }

      if (currentType.value === 'indexeddb') {
        const parts = selectedKey.value.split(' > ')
        if (parts.length >= 3) {
          payload.dbName = parts[0]
          payload.storeName = parts[1]
          payload.key = parts.slice(2).join(' > ')
        }
      }

      await sendMessage('proxy-set-storage', payload, 'background')
    }
    catch (err) {
      if (isFirefox) {
        const payload: any = {
          type: 'native-proxy-set-storage',
          tabId: tab.id,
          storageType: currentType.value,
          key: selectedKey.value,
          value: selectedValue.value,
        }

        if (currentType.value === 'indexeddb') {
          const parts = selectedKey.value.split(' > ')
          if (parts.length >= 3) {
            payload.dbName = parts[0]
            payload.storeName = parts[1]
            payload.key = parts.slice(2).join(' > ')
          }
        }

        await browser.runtime.sendMessage(payload)
      }
      else {
        throw err
      }
    }

    // 更新本地数据
    items.value[selectedKey.value] = selectedValue.value
    items.value = { ...items.value }

    // 重新计算存储大小
    calculateStorageSize()
  }
  else if (currentType.value === 'cookies') {
    try {
      const url = new URL(currentUrl.value)
      await browser.cookies.set({
        url: currentUrl.value,
        name: selectedKey.value,
        value: selectedValue.value,
        domain: url.hostname,
      })
    }
    catch {
      console.warn('[Sidepanel] Direct cookie set failed, trying background fallback...')
      await sendMessage('set-cookie', { url: currentUrl.value, name: selectedKey.value, value: selectedValue.value }, 'background')
    }
    await refresh()
  }
}

async function confirmClearAll() {
  showClearConfirm.value = false
  showToast('正在清除数据...', 'info')
  await handleClearAll()
}

async function handleClearAll() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })

  if (!tab?.id || !tab.url) {
    showToast('无法获取当前标签页信息，请刷新页面后重试', 'error')
    return
  }

  try {
    if (currentType.value === 'local' || currentType.value === 'session' || currentType.value === 'indexeddb') {
      // 清除存储
      let response: any
      try {
        const payload: any = {
          tabId: tab.id,
          storageType: currentType.value,
        }

        if (currentType.value === 'indexeddb' && selectedKey.value) {
          const parts = selectedKey.value.split(' > ')
          if (parts.length >= 2) {
            payload.dbName = parts[0]
            payload.storeName = parts[1]
          }
        }

        response = await sendMessage('proxy-clear-storage', payload, 'background')
      }
      catch (err) {
        if (isFirefox) {
          const payload: any = {
            type: 'native-proxy-clear-storage',
            tabId: tab.id,
            storageType: currentType.value,
          }

          if (currentType.value === 'indexeddb' && selectedKey.value) {
            const parts = selectedKey.value.split(' > ')
            if (parts.length >= 2) {
              payload.dbName = parts[0]
              payload.storeName = parts[1]
            }
          }

          response = await browser.runtime.sendMessage(payload)
        }
        else {
          throw err
        }
      }

      if (response && response.success === false) {
        showToast(`清除失败: ${response.error}`, 'error')
        return
      }
    }
    else if (currentType.value === 'cookies') {
      // 清除所有 cookies
      try {
        const cookies = await browser.cookies.getAll({ url: tab.url })
        if (Array.isArray(cookies)) {
          for (const cookie of cookies) {
            await browser.cookies.remove({ url: tab.url, name: (cookie as any).name })
          }
        }
      }
      catch {
        console.warn('[Sidepanel] Direct cookie clear failed, trying background fallback...')
        const cookies = await sendMessage('get-cookies', { url: tab.url }, 'background')
        if (Array.isArray(cookies)) {
          for (const cookie of cookies) {
            await sendMessage('delete-cookie', { url: tab.url, name: (cookie as any).name }, 'background')
          }
        }
      }
    }

    showClearConfirm.value = false
    selectedKey.value = ''
    selectedValue.value = ''
    selectedPropertyPath.value = ''

    // 等待一小段时间确保清除完成
    await new Promise(resolve => setTimeout(resolve, 200))
    await refresh(0)
    showToast('成功清除所有数据！', 'success')
  }
  catch {
    showToast(`清除失败`, 'error')
  }
}

function handleTabUpdate(tabId: number, changeInfo: any) {
  if (changeInfo.status === 'complete')
    refresh()
}
const handleTabActivated = () => refresh()

watch(currentType, () => {
  selectedKey.value = ''
  selectedValue.value = ''
  refresh()
})

// 监听 items 变化，重新计算大小
watch(items, () => {
  calculateStorageSize()
})

// 处理键盘事件
function handleKeyDown(e: KeyboardEvent) {
  // 如果正在输入，不处理
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
    return
  }

  // Ctrl + C 复制选中项的 value
  if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
    // 如果用户已经手动选中了页面上的某些文本，则不干预原生的复制行为
    const selection = window.getSelection()
    if (selection && selection.toString().length > 0) {
      return
    }

    if (selectedKey.value && selectedValue.value) {
      navigator.clipboard.writeText(selectedValue.value)
        .then(() => {
          showToast(`已复制 ${selectedKey.value} 的值`, 'success', 2000)
        })
        .catch(() => {
          showToast('复制失败', 'error')
        })
    }
  }
}

onMounted(() => {
  refresh()
  browser.tabs.onUpdated.addListener(handleTabUpdate)
  browser.tabs.onActivated.addListener(handleTabActivated)
  window.addEventListener('keydown', handleKeyDown)

  // 启动时间更新定时器
  updateTime()
  timeInterval = setInterval(updateTime, 1000)

  // 初始计算存储大小
  calculateStorageSize()
})

onUnmounted(() => {
  browser.tabs.onUpdated.removeListener(handleTabUpdate)
  browser.tabs.onActivated.removeListener(handleTabActivated)
  window.removeEventListener('keydown', handleKeyDown)

  // 清除定时器
  if (timeInterval) {
    clearInterval(timeInterval)
  }

  // 清除搜索防抖定时器
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
  }
})
</script>

<template>
  <main class="flex flex-col h-screen bg-gray-50 text-gray-700">
    <!-- Header -->
    <header class="flex items-center gap-1 px-2 py-2 bg-white border-b border-gray-200 flex-shrink-0 relative z-[1000]">
      <!-- Custom Type Dropdown -->
      <div class="relative flex-shrink-0">
        <button
          class="flex items-center gap-1.5 px-2 py-1 rounded hover:bg-gray-100 transition-all text-[12px] font-bold min-w-[80px]"
          @click.stop="showTypeDropdown = !showTypeDropdown"
        >
          <div :class="currentTypeIcon" class="text-sm text-blue-600" />
          <span>{{ currentTypeLabel }}</span>
          <div class="i-carbon-chevron-down text-[10px] opacity-50" />
        </button>

        <!-- Dropdown Menu -->
        <div
          v-if="showTypeDropdown"
          class="absolute top-full left-0 mt-1 bg-white border border-gray-300 rounded shadow-2xl z-[1002] min-w-[140px] overflow-hidden"
          style="filter: drop-shadow(0 10px 20px rgba(0,0,0,0.15));"
        >
          <!-- Session -->
          <button
            class="w-full flex items-center gap-3 px-4 py-2.5 text-xs hover:bg-blue-50 transition-colors text-left border-b border-gray-50"
            :class="{ 'text-blue-700 bg-blue-50 font-bold': currentType === 'session' }" @click="selectType('session')"
          >
            <div
              class="i-carbon-time text-base"
              :class="currentType === 'session' ? 'text-blue-600' : 'text-gray-400'"
            />
            <span class="flex-1">Session</span>
            <div v-if="currentType === 'session'" class="i-carbon-checkmark text-xs text-blue-600" />
          </button>
          <!-- Local -->
          <button
            class="w-full flex items-center gap-3 px-4 py-2.5 text-xs hover:bg-blue-50 transition-colors text-left border-b border-gray-50"
            :class="{ 'text-blue-700 bg-blue-50 font-bold': currentType === 'local' }" @click="selectType('local')"
          >
            <div
              class="i-carbon-data-base text-base"
              :class="currentType === 'local' ? 'text-blue-600' : 'text-gray-400'"
            />
            <span class="flex-1">Local</span>
            <div v-if="currentType === 'local'" class="i-carbon-checkmark text-xs text-blue-600" />
          </button>
          <!-- Cookies -->
          <button
            class="w-full flex items-center gap-3 px-4 py-2.5 text-xs hover:bg-blue-50 transition-colors text-left border-b border-gray-50"
            :class="{ 'text-blue-700 bg-blue-50 font-bold': currentType === 'cookies' }" @click="selectType('cookies')"
          >
            <div
              class="i-carbon-cookie text-base"
              :class="currentType === 'cookies' ? 'text-blue-600' : 'text-gray-400'"
            />
            <span class="flex-1">Cookies</span>
            <div v-if="currentType === 'cookies'" class="i-carbon-checkmark text-xs text-blue-600" />
          </button>
          <!-- IndexedDB -->
          <button
            class="w-full flex items-center gap-3 px-4 py-2.5 text-xs hover:bg-blue-50 transition-colors text-left border-b border-gray-50 last:border-none"
            :class="{ 'text-blue-700 bg-blue-50 font-bold': currentType === 'indexeddb' }"
            @click="selectType('indexeddb')"
          >
            <div
              class="i-carbon-container-software text-base"
              :class="currentType === 'indexeddb' ? 'text-blue-600' : 'text-gray-400'"
            />
            <span class="flex-1">IDB</span>
            <div v-if="currentType === 'indexeddb'" class="i-carbon-checkmark text-xs text-blue-600" />
          </button>
        </div>

        <!-- Click Outside Overlay -->
        <div v-if="showTypeDropdown" class="fixed inset-0 z-[1001]" @click="showTypeDropdown = false" />
      </div>

      <div class="flex-1 relative min-w-0">
        <div class="absolute left-1.5 top-1/2 -translate-y-1/2 i-carbon-search opacity-30 text-[10px]" />
        <input
          v-model="searchQuery" type="text" placeholder="Search..."
          class="w-full pl-5 pr-6 py-1 bg-gray-100 border-none rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none text-gray-900"
          style="caret-color: #2563eb;"
        >
        <button
          v-show="searchQuery"
          class="absolute right-1 top-1/2 -translate-y-1/2 p-0.5 hover:bg-gray-300 rounded-full transition-colors bg-gray-200"
          @click="clearSearch"
        >
          <div class="i-carbon-close text-[10px]" />
        </button>
      </div>

      <div class="flex gap-0.5 flex-shrink-0">
        <button
          class="p-1.5 hover:bg-gray-100 rounded text-gray-600" title="Copy from other tabs"
          @click="openCopyTabsModal"
        >
          <div class="i-carbon-copy-file text-sm" />
        </button>
        <button class="p-1.5 hover:bg-gray-100 rounded text-blue-600" title="导出当前" @click="showExportModal = true">
          <div class="i-carbon-export text-sm" />
        </button>
        <button class="p-1.5 hover:bg-gray-100 rounded text-indigo-600" title="导出全部" @click="showExportAllModal = true">
          <div class="i-carbon-vmdk-disk text-sm" />
        </button>
        <button class="p-1.5 hover:bg-gray-100 rounded text-green-600" title="导入" @click="showImportModal = true">
          <div class="i-carbon-document-add text-sm" />
        </button>
        <button class="p-1.5 hover:bg-gray-100 rounded" title="Refresh" @click="() => refresh(0)">
          <div class="i-carbon-renew text-sm" />
        </button>
      </div>
    </header>

    <!-- Clear Confirmation Modal -->
    <div
      v-if="showClearConfirm" class="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
      @click.self="showClearConfirm = false"
    >
      <div class="bg-white rounded-lg shadow-xl p-6 max-w-sm mx-4">
        <div class="flex items-start gap-3 mb-4">
          <div class="i-carbon-warning text-2xl text-orange-500 flex-shrink-0" />
          <div>
            <h3 class="text-lg font-bold text-gray-900 mb-2">
              清除所有数据
            </h3>
            <p class="text-sm text-gray-600">
              确定要清除当前网站的所有
              <span class="font-bold text-red-600">
                {{ currentType === 'local' ? 'Local Storage' : currentType === 'session' ? 'Session Storage' : 'Cookies'
                }}
              </span>
              数据吗？
            </p>
            <p class="text-xs text-gray-500 mt-2">
              此操作不可撤销！
            </p>
          </div>
        </div>
        <div class="flex gap-2 justify-end">
          <button
            class="px-4 py-2 text-sm bg-gray-200 text-gray-700 rounded hover:bg-gray-300 transition-colors"
            @click="showClearConfirm = false"
          >
            取消
          </button>
          <button
            class="px-4 py-2 text-sm bg-red-600 text-white rounded hover:bg-red-700 transition-colors font-bold"
            @click="confirmClearAll"
          >
            确认清除
          </button>
        </div>
      </div>
    </div>

    <!-- Copy from Tabs Modal -->
    <div
      v-if="showCopyTabsModal" class="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
      @click.self="showCopyTabsModal = false"
    >
      <div class="bg-white rounded-lg shadow-xl w-full max-w-2xl mx-4 flex flex-col max-h-[80vh]">
        <!-- Header -->
        <div class="flex items-center justify-between p-4 border-b border-gray-200">
          <h3 class="text-lg font-bold text-gray-900">
            复制自标签页
          </h3>
          <button class="p-1 hover:bg-gray-100 rounded" @click="showCopyTabsModal = false">
            <div class="i-carbon-close text-lg" />
          </button>
        </div>

        <!-- Tab List -->
        <div class="flex-1 overflow-y-auto p-2">
          <div v-if="allTabs.length === 0" class="text-center text-gray-400 py-8">
            没有找到其他标签页
          </div>
          <button
            v-for="tab in allTabs" :key="tab.id"
            class="w-full text-left p-3 rounded border transition-colors mb-2 group relative" :class="[
              tab.id === currentTabId
                ? 'bg-blue-50 border-blue-200 cursor-not-allowed opacity-80 current-tab-item'
                : 'hover:bg-gray-50 border-transparent hover:border-blue-200 cursor-pointer',
            ]" :disabled="tab.id === currentTabId" @click="handleTabSelect(tab.id)"
          >
            <div class="flex items-center justify-between gap-2 mb-1">
              <div
                class="font-medium text-sm truncate"
                :class="tab.id === currentTabId ? 'text-blue-700' : 'text-gray-900'"
              >
                {{ tab.title }}
              </div>
              <div
                v-if="tab.id === currentTabId"
                class="flex-shrink-0 px-1.5 py-0.5 bg-blue-600 text-white text-[9px] font-bold rounded uppercase tracking-wider"
              >
                当前标签
              </div>
            </div>
            <div class="text-xs truncate" :class="tab.id === currentTabId ? 'text-blue-500' : 'text-gray-500'">
              {{ tab.url }}
            </div>
          </button>
        </div>
      </div>
    </div>

    <!-- Copy Confirm Modal -->
    <div
      v-if="showCopyConfirmModal"
      class="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[60]"
      @click.self="showCopyConfirmModal = false"
    >
      <div class="bg-white rounded-lg shadow-xl w-96 overflow-hidden flex flex-col">
        <!-- Header -->
        <div class="flex items-center justify-between p-4 border-b border-gray-200 bg-blue-50">
          <h3 class="text-lg font-bold text-blue-800">
            确认复制
          </h3>
          <button class="p-1 hover:bg-blue-100 rounded text-blue-800" @click="showCopyConfirmModal = false">
            <div class="i-carbon-close text-lg" />
          </button>
        </div>

        <!-- Content -->
        <div class="p-6">
          <p class="text-sm text-gray-700 mb-4">
            您想要复制哪种数据？
          </p>

          <div class="flex flex-col gap-3">
            <!-- Copy Current Type -->
            <button
              class="w-full py-3 bg-blue-600 text-white rounded hover:bg-blue-700 font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
              @click="copyTargetTabId && copyCurrentTypeFromTab(copyTargetTabId)"
            >
              <div class="i-carbon-copy text-sm" />
              仅复制当前类型 ({{ currentTypeLabel }})
            </button>

            <div class="flex items-center gap-2 my-1">
              <div class="flex-1 h-px bg-gray-200" />
              <span class="text-[10px] text-gray-400 font-bold uppercase">或</span>
              <div class="flex-1 h-px bg-gray-200" />
            </div>

            <!-- Copy All Types -->
            <button
              class="w-full py-3 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 font-bold flex items-center justify-center gap-2 transition-colors"
              @click="copyTargetTabId && copyAllTypesFromTab(copyTargetTabId)"
            >
              <div class="i-carbon-copy-all text-sm" />
              复制全部类型
            </button>

            <p class="text-xs text-gray-500 mt-2 text-center">
              包括 SessionStorage、LocalStorage、IndexedDB 和 Cookies
            </p>
          </div>
        </div>

        <!-- Footer -->
        <div class="p-4 border-t border-gray-200 bg-gray-50">
          <button
            class="w-full py-2 text-gray-600 hover:text-gray-800 font-medium text-sm"
            @click="showCopyConfirmModal = false"
          >
            取消
          </button>
        </div>
      </div>
    </div>

    <!-- Export Modal -->
    <div
      v-if="showExportModal" class="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
      @click.self="showExportModal = false"
    >
      <div class="bg-white rounded-lg shadow-xl w-80 overflow-hidden flex flex-col">
        <!-- Header -->
        <div class="flex items-center justify-between p-4 border-b border-gray-200 bg-blue-50">
          <h3 class="text-lg font-bold text-blue-800">
            导出当前 ({{ currentType }})
          </h3>
          <button class="p-1 hover:bg-blue-100 rounded text-blue-800" @click="showExportModal = false">
            <div class="i-carbon-close text-lg" />
          </button>
        </div>

        <!-- Content -->
        <div class="p-6">
          <div class="flex flex-col gap-3">
            <button
              class="w-full py-3 bg-blue-600 text-white rounded hover:bg-blue-700 font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
              @click="handleExportAction('current', 'clipboard')"
            >
              <div class="i-carbon-copy text-sm" /> 导出到剪贴板
            </button>
            <div class="flex items-center gap-2 my-1">
              <div class="flex-1 h-px bg-gray-200" />
              <span class="text-[10px] text-gray-400 font-bold uppercase">或</span>
              <div class="flex-1 h-px bg-gray-200" />
            </div>
            <button
              class="w-full py-3 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 font-bold flex items-center justify-center gap-2 transition-colors"
              @click="handleExportAction('current', 'file')"
            >
              <div class="i-carbon-document-download text-sm" /> 导出为文件
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Export All Modal -->
    <div
      v-if="showExportAllModal" class="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
      @click.self="showExportAllModal = false"
    >
      <div class="bg-white rounded-lg shadow-xl w-80 overflow-hidden flex flex-col">
        <!-- Header -->
        <div class="flex items-center justify-between p-4 border-b border-gray-200 bg-indigo-50">
          <h3 class="text-lg font-bold text-indigo-800">
            导出全部数据
          </h3>
          <button class="p-1 hover:bg-indigo-100 rounded text-indigo-800" @click="showExportAllModal = false">
            <div class="i-carbon-close text-lg" />
          </button>
        </div>

        <!-- Content -->
        <div class="p-6">
          <div class="flex flex-col gap-3">
            <button
              class="w-full py-3 bg-indigo-600 text-white rounded hover:bg-indigo-700 font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
              @click="handleExportAction('all', 'clipboard')"
            >
              <div class="i-carbon-copy text-sm" /> 导出全部到剪贴板
            </button>
            <div class="flex items-center gap-2 my-1">
              <div class="flex-1 h-px bg-gray-200" />
              <span class="text-[10px] text-gray-400 font-bold uppercase">或</span>
              <div class="flex-1 h-px bg-gray-200" />
            </div>
            <button
              class="w-full py-3 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 font-bold flex items-center justify-center gap-2 transition-colors"
              @click="handleExportAction('all', 'file')"
            >
              <div class="i-carbon-document-download text-sm" /> 导出全部为文件
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Import Modal -->
    <div
      v-if="showImportModal" class="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
      @click.self="showImportModal = false"
    >
      <div class="bg-white rounded-lg shadow-xl w-80 overflow-hidden flex flex-col">
        <!-- Header -->
        <div class="flex items-center justify-between p-4 border-b border-gray-200 bg-green-50">
          <h3 class="text-lg font-bold text-green-800">
            导入数据
          </h3>
          <button class="p-1 hover:bg-green-100 rounded text-green-800" @click="showImportModal = false">
            <div class="i-carbon-close text-lg" />
          </button>
        </div>

        <!-- Content -->
        <div class="p-6">
          <p class="text-xs text-gray-500 mb-6">
            导入将合并现有数据，同名 Key 会被覆盖。请确保数据格式正确。
          </p>
          <div class="flex flex-col gap-3">
            <button
              class="w-full py-3 bg-green-600 text-white rounded hover:bg-green-700 font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
              @click="handleImportAction('clipboard')"
            >
              <div class="i-carbon-paste text-sm" /> 从剪贴板导入
            </button>
            <div class="flex items-center gap-2 my-1">
              <div class="flex-1 h-px bg-gray-200" />
              <span class="text-[10px] text-gray-400 font-bold uppercase">或</span>
              <div class="flex-1 h-px bg-gray-200" />
            </div>
            <button
              class="w-full py-3 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 font-bold flex items-center justify-center gap-2 transition-colors"
              @click="handleImportAction('file')"
            >
              <div class="i-carbon-document-add text-sm" /> 从文件导入
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Content Split View -->
    <div class="flex-1 flex overflow-hidden content-split-view relative">
      <!-- Left: List -->
      <div
        class="flex flex-col border-r border-gray-200 bg-white left-list-panel overflow-hidden"
        :style="{ width: `${leftPanelWidth}%` }"
      >
        <div class="flex items-center justify-between px-3 py-2 bg-gray-50 border-b border-gray-200 h-[48px]">
          <button
            class="text-[10px] text-gray-500 hover:text-blue-600 uppercase font-bold flex items-center gap-1"
            @click="isExpanded = !isExpanded"
          >
            <div :class="isExpanded ? 'i-carbon-chevron-up' : 'i-carbon-chevron-down'" class="text-[8px]" />
            {{ isExpanded ? 'Collapse All' : 'Expand All' }}
          </button>
          <button class="p-1 hover:bg-red-100 rounded text-red-600" title="Clear All" @click="showClearConfirm = true">
            <div class="i-carbon-trash-can text-sm" />
          </button>
        </div>
        <StorageTree
          class="flex-1" :items="filteredItems" :selected-key="selectedKey" :expand-all="isExpanded"
          :matched-paths="matchedPaths" @select="handleSelect" @delete="handleDelete" @copy="handleCopyKey"
        />
      </div>

      <!-- Resizer handle -->
      <div
        class="resizer-handle w-[4px] h-full cursor-col-resize absolute top-0 bottom-0 z-50 hover:bg-blue-400 transition-colors"
        :class="{ 'bg-blue-500': isResizing }" :style="{ left: `${leftPanelWidth}%` }" @mousedown="startResizing"
      />

      <!-- Right: Editor -->
      <div class="flex flex-col bg-white right-editor-panel overflow-hidden flex-1">
        <ValueEditor
          v-model="selectedValue" class="flex-1"
          :title="selectedPropertyPath ? `${selectedKey}.${selectedPropertyPath}` : selectedKey" @save="handleSave"
        />
      </div>
    </div>

    <!-- Footer -->
    <footer
      class="px-2 py-1 bg-gray-50 border-t border-gray-200 flex justify-between items-center text-[9px] text-gray-400 flex-shrink-0 overflow-hidden whitespace-nowrap"
    >
      <span class="truncate mr-2">{{ Object.keys(items).length }} items</span>
      <span class="truncate">{{ currentTime }} | {{ formatBytes(storageSize.current) }}</span>
    </footer>

    <!-- Toast Container -->
    <div class="fixed top-4 right-4 z-[2000] flex flex-col gap-2">
      <Toast
        v-for="toast in toasts" :key="toast.id" :message="toast.message" :type="toast.type"
        :duration="toast.duration" @close="removeToast(toast.id)"
      />
    </div>
    <!-- Hidden File Input for Import -->
    <input id="import-file-input" type="file" accept=".json" class="hidden" @change="handleFileChange">
  </main>
</template>

<style>
body {
  margin: 0;
  cursor: default;
}

/* 默认双栏布局 */
.left-list-panel {
  flex-shrink: 0;
}

.resizer-handle {
  transform: translateX(-2px);
}

.right-editor-panel {
  display: flex;
}

/* 当宽度小于等于 450px 时，隐藏右侧编辑框和拖拽条 */
@media (max-width: 450px) {

  .right-editor-panel,
  .resizer-handle {
    display: none !important;
  }

  .left-list-panel {
    width: 100% !important;
    border-right: none;
  }
}

/* 增强鼠标指针可见性 */
input,
textarea {
  cursor: text !important;
}

button {
  cursor: pointer !important;
}

select {
  cursor: pointer !important;
}

/* 为所有可点击元素增强鼠标指针 */
.cursor-pointer {
  cursor: pointer !important;
}

/* 鼠标悬浮时添加视觉反馈 */
input:hover,
textarea:hover {
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2) !important;
  transition: box-shadow 0.15s ease;
}

button:hover {
  filter: brightness(0.95);
  transition: filter 0.15s ease;
}
</style>
