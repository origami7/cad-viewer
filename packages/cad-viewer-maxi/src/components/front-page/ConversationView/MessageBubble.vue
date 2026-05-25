<template>
  <div :class="['message-bubble', `bubble-${role}`]">
    <!-- Avatar -->
    <div class="bubble-avatar">
      <div v-if="role === 'user'" class="avatar-user">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/>
        </svg>
      </div>
      <div v-else class="avatar-ai">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z"/>
        </svg>
      </div>
    </div>

    <!-- Content -->
    <div class="bubble-content">
      <!-- Loading: typing dots -->
      <div v-if="isLoading" class="typing-indicator">
        <span class="dot" />
        <span class="dot" />
        <span class="dot" />
      </div>

      <!-- Text content -->
      <div v-else class="bubble-text" v-html="renderedContent" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  role: 'user' | 'assistant'
  content: string
  isLoading?: boolean
}>()

const isLoading = computed(() => props.isLoading ?? false)

const renderedContent = computed(() => {
  // 简单的换行处理，避免 XSS
  return props.content
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>')
})
</script>

<style scoped>
.message-bubble {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  max-width: 100%;
}

.bubble-user {
  flex-direction: row-reverse;
}

.bubble-user .bubble-content {
  align-items: flex-end;
}

.bubble-user .bubble-text {
  background-color: #3761ff;
  color: #ffffff;
  border-radius: 16px 16px 4px 16px;
}

.bubble-assistant {
  flex-direction: row;
}

.bubble-assistant .bubble-text {
  background-color: #ffffff;
  color: #1a1a1a;
  border-radius: 16px 16px 16px 4px;
}

.bubble-avatar {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.avatar-user {
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #3761ff 0%, #5a7fff 100%);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar-ai {
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #f0f0f0 0%, #e0e0e0 100%);
  color: #666;
  display: flex;
  align-items: center;
  justify-content: center;
}

.bubble-content {
  display: flex;
  flex-direction: column;
  max-width: 75%;
}

.bubble-text {
  padding: 12px 16px;
  font-size: 14px;
  line-height: 1.7;
  word-break: break-word;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}

/* Typing dots */
.typing-indicator {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 12px 16px;
  background-color: #ffffff;
  border-radius: 16px 16px 16px 4px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: #94a3b8;
  animation: typing-bounce 1.4s ease-in-out infinite;
}

.dot:nth-child(2) { animation-delay: 0.2s; }
.dot:nth-child(3) { animation-delay: 0.4s; }

@keyframes typing-bounce {
  0%, 60%, 100% { transform: translateY(0); }
  30% { transform: translateY(-5px); }
}
</style>
