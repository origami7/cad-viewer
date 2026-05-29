<template>
  <div class="chat-input-wrapper">
    <div class="mode-toggle-bar">
      <span class="mode-toggle-label">模式</span>
      <div class="mode-toggle-group">
        <button
          class="mode-toggle-btn"
          :class="{ 'mode-toggle-btn--active': chatMode === 'text2sql' }"
          @click="chatMode !== 'text2sql' && emit('update:chatMode', 'text2sql')"
        >text2sql</button>
        <button
          class="mode-toggle-btn"
          :class="{ 'mode-toggle-btn--active': chatMode === 'qa' }"
          @click="chatMode !== 'qa' && emit('update:chatMode', 'qa')"
        >图纸问答</button>
      </div>
    </div>
    <el-input
      :model-value="modelValue"
      type="textarea"
      :rows="3"
      :placeholder="placeholder ?? '请输入你的工程算量需求...'"
      resize="none"
      class="chat-input"
      @update:model-value="emit('update:modelValue', $event)"
    />
    <el-button type="primary" class="send-btn" @click="emit('send')">
      <el-icon><Promotion /></el-icon>
      发送
    </el-button>
  </div>
</template>

<script setup lang="ts">
import { Promotion } from '@element-plus/icons-vue'
import type { ChatMode } from '@/types/chat-sidebar'

defineProps<{
  modelValue: string
  chatMode: ChatMode
  placeholder?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:chatMode': [mode: ChatMode]
  'send': []
}>()
</script>

<style scoped>
.chat-input-wrapper {
  background-color: #ffffff;
  border-radius: 12px;
  padding: 16px;
  border: 1px solid #e8e8e8;
  position: relative;
}
.chat-input :deep(.el-textarea) { border: none; }
.chat-input :deep(.el-textarea__inner) {
  border: none !important;
  padding: 8px 12px 32px;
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
.send-btn {
  position: absolute;
  right: 16px;
  bottom: 16px;
  padding: 10px 24px;
  font-size: 15px;
  border-radius: 12px;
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
.send-btn .el-icon { margin-right: 6px; }

/* ── 模式切换栏 ───────────────────────────────────────────────────── */
.mode-toggle-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.mode-toggle-label {
  font-size: 12px;
  color: #999;
  flex-shrink: 0;
}

.mode-toggle-group {
  display: flex;
  background: #f0f0f0;
  border-radius: 8px;
  padding: 2px;
  gap: 2px;
}

.mode-toggle-btn {
  padding: 4px 12px;
  border: none;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  background: transparent;
  color: #666;
  transition: background 0.2s, color 0.2s;
}

.mode-toggle-btn--active {
  background: #ffffff;
  color: #3761ff;
  font-weight: 600;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.1);
}
</style>
