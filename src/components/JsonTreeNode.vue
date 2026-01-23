<script setup lang="ts">
const props = defineProps<{
  parentKey: string
  nodeKey: string
  value: any
  path: string
  level: number
  expandedNodes: Set<string>
  matchedPaths?: Set<string>
}>()

const emit = defineEmits<{
  (e: 'select', path: string): void
  (e: 'toggle', nodeId: string): void
  (e: 'copy', text: string): void
}>()

// 检查当前节点是否匹配搜索
function isMatched(currentPath: string): boolean {
  if (!props.matchedPaths || props.matchedPaths.size === 0)
    return false
  const fullPath = currentPath ? `${currentPath}.${props.nodeKey}` : props.nodeKey
  const absolutePath = `${props.parentKey}.${fullPath}`
  return props.matchedPaths.has(absolutePath)
}

function isExpandable(value: any): boolean {
  return typeof value === 'object' && value !== null
}

function getIcon(value: any): string {
  if (value === null)
    return 'i-carbon-document'
  if (Array.isArray(value))
    return 'i-carbon-list'
  if (typeof value === 'object')
    return 'i-carbon-code'
  if (typeof value === 'string')
    return 'i-carbon-quotes'
  if (typeof value === 'number')
    return 'i-carbon-hashtag'
  if (typeof value === 'boolean')
    return 'i-carbon-checkmark'
  return 'i-carbon-document'
}

function getType(value: any): string {
  if (value === null)
    return 'null'
  if (Array.isArray(value))
    return 'array'
  return typeof value
}

function getPreview(value: any): string {
  if (value === null)
    return 'null'
  if (value === undefined)
    return 'undefined'
  if (typeof value === 'string') {
    return value.length > 30 ? `"${value.substring(0, 30)}..."` : `"${value}"`
  }
  if (typeof value === 'object') {
    if (Array.isArray(value))
      return `[${value.length}]`
    return `{${Object.keys(value).length}}`
  }
  return String(value)
}

function handleClick(key: string, val: any, currentPath: string) {
  const fullPath = currentPath ? `${currentPath}.${key}` : key
  const nodeId = `${props.parentKey}.${fullPath}`

  if (isExpandable(val)) {
    emit('toggle', nodeId)
  }

  emit('select', fullPath)
}

// 双击复制 key（带完整路径）
async function handleDoubleClick(key: string) {
  try {
    // 构建完整路径
    const fullPath = props.path ? `${props.path}.${key}` : key
    const completePath = `${props.parentKey}.${fullPath}`

    await navigator.clipboard.writeText(completePath)
    emit('copy', completePath)
  }
  catch (error) {
    console.error('[JsonTreeNode] Failed to copy key:', error)
  }
}

function isNodeExpanded(key: string, currentPath: string): boolean {
  const fullPath = currentPath ? `${currentPath}.${key}` : key
  const nodeId = `${props.parentKey}.${fullPath}`
  return props.expandedNodes.has(nodeId)
}

function getChildPath(currentPath: string, key: string): string {
  return currentPath ? `${currentPath}.${key}` : key
}
</script>

<template>
  <div>
    <!-- Current Node -->
    <div
      class="group flex items-center justify-between cursor-pointer hover:bg-blue-50"
      :class="{ 'bg-yellow-50': isMatched(path) }"
      :style="{ paddingLeft: `${level * 16 + 16}px`, paddingRight: '12px', paddingTop: '6px', paddingBottom: '6px' }"
      @click="handleClick(nodeKey, value, path)" @dblclick="handleDoubleClick(nodeKey)"
    >
      <div class="flex items-center gap-2 truncate flex-1">
        <!-- Expand/Collapse Icon -->
        <div
          v-if="isExpandable(value)"
          :class="isNodeExpanded(nodeKey, path) ? 'i-carbon-chevron-down' : 'i-carbon-chevron-right'"
          class="text-xs opacity-50 flex-shrink-0"
        />
        <div v-else class="w-3 flex-shrink-0" />

        <!-- Value Icon -->
        <div :class="getIcon(value)" class="text-xs opacity-50 flex-shrink-0" />

        <!-- Key Name -->
        <span class="text-xs truncate font-medium" :title="`${parentKey}.${path ? `${path}.` : ''}${nodeKey}`">{{
          nodeKey }}</span>

        <!-- Type Badge -->
        <span class="text-[10px] text-gray-400 flex-shrink-0">{{ getType(value) }}</span>

        <!-- Value Preview (for non-expandable) -->
        <span v-if="!isExpandable(value)" class="text-[10px] text-gray-500 ml-1 truncate">
          {{ getPreview(value) }}
        </span>
      </div>
    </div>

    <!-- Recursive Children -->
    <template v-if="isExpandable(value) && isNodeExpanded(nodeKey, path)">
      <JsonTreeNode
        v-for="(childValue, childKey) in value" :key="childKey" :parent-key="parentKey"
        :node-key="String(childKey)" :value="childValue" :path="getChildPath(path, nodeKey)" :level="level + 1"
        :expanded-nodes="expandedNodes" :matched-paths="matchedPaths" @select="(p) => $emit('select', p)"
        @toggle="(id) => $emit('toggle', id)" @copy="(text) => $emit('copy', text)"
      />
    </template>
  </div>
</template>
