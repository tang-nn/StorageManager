declare module 'webext-bridge' {
  export interface ProtocolMap {
    'get-storage-data': { type: 'local' | 'session', key?: string }
    'set-storage-data': { type: 'local' | 'session', key: string, value: any }
    'delete-storage-data': { type: 'local' | 'session', key: string }
    'get-cookies': { url: string }
    'set-cookie': { url: string, name: string, value: string }
    'delete-cookie': { url: string, name: string }
  }
}
