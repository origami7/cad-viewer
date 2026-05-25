<template>
  <div ref="scrollRoot" class="conversation-view" @scroll="handleScroll">
    <div class="messages-list">
      <TransitionGroup name="bubble">
        <div v-for="msg in messages" :key="msg.id" class="message-row">
          <MessageBubble
            :role="msg.role"
            :content="msg.content"
            :is-loading="false"
          />
        </div>
      </TransitionGroup>

      <!-- AI 等待中：打字指示器 -->
      <div v-if="sending && messages.length > 0 && messages[messages.length - 1].role === 'user'" class="message-row">
        <MessageBubble role="assistant" content="" :is-loading="true" />
      </div>

      <!-- 首次消息等待中 -->
      <div v-if="sending && messages.length === 0" class="message-row">
        <MessageBubble role="assistant" content="" :is-loading="true" />
      </div>

      <!-- Scroll to bottom button -->
      <Transition name="fade">
        <button v-if="showScrollBtn" class="scroll-bottom-btn" @click="() => scrollToBottom()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 5v14M5 12l7 7 7-7" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
      </Transition>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUpdated, ref, watch } from 'vue'
import MessageBubble from './MessageBubble.vue'
import type { Message } from '@/types/conversation'

const props = defineProps<{
  messages: Message[]
  sending?: boolean
}>()

const scrollRoot = ref<HTMLElement | null>(null)
const showScrollBtn = ref(false)

const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
  nextTick(() => {
    if (!scrollRoot.value) return
    scrollRoot.value.scrollTo({
      top: scrollRoot.value.scrollHeight,
      behavior,
    })
  })
}

watch(
  () => props.messages.length,
  () => {
    const el = scrollRoot.value
    if (!el) return
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    if (distFromBottom < 120) {
      scrollToBottom('smooth')
    }
    else {
      showScrollBtn.value = true
    }
  },
)

onMounted(() => scrollToBottom('instant'))
onUpdated(() => {
  const el = scrollRoot.value
  if (!el) return
  const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
  if (distFromBottom < 80) scrollToBottom('smooth')
})

function handleScroll() {
  const el = scrollRoot.value
  if (!el) return
  showScrollBtn.value = el.scrollHeight - el.scrollTop - el.clientHeight > 120
}
</script>

<style scoped>
.conversation-view {
  flex: 1;
  overflow-y: auto;
  padding: 20px 0;
  scroll-behavior: smooth;
}

.messages-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 24px;
  min-height: 100%;
  position: relative;
}

.message-row {
  display: flex;
}

.message-row:deep(.bubble-user) {
  margin-left: auto;
}

.message-row:deep(.bubble-assistant) {
  margin-right: auto;
}

.scroll-bottom-btn {
  position: sticky;
  bottom: 8px;
  left: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  margin: 0 auto;
  border: none;
  border-radius: 50%;
  background-color: #ffffff;
  color: #666;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
  transition: all 0.2s ease;
}

.scroll-bottom-btn:hover {
  background-color: #f0f7ff;
  color: #3761ff;
  transform: translateY(-1px);
}

.bubble-enter-active {
  transition: all 0.25s ease;
}
.bubble-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.bubble-leave-active {
  transition: all 0.2s ease;
}
.bubble-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
