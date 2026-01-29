import { onMessage, sendMessage } from 'webext-bridge/background'
import type { Tabs } from 'webextension-polyfill'
import { isFirefox } from '~/env'
import '../logic/messages'

// only on dev mode
if (import.meta.hot) {
  // @ts-expect-error for background HMR
  import('/@vite/client')
  // load latest content script
  import('./contentScriptHMR')
}

// remove or turn this off if you don't use side panel
const USE_SIDE_PANEL = true

// to toggle the sidepanel with the action button in chromium:
if (USE_SIDE_PANEL) {
  // Chrome / Edge
  const sidePanel = (browser as any).sidePanel || (globalThis as any).chrome?.sidePanel
  if (sidePanel) {
    sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch((error: unknown) => console.error(error))
  }
}

// Firefox click action
if (isFirefox) {
  browser.action.onClicked.addListener(() => {
    (browser as any).sidebarAction.open()
  })
}

browser.runtime.onInstalled.addListener((): void => {
  // eslint-disable-next-line no-console
  console.log('Extension installed')
})

let previousTabId = 0

// communication example: send previous tab title from background page
// see shim.d.ts for type declaration
browser.tabs.onActivated.addListener(async ({ tabId }) => {
  if (!previousTabId) {
    previousTabId = tabId
    return
  }

  let tab: Tabs.Tab

  try {
    tab = await browser.tabs.get(previousTabId)
    previousTabId = tabId
  }
  catch {
    return
  }

  // eslint-disable-next-line no-console
  console.log('previous tab', tab)
  sendMessage('tab-prev', { title: tab.title ?? null }, { context: 'content-script', tabId })
})

onMessage('get-current-tab', async () => {
  try {
    const tab = await browser.tabs.get(previousTabId)
    return {
      title: tab?.title,
    }
  }
  catch {
    return {
      title: undefined,
    }
  }
})

onMessage('get-cookies', async ({ data }: any): Promise<any> => {
  return await browser.cookies.getAll({ url: data.url })
})

onMessage('set-cookie', async ({ data }: any): Promise<any> => {
  const url = new URL(data.url)
  return await browser.cookies.set({
    url: data.url,
    name: data.name,
    value: data.value,
    domain: url.hostname,
  })
})

onMessage('delete-cookie', async ({ data }: any): Promise<any> => {
  return await browser.cookies.remove({
    url: data.url,
    name: data.name,
  })
})

// Proxy for Firefox Sidebar
// IMPORTANT: Synchronously register listeners at the top level for MV3
onMessage('proxy-get-storage', async ({ data }: any) => {
  const { tabId, ...payload } = data
  try {
    return await sendMessage('get-storage-data', payload, `content-script@${tabId}`)
  }
  catch (e) {
    console.error('[Background] Proxy Error:', e)
    throw e
  }
})

onMessage('proxy-set-storage', async ({ data }: any) => {
  const { tabId, ...payload } = data
  return await sendMessage('set-storage-data', payload, `content-script@${tabId}`)
})

onMessage('proxy-delete-storage', async ({ data }: any) => {
  const { tabId, ...payload } = data
  return await sendMessage('delete-storage-data', payload, `content-script@${tabId}`)
})

onMessage('proxy-clear-storage', async ({ data }: any) => {
  const { tabId, ...payload } = data
  return await sendMessage('clear-storage', payload, `content-script@${tabId}`)
})

onMessage('proxy-ping', async ({ data }: any) => {
  const { tabId } = data
  return await sendMessage('ping', undefined, `content-script@${tabId}`)
})

// Native Message Proxy Fallback for Firefox Sidebar
if (isFirefox) {
  browser.runtime.onMessage.addListener((message: any, _sender): any => {
    if (message.type === 'native-proxy-get-storage') {
      return browser.tabs.sendMessage(message.tabId, {
        type: 'get-storage-data',
        storageType: message.storageType,
      })
    }
    if (message.type === 'native-proxy-set-storage') {
      return browser.tabs.sendMessage(message.tabId, {
        type: 'set-storage-data',
        storageType: message.storageType,
        key: message.key,
        value: message.value,
      })
    }
    if (message.type === 'native-proxy-delete-storage') {
      return browser.tabs.sendMessage(message.tabId, {
        type: 'delete-storage-data',
        storageType: message.storageType,
        key: message.key,
      })
    }
    if (message.type === 'native-proxy-clear-storage') {
      return browser.tabs.sendMessage(message.tabId, {
        type: 'clear-storage',
        storageType: message.storageType,
      })
    }
    if (message.type === 'native-proxy-ping') {
      return browser.tabs.sendMessage(message.tabId, { type: 'ping' })
    }
    // Return undefined for unhandled messages
    return undefined
  })
}
