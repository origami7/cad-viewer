<template>
  <el-container class="dashboard-container">
    <el-main class="dashboard-content">
      <div class="main-wrapper">
        <WelcomeSection
          title="今天我可以帮你了解哪些消防知识呢？"
          guest-title="登录后即可开始使用知识问答服务"
        />

        <FeatureCards
          :cards="qaCards"
          @card-click="handleCardClick"
        />

        <ChatInputArea
          v-model="inputText"
          placeholder="请输入你想了解的知识或问题..."
          :show-upload-btn="false"
          @send="handleSend"
        >
          <template #actions>
            <el-button
              type="default"
              class="qa-action-btn"
              @click="handleActionBtnClick('施工组织设计')"
            >
              <svg class="qa-btn-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
                <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
              施工组织设计
            </el-button>
            <el-button
              type="default"
              class="qa-action-btn"
              @click="handleActionBtnClick('招标文件')"
            >
              <svg class="qa-btn-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
                <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
              招标文件
            </el-button>
          </template>
        </ChatInputArea>
      </div>
    </el-main>
  </el-container>
</template>

<script setup lang="ts">
import { ref } from 'vue'

import FeatureCards from '@/components/front-page/FeatureCards.vue'
import WelcomeSection from '@/components/front-page/WelcomeSection.vue'
import ChatInputArea from '@/components/front-page/ChatInputArea.vue'
import type { FeatureCard } from '@/types/front-page'

const emit = defineEmits<{
  (e: 'question-submit', text: string): void
}>()

const inputText = ref('')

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

function handleSend(text: string) {
  if (!text.trim()) return
  emit('question-submit', text)
}

function handleActionBtnClick(type: string) {
  inputText.value = `请帮我分析这份${type}`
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

.qa-btn-icon {
  flex-shrink: 0;
  color: inherit;
}
</style>
