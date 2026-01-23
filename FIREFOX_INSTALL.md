# Firefox 插件安装指南

## 问题说明

Firefox 正式版不允许安装未签名的扩展，会提示"插件似乎已损坏"。本指南提供两种解决方案。

---

## 方案 1：使用 Firefox Developer Edition（推荐）✅

### 第一步：安装 Firefox Developer Edition

1. 访问官网下载：https://www.mozilla.org/firefox/developer/
2. 安装后打开 Firefox Developer Edition

### 第二步：禁用签名检查

1. 在地址栏输入：`about:config`
2. 点击"接受风险并继续"
3. 搜索：`xpinstall.signatures.required`
4. 将值设置为 **`false`**（双击切换）

### 第三步：构建并打包插件

```bash
# 1. 清理旧文件
pnpm clear

# 2. 构建插件（Firefox 模式）
pnpm build

# 3. 打包为 XPI 文件
pnpm pack:xpi
```

### 第四步：安装插件

1. 在 Firefox Developer Edition 中打开：`about:addons`
2. 点击右上角齿轮图标 ⚙️
3. 选择 **"从文件安装附加组件"**
4. 选择生成的 `StorageManager_v0.0.1.xpi` 文件
5. 点击"添加"确认安装

**✅ 完成！插件已永久安装到 Firefox Developer Edition**

---

## 方案 2：临时加载（开发调试）

### 适用场景
- 快速测试功能
- 频繁修改代码

### 步骤

1. 构建插件：
   ```bash
   pnpm build
   ```

2. 在 Firefox 中打开：`about:debugging#/runtime/this-firefox`

3. 点击 **"临时载入附加组件"**

4. 选择插件目录中的 `extension/manifest.json` 文件

**⚠️ 注意：重启浏览器后需要重新加载**

---

## 方案 3：官方签名（正式发布）

### 适用场景
- 需要在 Firefox 正式版中安装
- 公开发布给用户使用

### 步骤

1. 注册 Mozilla 账户：https://addons.mozilla.org/

2. 提交扩展审核：
   - 登录 https://addons.mozilla.org/developers/
   - 上传打包好的 XPI 文件
   - 等待审核通过（1-7 天）

3. 审核通过后可获得签名版本，可在任何 Firefox 浏览器中安装

---

## 常见问题

### Q1: 为什么 Firefox 正式版无法安装？
**A:** Firefox 从 48 版本开始强制要求所有扩展必须签名。未签名的扩展只能在 Developer Edition、Nightly 或 ESR 版本中通过修改配置安装。

### Q2: 修改 `xpinstall.signatures.required` 有风险吗？
**A:** 在 Developer Edition 中修改此配置是安全的，因为这是专为开发者设计的版本。但不建议在日常使用的 Firefox 正式版中禁用签名检查。

### Q3: 已经构建了 Chrome 版本，如何构建 Firefox 版本？
**A:** 运行以下命令：
```bash
pnpm clear
pnpm build  # 会自动检测并生成 Firefox 兼容的 manifest
pnpm pack:xpi
```

### Q4: 如何验证插件是否正常工作？
**A:**
1. 打开任意网页
2. 点击插件图标或使用侧边栏
3. 应该能看到 SessionStorage、LocalStorage 等存储数据

---

## 技术细节

### manifest.json 中的 Firefox 配置

```json
{
  "browser_specific_settings": {
    "gecko": {
      "id": "storagemanager@local.dev",
      "strict_min_version": "109.0"
    }
  }
}
```

- `id`: 扩展的唯一标识符（必须包含 `@`）
- `strict_min_version`: 支持的最低 Firefox 版本

---

## 推荐工作流程

### 开发阶段
使用 **临时加载** 方式（方案 2），快速迭代测试

### 测试阶段
使用 **Developer Edition 永久安装** 方式（方案 1），验证完整功能

### 发布阶段
提交 **Mozilla 官方签名**（方案 3），供正式版用户使用

---

## 相关资源

- [Firefox Extension Workshop](https://extensionworkshop.com/)
- [MDN WebExtensions 文档](https://developer.mozilla.org/docs/Mozilla/Add-ons/WebExtensions)
- [Firefox Add-ons 签名](https://wiki.mozilla.org/Addons/Extension_Signing)
