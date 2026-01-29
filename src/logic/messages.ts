import type { ProtocolWithReturn } from 'webext-bridge'

declare module 'webext-bridge' {
  export interface ProtocolMap {
    'tab-prev': { title: string | null }
    'get-current-tab': ProtocolWithReturn<undefined, { title?: string }>
    'get-storage-data': ProtocolWithReturn<{ storageType: 'local' | 'session' | 'indexeddb', key?: string }, any>
    'set-storage-data': ProtocolWithReturn<{ storageType: 'local' | 'session' | 'indexeddb', key: string, value: any, dbName?: string, storeName?: string }, { success: boolean }>
    'delete-storage-data': ProtocolWithReturn<{ storageType: 'local' | 'session' | 'indexeddb', key: string, dbName?: string, storeName?: string }, { success: boolean }>
    'clear-storage': ProtocolWithReturn<{ storageType: 'local' | 'session' | 'indexeddb', dbName?: string, storeName?: string }, { success: boolean, cleared: number, remaining: number }>
    'get-cookies': { url: string }
    'set-cookie': { url: string, name: string, value: string }
    'delete-cookie': { url: string, name: string }
    'proxy-get-storage': ProtocolWithReturn<{ tabId: number, storageType: 'local' | 'session' | 'indexeddb' }, any>
    'proxy-set-storage': ProtocolWithReturn<{ tabId: number, storageType: 'local' | 'session' | 'indexeddb', key: string, value: any, dbName?: string, storeName?: string }, { success: boolean }>
    'proxy-delete-storage': ProtocolWithReturn<{ tabId: number, storageType: 'local' | 'session' | 'indexeddb', key: string, dbName?: string, storeName?: string }, { success: boolean }>
    'proxy-clear-storage': ProtocolWithReturn<{ tabId: number, storageType: 'local' | 'session' | 'indexeddb', dbName?: string, storeName?: string }, { success: boolean, cleared: number, remaining: number }>
    'proxy-ping': ProtocolWithReturn<{ tabId: number }, string>
    'ping': ProtocolWithReturn<undefined, string>
  }
}
