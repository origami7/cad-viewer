<template>
  <el-container class="dashboard-container">
    <el-main class="dashboard-content">
      <div class="main-wrapper">
        <WelcomeSection
          title="今天我可以帮你完成哪些工程算量呢？"
          guest-title="登录后即可开始使用工程算量服务"
        />

        <FeatureCards
          :cards="quantityCards"
          @card-click="handleCardClick"
        />

        <ChatInputArea
          v-model="inputText"
          :tag="selectedFile ? displayProjectTypes : ''"
          :show-file-tag="!!selectedFile"
          :file-name="selectedFile?.file.name ?? ''"
          :show-upload-btn="true"
          placeholder="请输入你的工程算量需求..."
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
    :regions="regions"
    :calculation-rules="calculationRules"
    :list-libraries="listLibraries"
    :quota-libraries="quotaLibraries"
    :loading-regions="loadingRegions"
    :loading-calculation-rules="loadingCalculationRules"
    :loading-list-libraries="loadingListLibraries"
    :loading-quota-libraries="loadingQuotaLibraries"
    @confirm="handleGuideDialogConfirm"
    @cancel="handleGuideDialogCancel"
    @region-change="loadDependentDicts"
  />

  <UploadInstructionsModal
    v-model:visible="instructionsDialogVisible"
    :uploading="uploading"
    @confirm="handleInstructionsFileConfirm"
    @cancel="handleInstructionsDialogCancel"
  />
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'

import FeatureCards from '@/components/front-page/FeatureCards.vue'
import WelcomeSection from '@/components/front-page/WelcomeSection.vue'
import ChatInputArea from '@/components/front-page/ChatInputArea.vue'
import UploadGuideModal from '@/components/front-page/Modals/UploadGuideModal.vue'
import UploadInstructionsModal from '@/components/front-page/Modals/UploadInstructionsModal.vue'
import { useUploadFlow, type ProjectConfig } from '@/composables/front-page/useUploadFlow'
import { uploadDwgToOss } from '@/api/dwg'
import type { FeatureCard } from '@/types/front-page'

const emit = defineEmits<{
  (e: 'file-submit', file: File | null, text: string, ossUrl: string, config?: ProjectConfig): void
  (e: 'login-required'): void
}>()

const inputText = ref('')
const selectedFile = ref<{ file: File; ossUrl: string } | null>(null)
const uploading = ref(false)

const {
  guideDialogVisible,
  instructionsDialogVisible,
  projectConfig,
  displayProjectTypes,
  regions,
  calculationRules,
  listLibraries,
  quotaLibraries,
  loadingRegions,
  loadingCalculationRules,
  loadingListLibraries,
  loadingQuotaLibraries,
  loadRegions,
  loadDependentDicts,
  openGuideDialog,
  handleGuideDialogConfirm,
  handleGuideDialogCancel,
  handleInstructionsDialogCancel,
} = useUploadFlow()

// Load regions when guide dialog opens
const prevGuideVisible = ref(false)
watch(guideDialogVisible, (val) => {
  if (val && !prevGuideVisible.value) {
    loadRegions()
  }
  prevGuideVisible.value = val
})

// Feature cards data
const quantityCards: FeatureCard[] = [
  {
    title: 'AI一键算量',
    description: 'AI自动识图和算量，告别重复枯燥的人工识别和建模',
    iconName: 'Connection',
    iconBgColor: '#e6f4ff',
    iconColor: '#3761ff',
  },
  {
    title: 'AI一键BIM生模',
    description: 'MAXI大模型解析CAD图纸获取BIM语义信息，一键生模',
    iconName: 'DataLine',
    iconBgColor: '#e6f4ff',
    iconColor: '#3761ff',
  },
  {
    title: 'Al一键组价',
    description: '市场价、信息价入库，大模型自动匹配构件价格',
    iconName: 'Edit',
    iconBgColor: '#e6f4ff',
    iconColor: '#3761ff',
  },
]

function handleCardClick(card: FeatureCard) {
  inputText.value = `请帮我进行${card.title}`
}

function handleUploadClick() {
  openGuideDialog()
}

function handleSend(text: string) {
  if (!selectedFile.value) return
  emit('file-submit', selectedFile.value.file, text, selectedFile.value.ossUrl, projectConfig)
  inputText.value = ''
  selectedFile.value = null
}

function handleRemoveFile() {
  selectedFile.value = null
  inputText.value = ''
}

async function handleInstructionsFileConfirm(file: File | null) {
  if (!file) return

  uploading.value = true
  let ossUrl: string | undefined

  try {
    ossUrl = await uploadDwgToOss(file)
    selectedFile.value = { file, ossUrl }
    const typeText = displayProjectTypes.value.replace(/专业$/, '')
    inputText.value = `请帮我进行${typeText}算量`
    ElMessage.success('文件已选择，请填写需求后发送')
  }
  catch (err) {
    const msg = err instanceof Error ? err.message : '文件上传失败'
    ElMessage.error(msg)
  }
  finally {
    uploading.value = false
    instructionsDialogVisible.value = false
  }
}
</script>

<script lang="ts">
// Import ref and watch for script setup
import { ref, watch } from 'vue'
export default {}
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
