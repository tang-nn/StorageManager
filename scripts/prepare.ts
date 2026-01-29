// generate stub index.html files for dev entry
import { execSync } from 'node:child_process'
import fs from 'fs-extra'
import chokidar from 'chokidar'
import { isDev, log, port, r } from './utils'

/**
 * Stub index.html to use Vite in development
 */
async function stubIndexHtml() {
  const views = ['options', 'popup', 'sidepanel']

  for (const view of views) {
    await fs.ensureDir(r(`extension/dist/${view}`))
    let data = await fs.readFile(r(`src/${view}/index.html`), 'utf-8')
    data = data
      .replace('"./main.ts"', `"http://localhost:${port}/${view}/main.ts"`)
      .replace('<div id="app"></div>', '<div id="app">Vite server did not start</div>')
    await fs.writeFile(r(`extension/dist/${view}/index.html`), data, 'utf-8')
    log('PRE', `stub ${view}`)
  }
}

async function copyAssets() {
  const src = r('src/assets')
  const dest = r('extension/assets')

  if (fs.existsSync(src)) {
    await fs.copy(src, dest, { overwrite: true })
    log('PRE', 'assets copied')
  }
}

function writeManifest() {
  execSync('npx esno ./scripts/manifest.ts', { stdio: 'inherit' })
}

async function start() {
  await copyAssets()
  writeManifest()

  if (isDev) {
    stubIndexHtml()
    chokidar.watch(r('src/assets/**/*'))
      .on('change', () => {
        copyAssets()
      })
    chokidar.watch(r('src/**/*.html'))
      .on('change', () => {
        stubIndexHtml()
      })
    chokidar.watch([r('src/manifest.ts'), r('package.json')])
      .on('change', () => {
        writeManifest()
      })
  }
}

start()
