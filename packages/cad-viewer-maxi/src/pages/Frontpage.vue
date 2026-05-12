<template>
  <el-container class="dashboard-container">
    <!-- 主内容区 -->
    <el-main class="dashboard-content">
        <div class="main-wrapper">
          <!-- 欢迎头部 -->
          <div class="welcome-section">
            <img class="mascot-icon" src="/cow-icon.png" alt="吉祥物" />
            <h2 v-if="isLoggedIn" class="welcome-subtitle">你好，{{ user.nickname }}</h2>
            <h2 v-else class="welcome-subtitle">你好</h2>
            <h1 class="welcome-title">{{ isLoggedIn ? '今天我可以帮你完成哪些工程算量呢？' : '登录后即可开始使用工程算量服务' }}</h1>
          </div>

          <!-- 功能卡片区 -->
          <div class="features-section">
            <el-row :gutter="24">
              <el-col :span="8">
                <div class="feature-card" @click="handleFeatureClick(0)">
                  <div class="feature-icon primary">
                    <el-icon :size="28"><Connection /></el-icon>
                  </div>
                  <h3 class="feature-title">AI一键算量</h3>
                  <p class="feature-desc">上传图纸自动识别，一键生成精准工程量清单</p>
                </div>
              </el-col>
              <el-col :span="8">
                <div class="feature-card" @click="handleFeatureClick(1)">
                  <div class="feature-icon primary">
                    <el-icon :size="28"><DataLine /></el-icon>
                  </div>
                  <h3 class="feature-title">算量结果可视化</h3>
                  <p class="feature-desc">图表直观展示，分类统计清晰明了</p>
                </div>
              </el-col>
              <el-col :span="8">
                <div class="feature-card" @click="handleFeatureClick(2)">
                  <div class="feature-icon primary">
                    <el-icon :size="28"><Edit /></el-icon>
                  </div>
                  <h3 class="feature-title">支持复核完善</h3>
                  <p class="feature-desc">人工复核调整，确保算量结果准确无误</p>
                </div>
              </el-col>
            </el-row>
          </div>

          <!-- 底部输入框 -->
          <div class="input-section">
            <!-- 项目类型胶囊标签 -->
            <div v-if="selectedFile && displayProjectTypes" class="project-type-tag">
              <span class="project-type-text">{{ displayProjectTypes }}</span>
            </div>
            <div class="chat-input-wrapper">
              <!-- 已选择文件的标签 -->
              <div v-if="selectedFile" class="file-tag-wrapper">
                <div class="file-tag">
                  <div class="file-tag-left">
                    <svg class="file-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
                      <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                    <span class="file-name">{{ selectedFile.name }}</span>
                  </div>
                  <button class="file-tag-close" @click="handleRemoveFile">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                  </button>
                </div>
              </div>
              <el-input
                v-model="inputText"
                type="textarea"
                :rows="4"
                placeholder="请输入你的工程算量需求..."
                resize="none"
                class="chat-input"
              />
              <div class="input-actions">
                <el-button type="default" class="upload-btn" @click="handleUploadClick">
                  <el-icon><Paperclip /></el-icon>
                  上传图纸
                </el-button>
                <el-button type="primary" class="send-btn" @click="handleSend">
                  <el-icon><Promotion /></el-icon>
                  发送
                </el-button>
              </div>
            </div>
          </div>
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
import { Connection, DataLine, Edit, Paperclip, Promotion } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { computed,reactive, ref } from 'vue'

import { isLoggedIn, user } from '@/store'

import UploadGuideModal from '../components/front-page/Modals/UploadGuideModal.vue'
import UploadInstructionsModal from '../components/front-page/Modals/UploadInstructionsModal.vue'

// 输入框内容
const inputText = ref('')

// 已选择的文件（仅用于本地 UI 展示，提交时统一走 store）
const selectedFile = ref<File | null>(null)

// 弹窗显示状态
const guideDialogVisible = ref(false)
const instructionsDialogVisible = ref(false)

// 项目配置
const projectConfig = reactive({
  projectTypes: ['消防工程'],
  region: '江苏省',
  calculationRules: '2024建设工程工程量计算规则',
  listLibrary: '江苏2013安装清单库',
  quotaLibrary: '江苏省安装工程计价表（2014）',
  measurementMode: '清单'
})

// 显示的项目类型胶囊文本
const displayProjectTypes = computed(() => {
  if (projectConfig.projectTypes.length > 0) {
    return projectConfig.projectTypes.join('、') + '专业'
  }
  return ''
})

// 文件上传 input 引用（不再使用，保留用于兼容）
const fileInputRef = ref<HTMLInputElement | null>(null)

// emit 定义
const emit = defineEmits<{
  (e: 'file-submit', file: File | null, text: string, config?: typeof projectConfig): void
  (e: 'login-required'): void
}>()

// 点击上传按钮直接弹出专业选择弹窗
const handleUploadClick = () => {
  if (!isLoggedIn.value) {
    emit('login-required')
    return
  }
  guideDialogVisible.value = true
}

// 移除已选择的文件
const handleRemoveFile = () => {
  selectedFile.value = null
  if (fileInputRef.value) {
    fileInputRef.value.value = ''
  }
}

// 专业选择弹窗确认
const handleGuideDialogConfirm = (config: typeof projectConfig) => {
  Object.assign(projectConfig, config)
  // 关闭专业选择弹窗，打开上传须知弹窗
  guideDialogVisible.value = false
  instructionsDialogVisible.value = true
}

