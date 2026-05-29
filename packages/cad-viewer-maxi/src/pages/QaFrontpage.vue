<template>
  <el-container class="dashboard-container">
    <el-main class="dashboard-content">
      <!-- 初始欢迎视图 -->
      <Transition name="view-fade" mode="out-in">
        <div v-if="!hasConversation" key="initial" class="main-wrapper">
          <WelcomeSection
            title="今天我可以帮你了解哪些消防知识呢？"
            guest-title="登录后即可开始使用知识问答服务"
          />

          <FeatureCards
            :cards="qaCards"
            @card-click="handleCardClick"
          />

          <!-- ChatInputArea always at bottom -->
          <ChatInputArea
            v-model="inputText"
            placeholder="请输入你想了解的知识或问题..."
            :show-upload-btn="false"
            @send="handleSend"
          >
            <template #actions>
              <el-button class="qa-action-btn" @click="handleActionBtn('施工组织设计')">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
                  <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                施工组织设计
              </el-button>
              <el-button class="qa-action-btn" @click="handleActionBtn('招标文件')">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
                  <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                招标文件
              </el-button>
            </template>
          </ChatInputArea>
        </div>

        <!-- 对话视图 -->
        <div v-else key="conversation" class="conversation-body">
          <ConversationView :messages="messages" :sending="sending" />

          <!-- 底部悬浮输入框 -->
          <div class="conversation-footer">
            <!-- 渐变遮罩层（不阻挡滚动） -->
            <div class="conversation-input-wrap">
              <div class="conversation-input-section">
                <ChatInputArea
                  v-model="inputText"
                  placeholder="继续提问..."
                  :show-upload-btn="false"
                  @send="handleSend"
                >
                  <template #actions>
                    <el-button class="qa-action-btn" @click="handleActionBtn('施工组织设计')">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
                        <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
                      </svg>
                      施工组织设计
                    </el-button>
                    <el-button class="qa-action-btn" @click="handleActionBtn('招标文件')">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
                        <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
                      </svg>
                      招标文件
                    </el-button>
                    <el-button class="qa-action-btn new-chat-btn" @click="handleNewChat">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 5v14M5 12h14" stroke-linecap="round" stroke-linejoin="round"/>
                      </svg>
                      新建对话
                    </el-button>
                  </template>
                </ChatInputArea>
                <p class="ai-disclaimer">内容由AI生成，请仔细甄别</p>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </el-main>
  </el-container>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'

import ChatInputArea from '@/components/front-page/ChatInputArea.vue'
import { ConversationView } from '@/components/front-page/ConversationView'
import FeatureCards from '@/components/front-page/FeatureCards.vue'
import WelcomeSection from '@/components/front-page/WelcomeSection.vue'
import type { FeatureCard } from '@/types/front-page'

// Props: shared conversation composable from App.vue
const props = defineProps<{
  conversations: ReturnType<typeof import('@/composables/front-page/useConversations').useConversations>
}>()

const inputText = ref('')

const hasConversation = computed(() => props.conversations.activeMessages.value.length > 0)
const messages = computed(() => props.conversations.activeMessages.value)
const sending = computed(() => props.conversations.sending.value)

const qaCards: FeatureCard[] = [
  {
    title: '国标图集规范',
    description: '覆盖常用消防设施图集标准，深度解析规范要点',
    iconName: 'Document',
    iconBgColor: '#e6f4ff',
    iconColor: '#3761ff',
  },
  {
    title: '清单计价规范',
    description: '解读消防工程清单计价规则，掌握造价核心',
    iconName: 'Money',
    iconBgColor: '#fdf2f8',
    iconColor: '#ec4899',
  },
  {
    title: '系统专业知识',
    description: '深入剖析消防各系统原理，构建专业认知框架',
    iconName: 'School',
    iconBgColor: '#fff7ed',
    iconColor: '#f97316',
  },
]

function handleCardClick(card: FeatureCard) {
  inputText.value = `请介绍一下${card.title}`
}

function handleActionBtn(type: string) {
  inputText.value = `请帮我分析这份${type}`
}

async function handleSend(text: string) {
  if (!text.trim()) return

  inputText.value = ''

  try {
    await props.conversations.sendMessage(text)
  }
  catch (err) {
    ElMessage.error(err instanceof Error ? err.message : '发送失败')
  }
}

async function handleNewChat() {
  props.conversations.activeConversationId.value = null
  props.conversations.activeMessages.value = []
  inputText.value = ''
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

/* ── 对话视图主体（全宽滚动区域）────────────────────────────── */
.conversation-body {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  width: 100%;
  overflow: hidden;
}

/* ── 对话视图底部悬浮输入框 ───────────────────────────────── */
/* 绝对定位抽离文档流，滚动条才能贯穿到底 */
.conversation-footer {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 10;
  padding: 0 60px 24px;
}

/* 渐变遮罩：消息滚动到输入框背后时，从上往下渐变淡出到页面底色 */
.conversation-input-wrap {
  pointer-events: none;
  background: linear-gradient(to bottom, transparent, #f6f8fa 110px);
}

/* 输入框本体：恢复交互 */
.conversation-input-section {
  pointer-events: auto;
  max-width: 900px;
  margin: 0 auto;
}

/* ── Initial view ─────────────────────────────────────────────── */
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
  min-height: 0;
}

/* Action buttons */
.qa-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border: none;
  background: transparent;
  color: #666;
  font-size: 14px;
  border-radius: 20px;
  transition: all 0.2s ease;
}

.qa-action-btn:hover {
  color: #3761ff;
  background: #f0f7ff;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(55, 97, 255, 0.15);
}

.qa-action-btn:active {
  transform: translateY(0);
  box-shadow: none;
}

.new-chat-btn {
  color: #888;
}

.new-chat-btn:hover {
  color: #3761ff;
  background: #f0f7ff;
}

/* View transition */
.view-fade-enter-active,
.view-fade-leave-active {
  transition: opacity 0.3s ease, transform 0.3s ease;
}

.view-fade-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.view-fade-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

/* AI disclaimer */
.ai-disclaimer {
  text-align: center;
  font-size: 12px;
  color: #999;
  margin-top: 8px;
  padding: 0 60px;
}

/* 限制 disclaimer 在 conversation 视图中的宽度并居中 */
.conversation-input-section .ai-disclaimer {
  max-width: 900px;
  margin: 8px auto 0;
}
</style>
