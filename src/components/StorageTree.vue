<script setup lang="ts">
import { ref, watch } from 'vue'
import JsonTreeNode from './JsonTreeNode.vue'

const props = defineProps<{
  items: Record<string, string>
  selectedKey?: string
  expandAll?: boolean
  matchedPaths?: Set<string>
}>()

const emit = defineEmits<{
  (e: 'select', key: string, path?: string): void
  (e: 'delete', key: string): void
  (e: 'copy', text: string): void
}>()

const expandedNodes = ref<Set<string>>(new Set())

// 检查路径是否匹配
function isPathMatched(key: string): boolean {
  if (!props.matchedPaths || props.matchedPaths.size === 0)
    return false
  return props.matchedPaths.has(key)
}

// 递归获取所有可展开的节点 ID
function getAllExpandableNodeIds(obj: any, parentKey: string, currentPath: string = ''): string[] {
  const nodeIds: string[] = []

  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'object' && value !== null) {
      const fullPath = currentPath ? `${currentPath}.${key}` : key
      const nodeId = `${parentKey}.${fullPath}`
      nodeIds.push(nodeId)

      // 递归获取子节点
      const childNodeIds = getAllExpandableNodeIds(value, parentKey, fullPath)
      nodeIds.push(...childNodeIds)
    }
  }

  return nodeIds
}

// 监听 matchedPaths 变化，自动展开包含匹配项的节点
watch(() => props.matchedPaths, (paths) => {
  if (paths && paths.size > 0) {
    const nodesToExpand = new Set<string>()

    // 遍历所有匹配路径，展开其父节点
    paths.forEach((path) => {
      const segments = path.split('.')
      const rootKey = segments[0]

      // 展开根节点
      if (segments.length > 1) {
        nodesToExpand.add(rootKey)

        // 展开所有父路径
        for (let i = 1; i < segments.length; i++) {
          const parentPath = segments.slice(1, i + 1).join('.')
          const nodeId = `${rootKey}.${parentPath}`
          nodesToExpand.add(nodeId)
        }
      }
    })

    expandedNodes.value = nodesToExpand
  }
}, { immediate: true })

// 监听 expandAll 属性变化
watch(() => props.expandAll, (shouldExpand) => {
  if (shouldExpand) {
    // 展开所有 JSON 节点（包括嵌套节点）
    const allNodeIds: string[] = []

    for (const [key, value] of Object.entries(props.items)) {
      if (isJsonValue(value)) {
        // 添加根节点
        allNodeIds.push(key)

        // 递归获取所有嵌套节点
        const parsed = parseJsonValue(value)
        if (parsed) {
          const nestedIds = getAllExpandableNodeIds(parsed, key)
          allNodeIds.push(...nestedIds)
        }
      }
    }

    expandedNodes.value = new Set(allNodeIds)
  }
  else {
    // 收起所有节点
    expandedNodes.value.clear()
  }
})

function toggleExpand(nodeId: string) {
  if (expandedNodes.value.has(nodeId)) {
    expandedNodes.value.delete(nodeId)
  }
  else {
    expandedNodes.value.add(nodeId)
  }
}

function isJsonValue(value: string): boolean {
  try {
    const parsed = JSON.parse(value)
    return typeof parsed === 'object' && parsed !== null
  }
  catch {
    return false
  }
}

function parseJsonValue(value: string): any {
  try {
    return JSON.parse(value)
  }
  catch {
    return null
  }
}

function handleItemClick(key: string, value: string) {
  const isJson = isJsonValue(value)
  if (isJson) {
    toggleExpand(key)
  }
  emit('select', key)
}

// 双击复制 key
async function handleDoubleClick(key: string) {
  try {
    await navigator.clipboard.writeText(key)
    emit('copy', key)
  }
  catch (error) {
    console.error('[StorageTree] Failed to copy key:', error)
  }
}
</script>

<template>
  <div class="flex flex-col overflow-y-auto">
    <template v-for="(value, key) in items" :key="key">
      <!-- Root Item -->
      <div
        class="group flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-gray-100" :class="{
          'bg-blue-50 text-blue-600': selectedKey === key,
          'bg-yellow-50': isPathMatched(key as string) && selectedKey !== key,
        }" @click="handleItemClick(key as string, value)" @dblclick="handleDoubleClick(key as string)"
      >
        <div class="flex items-center gap-2 truncate flex-1">
          <!-- Expand/Collapse Icon for JSON -->
          <div
            v-if="isJsonValue(value)"
            :class="expandedNodes.has(key as string) ? 'i-carbon-chevron-down' : 'i-carbon-chevron-right'"
            class="text-xs opacity-50 flex-shrink-0"
          />
          <div v-else class="i-carbon-document text-sm opacity-50 flex-shrink-0" />
          <span class="text-sm truncate font-medium" :title="key as string">{{ key }}</span>
        </div>
        <button
          class="hidden group-hover:block p-1 hover:text-red-500 flex-shrink-0"
          @click.stop="$emit('delete', key)"
        >
          <div class="i-carbon-trash-can text-sm" />
        </button>
      </div>

      <!-- Nested JSON Properties (Recursive) -->
      <template v-if="isJsonValue(value) && expandedNodes.has(key as string)">
        <JsonTreeNode
          v-for="(childValue, childKey) in parseJsonValue(value)" :key="childKey"
          :parent-key="key as string" :node-key="String(childKey)" :value="childValue" path="" :level="1"
          :expanded-nodes="expandedNodes" :matched-paths="matchedPaths"
          @select="(path) => emit('select', key as string, path)" @toggle="toggleExpand"
        />
      </template>
    </template>
  </div>
</template>
