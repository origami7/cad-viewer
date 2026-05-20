<template>
  <el-container class="dashboard-container">
    <el-main class="dashboard-content">
      <div class="main-wrapper">
        <WelcomeSection />

        <FeatureCards />

        <ChatInputArea
          v-model="inputText"
          :selected-file="selectedFile?.file ?? null"
          :display-project-types="displayProjectTypes"
          @upload="handleUploadClick"
          @send="handleSend"
          @remove-file="handleRemoveFile"
        />
      </div>
    </el-main>
  </el-container>

  <UploadGuideModal
    v-model:visible="guideDialogVisible"
    :model-value="projectConfig"
    @confirm="handleGuideDialogConfirm"
    @cancel="handleGuideDialogCancel"
  />
  <UploadInstructionsModal
    v-model:visible="instructionsDialogVisible"
    @confirm="handleInstructionsDialogConfirm"
  />
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { ref } from 'vue'

import FeatureCards from '@/components/front-page/FeatureCards.vue'
import WelcomeSection from '@/components/front-page/WelcomeSection.vue'
import ChatInputArea from '@/components/front-page/ChatInputArea.vue'
import UploadGuideModal from '@/components/front-page/Modals/UploadGuideModal.vue'
import UploadInstructionsModal from '@/components/front-page/Modals/UploadInstructionsModal.vue'
import { store } from '@/store'
import { useUploadFlow } from '@/composables/front-page/useUploadFlow'

const emit = defineEmits<{
  (e: 'file-submit', file: File | null, text: string, config?: ReturnType<typeof useUploadFlow>['projectConfig']): void
  (e: 'login-required'): void
}>()

const inputText = ref('')
const selectedFile = ref<{ file: File; ossUrl: string } | null>(null)

const {
  guideDialogVisible,
  instructionsDialogVisible,
  projectConfig,
  displayProjectTypes,
  openGuideDialog,
  handleGuideDialogConfirm,
  handleGuideDialogCancel,
} = useUploadFlow()

function handleUploadClick() {
  openGuideDialog()
}

function handleSend(_text: string, _file: File | null) {
  if (!selectedFile.value) return
  emit('file-submit', selectedFile.value.file, inputText.value, projectConfig)
  inputText.value = ''
  selectedFile.value = null
  store.ossUrl = null
}

function handleRemoveFile() {
  selectedFile.value = null
  store.ossUrl = null
  inputText.value = ''
}

function handleInstructionsDialogConfirm(file: File | null, ossUrl?: string) {
  if (file && ossUrl) {
    selectedFile.value = { file, ossUrl }
    store.ossUrl = ossUrl
    const typeText = displayProjectTypes.value.replace(/专业$/, '')
    inputText.value = `请帮我进行${typeText}算量`
    ElMessage.success('文件已选择，请填写需求后发送')
  }
  instructionsDialogVisible.value = false
}
</script>

<style scoped>
.dashboard-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  background-color: #f6f8fa;
}

.dashboard-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 0;
  overflow: hidden;
}

.main-wrapper {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  padding: 40px 60px;
  max-width: 1200px;
  margin: 0 auto;
  width: 100%;
  gap: 48px;
}
</style>
