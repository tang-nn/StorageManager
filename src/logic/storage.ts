import { useWebExtensionStorage } from '~/composables/useWebExtensionStorage'

export const defaultFonts = ['monospace', 'sans-serif', 'serif']

export const { data: webextName, dataReady: storageDemoReady } = useWebExtensionStorage('webext-name', 'StorageManager')
export const { data: customFonts } = useWebExtensionStorage('custom-fonts', defaultFonts)
