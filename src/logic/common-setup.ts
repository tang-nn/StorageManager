import { watch } from 'vue'
import type { App } from 'vue'
import { customFonts } from '~/logic/storage'

export function setupApp(app: App) {
  // 应用全局字体优先级
  watch(customFonts, (fonts) => {
    if (fonts && fonts.length > 0)
      document.body.style.fontFamily = fonts.join(', ')
  }, { immediate: true, deep: true })

  // Inject a globally available `$app` object in template
  app.config.globalProperties.$app = {
    context: '',
  }

  // Provide access to `app` in script setup with `const app = inject('app')`
  app.provide('app', app.config.globalProperties.$app)

  // Here you can install additional plugins for all contexts: popup, options page and content-script.
  // example: app.use(i18n)
  // example excluding content-script context: if (context !== 'content-script') app.use(i18n)
}