// 专业选择弹窗取消
const handleGuideDialogCancel = () => {
  guideDialogVisible.value = false
}

// 上传须知弹窗确认
const handleInstructionsDialogConfirm = (file: File | null, _dwgResult?: any) => {
  if (file) {
    selectedFile.value = file
    // 根据选择的专业自动填写输入框
    // 例如 "消防工程、给排水工程" -> "请帮我进行消防工程、给排水工程算量"
    const typeText = displayProjectTypes.value.replace(/专业$/, '')
    inputText.value = `请帮我进行${typeText}算量`
    ElMessage.success('文件已选择，请填写需求后发送')
  }
}

// 发送消息
const handleSend = () => {
  if (!isLoggedIn.value) {
    emit('login-required')
    return
  }
  if (!selectedFile.value) {
    ElMessage.warning('请上传图纸文件')
    return
  }
  emit('file-submit', selectedFile.value, inputText.value, projectConfig)
  inputText.value = ''
  selectedFile.value = null
  if (fileInputRef.value) {
    fileInputRef.value.value = ''
  }
}

// 功能卡片点击
const handleFeatureClick = (index: number) => {
  if (!isLoggedIn.value) {
    emit('login-required')
    return
  }
  const features = ['AI一键算量', '算量结果可视化', '支持复核完善']
  console.log('点击功能:', features[index])
}
</script>

<style scoped>
.dashboard-container {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100vh;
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

/* 欢迎头部 */
.welcome-section {
  text-align: center;
}

.mascot-icon {
  width: 80px;
  height: 80px;
  margin-bottom: 16px;
  object-fit: contain;
}

.welcome-subtitle {
  font-size: 20px;
  font-weight: 500;
  color: #666;
  margin: 0 0 8px 0;
}

.welcome-title {
  font-size: 32px;
  font-weight: 700;
  color: #1a1a1a;
  margin: 0;
  line-height: 1.4;
}

/* 功能卡片区 */
.features-section {
  width: 100%;
}

.feature-card {
  background-color: #ffffff;
  border-radius: 16px;
  padding: 28px 24px;
  transition: all 0.3s ease;
  cursor: pointer;
}

.feature-card:hover {
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.1);
  transform: translateY(-4px);
}

.feature-icon {
  width: 56px;
  height: 56px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 16px;
}

.feature-icon.primary {
  background-color: #e6f4ff;
  color: #3761ff;
}

.feature-title {
  font-size: 18px;
  font-weight: 600;
  color: #1a1a1a;
  margin: 0 0 8px 0;
}

.feature-desc {
  font-size: 14px;
  color: #888;
  margin: 0;
  line-height: 1.6;
}

/* 底部输入框 */
.input-section {
  width: 100%;
}

.file-tag-wrapper {
  margin-bottom: 12px;
}

.file-tag {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  max-width: 100%;
  height: 36px;
  padding: 0 12px 0 10px;
  background-color: #F6F8FA;
  border: 1px solid #E2E8F0;
  border-radius: 9999px;
}

.file-tag-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.file-icon {
  color: #64748B;
  flex-shrink: 0;
}

.file-name {
  font-size: 13px;
  color: #0F172A;
  max-width: 200px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.file-tag-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  margin-left: 8px;
  border-radius: 50%;
  border: none;
  background-color: transparent;
  color: #94A3B8;
  cursor: pointer;
  transition: all 0.2s ease;
  flex-shrink: 0;
}

.file-tag-close:hover {
  background-color: #3761ff;
  color: #ffffff;
}

/* 项目类型胶囊标签 */
.project-type-tag {
  display: inline-flex;
  align-items: center;
  margin-bottom: 12px;
  padding: 6px 12px;
  background: linear-gradient(135deg, #3761ff 0%, #5a7fff 100%);
  border-radius: 20px;
  box-shadow: 0 2px 8px rgba(55, 97, 255, 0.25);
}

.project-type-text {
  font-size: 13px;
  font-weight: 500;
  color: #ffffff;
  white-space: nowrap;
}

.chat-input-wrapper {
  background-color: #ffffff;
  border-radius: 20px;
  padding: 16px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
}

.chat-input :deep(.el-textarea) {
  border: none;
}

.chat-input :deep(.el-textarea__inner) {
  border: none !important;
  padding: 8px 12px;
  font-size: 15px;
  line-height: 1.6;
  background: transparent;
  box-shadow: none !important;
  color: #1a1a1a;
}

.chat-input :deep(.el-textarea__inner:focus) {
  box-shadow: none !important;
  border: none !important;
}

.input-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 12px;
  border-top: 1px solid #f0f0f0;
}

.upload-btn {
  color: #666;
  border: none;
  background: transparent;
  padding: 8px 12px;
  font-size: 14px;
  transition: all 0.2s ease;
}

.upload-btn:hover {
  color: #3761ff;
  background: #f0f7ff;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(55, 97, 255, 0.15);
}

.upload-btn:active {
  transform: translateY(0);
  box-shadow: 0 2px 6px rgba(55, 97, 255, 0.1);
}

.send-btn {
  padding: 10px 24px;
  font-size: 15px;
  border-radius: 20px;
  background: #3761ff;
  transition: all 0.2s ease;
}

.send-btn:hover {
  background: #2b4dff;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(55, 97, 255, 0.35);
}

.send-btn:active {
  transform: translateY(0);
  box-shadow: 0 2px 6px rgba(55, 97, 255, 0.25);
}

.send-btn .el-icon {
  margin-right: 6px;
}
</style>
