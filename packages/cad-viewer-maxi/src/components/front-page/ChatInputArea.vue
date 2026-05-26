<template>
  <div class="input-section">
    <div v-if="tag" class="project-type-tag">
      <span class="project-type-text">{{ tag }}</span>
    </div>
    <div class="chat-input-wrapper">
      <!-- File tag (工程算量 mode) -->
      <div v-if="showFileTag && fileName" class="file-tag-wrapper">
        <div class="file-tag">
          <div class="file-tag-left">
            <svg class="file-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
              <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span class="file-name">{{ fileName }}</span>
          </div>
          <button class="file-tag-close" @click="$emit('remove-file')">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </button>
        </div>
      </div>

      <el-input
        :model-value="modelValue"
        type="textarea"
        :rows="4"
        :placeholder="placeholder"
        resize="none"
        class="chat-input"
        @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
      />

      <!-- Default upload button (算量 mode) -->
      <div v-if="showUploadBtn" class="input-actions">
        <el-button type="default" class="upload-btn" @click="$emit('upload')">
          <el-icon><Paperclip /></el-icon>
          上传图纸
        </el-button>
        <el-tooltip
          v-if="showUploadBtn && (!showFileTag || !fileName)"
          content="请先上传图纸"
          placement="top"
          effect="light"
        >
          <el-button type="primary" class="send-btn send-btn--disabled" disabled>
            <el-icon><Promotion /></el-icon>
            发送
          </el-button>
        </el-tooltip>
        <el-button v-else type="primary" class="send-btn" @click="handleSend">
          <el-icon><Promotion /></el-icon>
          发送
        </el-button>
      </div>

      <!-- QA mode: custom actions slot -->
      <div v-else class="input-actions qa-actions">
        <!-- Slot for QA mode: 施工组织设计 / 招标文件 buttons -->
        <slot name="actions" />
        <el-button type="primary" class="send-btn" @click="handleSend">
          <el-icon><Promotion /></el-icon>
          发送
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Promotion } from '@element-plus/icons-vue'
import { Paperclip } from '@element-plus/icons-vue'

const props = withDefaults(defineProps<{
  modelValue: string
  placeholder?: string
  tag?: string
  showFileTag?: boolean
  fileName?: string
  showUploadBtn?: boolean
}>(), {
  placeholder: '请输入你的需求...',
  tag: '',
  showFileTag: false,
  fileName: '',
  showUploadBtn: true,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'upload': []
  'send': [text: string]
  'remove-file': []
}>()

function handleSend() {
  emit('send', props.modelValue)
}
</script>

<style scoped>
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
  display: flex;
  flex-direction: column;
  gap: 8px;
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
  padding-top: 8px;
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

.send-btn--disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.send-btn--disabled:hover {
  background: #3761ff;
  transform: none;
  box-shadow: none;
}

/* QA mode: align action buttons to the left, send to the right */
.qa-actions {
  justify-content: flex-start;
  gap: 8px;
}

.qa-actions .send-btn {
  margin-left: auto;
}
</style>
