<script setup lang="ts">
import BimViewer from './BimViewer.vue'

const props = defineProps<{
  modelValue: boolean
  ifcUrl?: string | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  close: []
}>()
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="BIM 模型查看"
    :fullscreen="true"
    :close-on-click-modal="false"
    class="bim-viewer-dialog"
    @update:model-value="emit('update:modelValue', $event)"
    @close="emit('close')"
  >
    <BimViewer
      :ifc-url="props.ifcUrl"
      @back="emit('close')"
    />
  </el-dialog>
</template>

<style scoped>
:deep(.bim-viewer-dialog) {
  margin: 0 !important;
  padding: 0 !important;
  max-width: 100vw;
  width: 100vw;
  height: 100vh;
  max-height: 100vh;
}

:deep(.bim-viewer-dialog .el-dialog__header) {
  display: none;
}

:deep(.bim-viewer-dialog .el-dialog__body) {
  padding: 0;
  margin: 0;
  width: 100%;
  height: 100%;
  max-height: 100vh;
  overflow: hidden;
}

:deep(.bim-viewer-dialog .el-dialog) {
  margin: 0;
  border-radius: 0;
  overflow: hidden;
}
</style>
