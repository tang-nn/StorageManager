import process from 'node:process'
import { execSync } from 'node:child_process'
import path from 'node:path'
import fs from 'fs-extra'

// 读取 package.json
const packageJson = fs.readJSONSync(path.resolve(__dirname, '../package.json'))

// 确保使用 displayName 而不是 name
if (!packageJson.displayName) {
  throw new Error('❌ package.json 中缺少 displayName 字段！')
}

const displayName = packageJson.displayName
const version = packageJson.version

// 生成文件名：DisplayName + '_v' + version
const filename = `${displayName}_v${version}`

console.log(`📦 打包文件名: ${filename}`)

// 获取命令行参数，判断打包类型
const packType = process.argv[2] // 'zip' | 'crx' | 'xpi' | 'all'

function packZip() {
  console.log('🔄 正在打包 ZIP...')
  // 删除旧文件
  if (fs.existsSync(`${filename}.zip`)) {
    fs.removeSync(`${filename}.zip`)
  }
  // 打包
  execSync(`jszip-cli add extension/* -o ./${filename}.zip`, { stdio: 'inherit' })
  console.log(`✅ ZIP 打包完成: ${filename}.zip`)
}

function packCrx() {
  console.log('🔄 正在打包 CRX...')
  // 删除旧文件
  if (fs.existsSync(`${filename}.crx`)) {
    fs.removeSync(`${filename}.crx`)
  }
  // 打包
  execSync(`crx pack extension -o ./${filename}.crx`, { stdio: 'inherit' })
  console.log(`✅ CRX 打包完成: ${filename}.crx`)
}

function packXpi() {
  console.log('🔄 正在打包 XPI...')
  // 删除旧文件
  if (fs.existsSync(`${filename}.xpi`)) {
    fs.removeSync(`${filename}.xpi`)
  }
  // 打包（web-ext 会自动将文件名转为小写）
  const webExtFilename = `${displayName.toLowerCase()}_v${version}.xpi`
  execSync(`web-ext build --source-dir ./extension --filename ${webExtFilename} --overwrite-dest --artifacts-dir ./`, { stdio: 'inherit' })

  // 重命名为正确的大小写格式
  if (fs.existsSync(webExtFilename) && webExtFilename !== `${filename}.xpi`) {
    fs.renameSync(webExtFilename, `${filename}.xpi`)
    console.log(`📝 已重命名: ${webExtFilename} → ${filename}.xpi`)
  }

  console.log(`✅ XPI 打包完成: ${filename}.xpi`)
}

// 根据参数执行打包
switch (packType) {
  case 'zip':
    packZip()
    break
  case 'crx':
    packCrx()
    break
  case 'xpi':
    packXpi()
    break
  case 'all':
  default:
    packZip()
    packCrx()
    packXpi()
    break
}
