<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  data: unknown
  label?: string
  depth?: number
  maxDepth?: number
  arrayLimit?: number
  path?: string[]
  editableRoot?: string
}>()

const emit = defineEmits<{
  (e: 'update', path: string[], value: unknown): void
  (e: 'delete', ifcId: string): void
  (e: 'create'): void
}>()

const depth = computed(() => props.depth ?? 0)
const maxDepth = computed(() => props.maxDepth ?? 30)
const arrayLimit = computed(() => props.arrayLimit ?? 200)
const path = computed(() => props.path ?? [])
const editableRoot = computed(() => props.editableRoot ?? 'data')

const isArray = computed(() => Array.isArray(props.data))
const isObject = computed(
  () => props.data !== null && typeof props.data === 'object' && !isArray.value
)

const entries = computed<Array<[string, unknown]>>(() => {
  if (depth.value >= maxDepth.value) return []
  if (isArray.value) {
    return (props.data as unknown[])
      .slice(0, arrayLimit.value)
      .map((value, index) => [String(index), value])
  }
  if (isObject.value) {
    return Object.entries(props.data as Record<string, unknown>)
  }
  return []
})

const totalCount = computed(() => {
  if (isArray.value) return (props.data as unknown[]).length
  if (isObject.value) return Object.keys(props.data as Record<string, unknown>).length
  return 0
})

const isTruncated = computed(() => {
  if (!isArray.value) return false
  return totalCount.value > arrayLimit.value
})

const rootIfcId = computed(() => {
  if (depth.value !== 0) return null
  if (!isObject.value) return null
  const value = (props.data as Record<string, unknown>)?.ifc_id
  return typeof value === 'string' && value.length > 0 ? value : null
})

const canEdit = computed(() => {
  const root = editableRoot.value
  if (!root) return false
  return path.value[0] === root
})

const editValue = ref('')
const isOpen = ref(false)

const toEditableString = (value: unknown) => {
  if (value === null) return 'null'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  return String(value)
}

const coerceValue = (value: string, original: unknown) => {
  if (original === null) return value === 'null' ? null : value
  if (typeof original === 'number') {
    const parsed = Number(value)
    return Number.isNaN(parsed) ? original : parsed
  }
  if (typeof original === 'boolean') {
    if (value === 'true') return true
    if (value === 'false') return false
    return original
  }
  return value
}

watch(
  () => props.data,
  (value) => {
    editValue.value = toEditableString(value)
  },
  { immediate: true }
)

const commitValue = () => {
  if (!canEdit.value) return
  emit('update', path.value, coerceValue(editValue.value, props.data))
}

const onToggle = (event: Event) => {
  const details = event.target as HTMLDetailsElement
  isOpen.value = details.open
}

const onDeleteRoot = () => {
  if (!rootIfcId.value) return
  emit('delete', rootIfcId.value)
}

const onCreateRoot = () => {
  emit('create')
}
</script>

<template>
  <div class="node">
    <template v-if="isArray || isObject">
      <details class="node-details" @toggle="onToggle">
        <summary class="node-summary">
          <span v-if="label" class="label">{{ label }}:</span>
          <span class="count">({{ totalCount }})</span>
          <span class="summary-spacer"></span>
          <button
            v-if="rootIfcId"
            class="create-btn"
            type="button"
            @click.stop="onCreateRoot"
          >
            Create
          </button>
          <button
            v-if="rootIfcId"
            class="delete-btn"
            type="button"
            @click.stop="onDeleteRoot"
          >
            Delete
          </button>
        </summary>
        <div class="children" v-if="isOpen && depth < maxDepth">
          <JsonTree
            v-for="[key, value] in entries"
            :key="String(key)"
            :label="key"
            :data="value"
            :depth="depth + 1"
            :maxDepth="maxDepth"
            :arrayLimit="arrayLimit"
            :path="[...path, key]"
            @update="(p, v) => emit('update', p, v)"
          />
          <div v-if="isTruncated" class="more">
            Showing first {{ arrayLimit }} of {{ totalCount }} items
          </div>
        </div>
        <div v-else-if="depth >= maxDepth" class="more">Depth limit reached</div>
      </details>
    </template>

    <template v-else>
      <div class="leaf">
        <span v-if="label" class="label">{{ label }}:</span>
        <input
          v-if="canEdit"
          class="value-input"
          type="text"
          v-model="editValue"
          @blur="commitValue"
          @keyup.enter="commitValue"
        />
        <span v-else class="value-text">{{ editValue }}</span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.node {
  font-family: "IBM Plex Mono", monospace;
  font-size: 13px;
  line-height: 1.4;
  color: #ddd;
}

details {
  margin-left: 12px;
}

.node-summary {
  display: flex;
  align-items: center;
  gap: 6px;
}

.summary-spacer {
  flex: 1;
}

.label {
  margin-right: 6px;
  color: #111;
}

.count {
  color: #8a8a8a;
}

.children {
  margin-left: 0;
  padding-left: 0;
  border-left: 1px dashed #444;
}

.leaf {
  margin-left: 0;
}

.more {
  margin-left: 0;
  color: #777;
  font-style: italic;
}

.value-input {
  min-width: 140px;
  padding: 2px 6px;
  border: 1px solid #444;
  border-radius: 3px;
  background: #fff;
  color: #222;
  font-family: inherit;
  font-size: inherit;
}

.value-text {
  min-width: 140px;
  padding: 2px 6px;
  border: 1px solid transparent;
  color: #222;
  font-family: inherit;
  font-size: inherit;
}

.delete-btn {
  padding: 2px 8px;
  border: 1px solid #b33;
  border-radius: 3px;
  background: #d44;
  color: #fff;
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
}

.delete-btn:hover {
  background: #c33;
}

.create-btn {
  padding: 2px 8px;
  border: 1px solid #2f7a2f;
  border-radius: 3px;
  background: #3b8b3b;
  color: #fff;
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
}

.create-btn:hover {
  background: #2f7a2f;
}
</style>
