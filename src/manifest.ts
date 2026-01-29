import fs from 'fs-extra'
import type { Manifest } from 'webextension-polyfill'
import type PkgType from '../package.json'
import { isDev, isFirefox, port, r } from '../scripts/utils'

export async function getManifest() {
  const pkg = await fs.readJSON(r('package.json')) as typeof PkgType

  // update this file to update this manifest.json
  // can also be conditional based on your need
  const manifest: Manifest.WebExtensionManifest = {
    manifest_version: 3,
    name: pkg.displayName || pkg.name,
    version: pkg.version,
    description: pkg.description,
    action: {
      default_icon: 'assets/icon-128.png',
      ...(isFirefox ? {} : { default_popup: 'dist/popup/index.html' }),
    },
    options_ui: {
      page: 'dist/options/index.html',
      open_in_tab: true,
    },
    background: isFirefox
      ? {
          scripts: ['dist/background/index.js'],
        }
      : {
          service_worker: 'dist/background/index.js',
        },
    icons: {
      32: 'assets/icon-32.png',
      64: 'assets/icon-64.png',
      128: 'assets/icon-128.png',
    },
    permissions: [
      'tabs',
      'storage',
      'activeTab',
      ...(isFirefox ? [] : ['sidePanel']), // Firefox 不支持 sidePanel
      'cookies',
      'clipboardRead',
      'clipboardWrite',
    ],
    host_permissions: [
      '<all_urls>',
    ],
    content_scripts: [
      {
        matches: [
          '<all_urls>',
        ],
        js: [
          'dist/contentScripts/index.global.js',
        ],
        run_at: 'document_start',
        all_frames: true,
      },
    ],
    web_accessible_resources: [
      {
        resources: ['dist/contentScripts/style.css'],
        matches: ['<all_urls>'],
      },
    ],
    content_security_policy: {
      extension_pages: isDev
        // this is required on dev for Vite script to load
        ? `script-src \'self\' http://localhost:${port}; object-src \'self\'`
        : 'script-src \'self\'; object-src \'self\'',
    },
  }

  // Firefox专用配置：添加扩展ID以支持未签名安装
  // 参考：https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings
  if (isFirefox) {
    (manifest as any).browser_specific_settings = {
      gecko: {
        id: 'storagemanager@xScruffers.github.com',
        strict_min_version: '113.0',
        // Firefox要求所有新扩展必须声明数据收集权限
        // 参考：https://mzl.la/firefox-builtin-data-consent
        data_collection_permissions: {
          required: ['none'], // 不收集任何数据
        },
      },
    }
  }

  // add sidepanel
  if (isFirefox) {
    manifest.sidebar_action = {
      default_panel: 'dist/sidepanel/index.html',
    }
  }
  else {
    // the sidebar_action does not work for chromium based
    (manifest as any).side_panel = {
      default_path: 'dist/sidepanel/index.html',
    }
  }

  // FIXME: not work in MV3
  if (isDev && false) {
    // for content script, as browsers will cache them for each reload,
    // we use a background script to always inject the latest version
    // see src/background/contentScriptHMR.ts
    delete manifest.content_scripts
    manifest.permissions?.push('webNavigation')
  }

  return manifest
}
