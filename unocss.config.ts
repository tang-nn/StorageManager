import { defineConfig } from 'unocss/vite'
import { presetAttributify, presetIcons, presetUno, transformerDirectives } from 'unocss'

export default defineConfig({
  presets: [
    presetUno(),
    presetAttributify(),
    presetIcons(),
  ],
  safelist: [
    // 存储类型图标
    'i-carbon-time',
    'i-carbon-container-software',
    'i-carbon-cookie',
    'i-carbon-data-base',
    'i-carbon-help',
    // 导入导出图标
    'i-carbon-upload', // 修改：import 可能是 upload
    'i-carbon-export',
    'i-carbon-paste',
    'i-carbon-document-import',
    'i-carbon-document-download',
    'i-carbon-vmdk-disk',
    // 操作图标
    'i-carbon-copy',
    'i-carbon-copy-file',
    'i-carbon-renew',
    'i-carbon-close',
    'i-carbon-warning',
    'i-carbon-trash-can',
    // 展开折叠图标
    'i-carbon-chevron-up',
    'i-carbon-chevron-down',
    'i-carbon-chevron-right',
    'i-carbon-chevron-left',
    // 数据类型图标
    'i-carbon-document',
    'i-carbon-list',
    'i-carbon-code',
    'i-carbon-quotes',
    'i-carbon-hashtag',
    'i-carbon-checkmark',
    // Toast 提示图标
    'i-carbon-checkmark-filled',
    'i-carbon-close-filled',
    'i-carbon-information-filled',
    'i-carbon-warning-filled',
    // 搜索图标
    'i-carbon-search',
  ],
  transformers: [
    transformerDirectives(),
  ],
})
