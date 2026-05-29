<template>
  <div
    :class="['message-item', `message-item--${msg.role}`]"
  >
    <!-- ── 用户消息 ─────────────────────────────────────────────────────── -->
    <template v-if="msg.role === 'user'">
      <div v-if="msg.fileName" class="file-tag">
        <el-icon><Document /></el-icon>
        <span>{{ msg.fileName }}</span>
      </div>
      <div class="message-bubble user-bubble">
        {{ msg.text }}
      </div>
    </template>

    <!-- ── AI 进度消息 ─────────────────────────────────────────────────── -->
    <template v-else-if="msg.role === 'ai' && msg.isProgress && !msg.qtoCard && !msg.bimCard">
      <!-- 引导文案 -->
      <div class="message-bubble ai-bubble">
        {{ msg.text || '正在进行工程量计算，请稍候...' }}
      </div>

      <slot name="progress" />
    </template>

    <!-- ── AI 工程量清单卡片 ─────────────────────────────────────────── -->
    <template v-else-if="msg.role === 'ai' && msg.qtoCard">
      <slot name="qto-card" />
    </template>

    <!-- ── AI BIM 模型卡片 ────────────────────────────────────────────── -->
    <template v-else-if="msg.role === 'ai' && msg.bimCard">
      <slot name="bim-card" />
    </template>

    <!-- ── AI text2sql 表格结果卡片 ──────────────────────────────────── -->
    <template v-else-if="msg.role === 'ai' && msg.tableCard">
      <slot name="table-card" />
    </template>

    <!-- ── AI 普通文字消息 / 流式消息 ──────────────────────────────── -->
    <template v-else-if="msg.role === 'ai' && !msg.isProgress && !msg.qtoCard && !msg.bimCard && !msg.riskCard">
      <div class="message-bubble ai-bubble">
        {{ msg.text }}
      </div>
      <div v-if="msg.isStreaming" class="streaming-indicator">
        <span class="dot" />
        <span class="dot" />
        <span class="dot" />
      </div>
    </template>

    <!-- ── AI 风险报告卡片 ─────────────────────────────────────────── -->
    <template v-else-if="msg.role === 'ai' && msg.riskCard">
      <slot name="risk-card" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { Document } from '@element-plus/icons-vue'
import type { ChatMessage } from '@/types/chat-sidebar'

defineProps<{
  msg: ChatMessage
}>()
</script>

<style scoped>
.message-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.message-item--user { align-items: flex-end; }
.message-item--ai  { align-items: flex-start; }

.file-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  background-color: #f0f5ff;
  border: 1px solid #d9e4ff;
  border-radius: 8px;
  font-size: 13px;
  color: #3761ff;
}
.file-tag .el-icon { font-size: 14px; }

.message-bubble {
  max-width: 85%;
  padding: 12px 16px;
  border-radius: 12px;
  font-size: 14px;
  line-height: 1.6;
  word-break: break-word;
}
.user-bubble {
  background-color: #3761ff;
  color: #ffffff;
  border-radius: 12px 12px 4px 12px;
}
.ai-bubble {
  background-color: #f0f0f0;
  color: #1a1a1a;
  border-radius: 12px 12px 12px 4px;
}
.message-item--ai .message-bubble.ai-bubble {
  font-size: 13px;
  color: #666;
  background-color: transparent;
  padding: 0 0 8px;
}

/* ── 流式打字动画 ──────────────────────────────────────────────────── */
.streaming-indicator {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 6px;
  padding: 0 4px;
}

.streaming-indicator .dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background-color: #94a3b8;
  animation: typing-bounce 1.4s ease-in-out infinite;
}

.streaming-indicator .dot:nth-child(2) { animation-delay: 0.2s; }
.streaming-indicator .dot:nth-child(3) { animation-delay: 0.4s; }

@keyframes typing-bounce {
  0%, 60%, 100% { transform: translateY(0); }
  30% { transform: translateY(-5px); }
}
</style>
