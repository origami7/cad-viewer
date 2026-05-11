<template>
  <div :class="['chat-sidebar', { collapsed: collapsed }]">
    <!-- 侧边栏顶部操作条 -->
    <div class="sidebar-header">
      <el-icon class="collapse-btn" @click="emit('back')">
        <Back />
      </el-icon>
      <el-button type="primary" circle class="new-task-btn" :icon="Plus" />
    </div>

    <!-- 中间对话与进度流区域 -->
    <div v-if="!collapsed" class="chat-content">
      <div class="chat-messages">
        <!-- 用户消息气泡 -->
        <div v-for="(msg, index) in messages" :key="index" class="message-item user-message">
          <!-- 图纸文件标签 -->
          <div v-if="msg.fileName" class="file-tag">
            <el-icon><Document /></el-icon>
            <span>{{ msg.fileName }}</span>
          </div>
          <!-- 文本气泡 -->
          <div class="message-bubble user-bubble">
            {{ msg.text }}
          </div>
        </div>

        <!-- AI/系统任务进度 -->
        <div v-if="taskProgress.length > 0" class="message-item ai-message">
          <div class="progress-container">
            <el-timeline>
              <el-timeline-item
                v-for="step in taskProgress"
                :key="step.title"
                :type="getStepType(step.status)"
                :hollow="step.status === 'pending'"
                :icon="getStepIcon(step.status)"
              >
                <div class="progress-step">
                  <span class="step-title">{{ step.title }}</span>
                  <!-- 进行中显示进度条 -->
                  <el-progress
                    v-if="step.status === 'running'"
                    :percentage="step.percentage || 0"
                    :stroke-width="6"
                    :show-text="false"
                    class="step-progress"
                  />
                  <span v-if="step.status === 'running'" class="step-percentage">
                    {{ step.percentage }}%
                  </span>
                </div>
                <!-- 次级辅助文本 -->
                <div v-if="step.hint" class="step-hint">
                  {{ step.hint }}
                </div>
              </el-timeline-item>
            </el-timeline>
          </div>
        </div>
      </div>

      <!-- 底部输入框 -->
      <div class="input-section">
        <div class="chat-input-wrapper">
          <!-- 已选择文件的标签 -->
          <div v-if="inputFile" class="file-tag-wrapper">
            <div class="file-tag">
              <div class="file-tag-left">
                <svg class="file-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
                  <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <span class="file-name">{{ inputFile.name }}</span>
              </div>
              <button class="file-tag-close" @click="emit('remove-file')">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </button>
            </div>
          </div>
          <el-input
            :model-value="inputText"
            type="textarea"
            :rows="3"
            placeholder="请输入你的工程算量需求..."
            resize="none"
            class="chat-input"
            @update:model-value="emit('update:inputText', $event)"
          />
          <div class="input-actions">
            <el-button type="default" class="upload-btn" @click="emit('upload')">
              <el-icon><Paperclip /></el-icon>
              上传图纸
            </el-button>
            <el-button type="primary" class="send-btn" @click="emit('send')">
              <el-icon><Promotion /></el-icon>
              发送
            </el-button>
          </div>
        </div>
      </div>
    </div>

    <!-- 隐藏的文件上传 input -->
    <input
      type="file"
      accept=".dwg,.dxf,.pdf"
      style="display: none"
      @change="emit('file-change', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import { Back, Check, Document, Loading,Paperclip, Plus, Promotion } from '@element-plus/icons-vue'

// Message types
export interface ChatMessage {
  fileName?: string
  text: string
}

export interface ProgressStep {
  title: string
  status: 'completed' | 'running' | 'pending'
  percentage?: number
  hint?: string
}

defineProps<{
  collapsed?: boolean
  messages: ChatMessage[]
  taskProgress: ProgressStep[]
  inputText: string
  inputFile: File | null
}>()

const emit = defineEmits<{
  'back': []
  'send': []
  'upload': []
  'remove-file': []
  'update:inputText': [value: string]
  'file-change': [event: Event]
}>()

// Helper functions for progress steps
const getStepType = (status: string) => {
  switch (status) {
    case 'completed':
      return 'success'
    case 'running':
      return 'primary'
    default:
      return 'info'
  }
}

const getStepIcon = (status: string) => {
  switch (status) {
    case 'completed':
      return Check
    case 'running':
      return Loading
    default:
      return undefined
  }
}
</script>

<style scoped>
/* 左侧侧边栏 */
.chat-sidebar {
  width: 380px;
  height: 100vh;
  background-color: #ffffff;
  border-right: 1px solid #e8e8e8;
  display: flex;
  flex-direction: column;
  transition: width 0.3s ease;
  z-index: 100;
  flex-shrink: 0;
}

.chat-sidebar.collapsed {
  width: 56px;
}

/* 侧边栏顶部操作条 */
.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid #f0f0f0;
  height: 56px;
  flex-shrink: 0;
}

.collapse-btn {
  font-size: 20px;
  color: #666;
  cursor: pointer;
  padding: 4px;
  transition: color 0.2s;
}

.collapse-btn:hover {
  color: #1890ff;
}

.new-task-btn {
  width: 32px;
  height: 32px;
}

/* 中间对话与进度区域 */
.chat-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* 用户消息 */
.message-item.user-message {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}

.file-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  background-color: #f0f7ff;
  border: 1px solid #d9ecff;
  border-radius: 6px;
  font-size: 13px;
  color: #1890ff;
}

.file-tag .el-icon {
  font-size: 14px;
}

.message-bubble.user-bubble {
  max-width: 85%;
  padding: 12px 16px;
  background-color: #1890ff;
  color: #ffffff;
  border-radius: 16px 16px 4px 16px;
  font-size: 14px;
  line-height: 1.6;
  word-break: break-word;
}

/* AI/系统进度 */
.message-item.ai-message {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.progress-container {
  max-width: 90%;
  padding: 12px;
  background-color: #fafafa;
  border-radius: 12px;
}

.progress-container :deep(.el-timeline) {
  margin: 0;
  padding-left: 8px;
}

.progress-container :deep(.el-timeline-item__node) {
  background-color: #e8e8e8;
}

.progress-container :deep(.el-timeline-item__tail) {
  border-left-color: #e8e8e8;
}

.progress-step {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.step-title {
  font-size: 14px;
  color: #333;
  font-weight: 500;
}

.step-progress {
  width: 200px;
}

.step-percentage {
  font-size: 12px;
  color: #1890ff;
  font-weight: 500;
}

.step-hint {
  font-size: 12px;
  color: #999;
  margin-top: 4px;
  line-height: 1.5;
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
}

.file-icon {
  color: #1890ff;
  flex-shrink: 0;
}

.file-name {
  font-size: 14px;
  color: #1a1a1a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 200px;
}

.file-tag-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: none;
  background: transparent;
  color: #999;
  cursor: pointer;
  border-radius: 50%;
  transition: all 0.2s;
  padding: 0;
  margin-left: 8px;
}

.file-tag-close:hover {
  background-color: #f0f0f0;
  color: #666;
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
