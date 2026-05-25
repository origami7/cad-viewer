<template>
  <div id="app-root">
    <!-- Official page 全屏显示 -->
    <Officialpage v-if="showOfficial" />

    <!-- 右侧面板（侧边栏 + 内容区域，整体切换） -->
    <div v-if="!showOfficial" class="right-panel">
      <transition v-if="showTransition" name="page-slide" mode="out-in">
        <!-- 上传页：侧边栏 + 上传内容 -->
        <div v-if="!store.selectedFile" key="frontpage" class="upload-screen">
          <Mainsidebar
            v-model:collapsed="sidebarCollapsed"
            @navigate="handleNavigate"
            @new-project="handleNewProject"
            @login="handleLogin"
          />
          <component :is="currentPageComponent" v-bind="currentPageProps" />
        </div>

        <!-- CAD 查看页 -->
        <div v-else key="drawingpage" class="drawing-container">
          <Drawingpage
            :file="store.selectedFile"
            @back="handleBack"
            @update:input-text="store.inputText = $event"
          />
        </div>
      </transition>

      <!-- 无过渡版本（首次渲染） -->
      <template v-else>
        <div v-if="!store.selectedFile" class="upload-screen">
          <Mainsidebar
            v-model:collapsed="sidebarCollapsed"
            @navigate="handleNavigate"
            @new-project="handleNewProject"
            @login="handleLogin"
          />
          <component :is="currentPageComponent" v-bind="currentPageProps" />
        </div>
        <div v-else class="drawing-container">
          <Drawingpage
            :file="store.selectedFile"
            @back="handleBack"
            @update:input-text="store.inputText = $event"
          />
        </div>
      </template>
    </div>

    <!-- Login Modal -->
    <LoginModal v-model:visible="loginModalVisible" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'

import Mainsidebar from './components/front-page/Mainsidebar.vue'
import LoginModal from './components/front-page/Modals/LoginModal.vue'
import { createProject } from './api/project'
import { initializeLocale } from './locale'
import Drawingpage from './pages/Drawingpage.vue'
import Frontpage from './pages/Frontpage.vue'
import QaFrontpage from './pages/QaFrontpage.vue'
import Officialpage from './pages/Officialpage.vue'
import { store } from './store'

const route = useRoute()
const showOfficial = computed(() => route.path === '/official')
const showTransition = ref(false)
const sidebarCollapsed = ref(false)
const loginModalVisible = ref(false)

// 当前活跃的前台页面：'quantity' (工程算量) | 'qa' (知识问答)
type FrontView = 'quantity' | 'qa'
const activeView = ref<FrontView>('quantity')

// 初始化 activeView
watch(
  () => route.path,
  (path) => {
    if (path === '/qa') {
      activeView.value = 'qa'
    }
    else {
      activeView.value = 'quantity'
    }
  },
  { immediate: true },
)

const currentPageComponent = computed(() => {
  return activeView.value === 'qa' ? QaFrontpage : Frontpage
})

const currentPageProps = computed(() => {
  if (activeView.value === 'qa') {
    return {
      onQuestionSubmit: handleQuestionSubmit,
    }
  }
  return {
    onFileSubmit: handleFileSubmit,
    onLoginRequired: handleLoginRequired,
  }
})

onMounted(() => {
  initializeLocale()
  requestAnimationFrame(() => {
    showTransition.value = true
  })
})

const handleNavigate = (path: string) => {
  if (path === '/qa') {
    activeView.value = 'qa'
  }
  else {
    activeView.value = 'quantity'
  }
}

const handleLoginRequired = () => {
  ElMessage.warning('请先登录后再使用')
  loginModalVisible.value = true
}

const handleLogin = () => {
  loginModalVisible.value = true
}

const handleQuestionSubmit = (text: string) => {
  // TODO: 会话新建逻辑
  ElMessage.info(`收到问题：${text}`)
}

const handleFileSubmit = async (file: File | null, text: string, ossUrl: string) => {
  if (!file) return
  store.inputText = text

  if (ossUrl) {
    try {
      const projectIdStr = await createProject(file.name, ossUrl)
      // 后端 projectId 为数字字符串，统一转为 number 存储
      store.projectId = Number(projectIdStr)
      // 项目名为文件名去掉扩展名
      store.projectName = file.name.replace(/\.[^.]+$/, '')
      store.selectedFile = file
    }
    catch (err) {
      store.uploadError = err instanceof Error ? err.message : '创建项目失败'
      ElMessage.error(store.uploadError)
      // 留在上传页，不跳转
    }
  }
  else {
    store.selectedFile = file
    store.projectName = file.name.replace(/\.[^.]+$/, '')
  }
}

const handleBack = () => {
  store.selectedFile = null
  store.projectId = null
  store.projectName = ''
}

const handleNewProject = () => {
  store.selectedFile = null
}
</script>

<script lang="ts">
// TypeScript augmentation so <component :is> with dynamic props doesn't warn
// These are consumed via v-bind="currentPageProps"
export default {}
</script>

<style scoped>
#app-root {
  height: 100vh;
  width: 100vw;
  position: relative;
  overflow: hidden;
  display: flex;
}

/* Custom scrollbar */
#app-root::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

#app-root::-webkit-scrollbar-track {
  background: #f6f8fa;
}

#app-root::-webkit-scrollbar-thumb {
  background: #5a5b5c;
  border-radius: 4px;
}

#app-root::-webkit-scrollbar-thumb:hover {
  background: #94a3b8;
}

/* Firefox */
#app-root {
  scrollbar-width: thin;
  scrollbar-color: #cbd5e1 #f6f8fa;
}

.right-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.upload-screen {
  flex: 1;
  display: flex;
  width: 100%;
  background-color: #f6f8fa;
  pointer-events: auto;
  overflow: hidden;
}

.drawing-container {
  flex: 1;
  width: 100%;
  overflow: hidden;
}

/* Page transition animations */
.page-slide-enter-active,
.page-slide-leave-active {
  transition: all 0.3s ease-in-out;
}

.page-slide-enter-from {
  opacity: 0;
  transform: translateX(-20px);
}

.page-slide-enter-to {
  opacity: 1;
  transform: translateX(0);
}

.page-slide-leave-from {
  opacity: 1;
  transform: translateX(0);
}

.page-slide-leave-to {
  opacity: 0;
  transform: translateX(20px);
}
</style>

<style>
/* Custom ElMessage styles */
.el-message {
  --el-message-bg-color: #ffffff;
  --el-message-border-color: #e8f4ff;
  --el-message-text-color: #303133;
  border-radius: 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
}

.el-message--success {
  --el-message-bg-color: #e8f4ff;
  --el-message-border-color: #d0e8ff;
  border-left: 4px solid #3761ff;
}

.el-message--warning {
  --el-message-bg-color: #fff8e6;
  --el-message-border-color: #ffe9c4;
  border-left: 4px solid #ff9500;
}

.el-message--error {
  --el-message-bg-color: #ffebeb;
  --el-message-border-color: #ffd6d6;
  border-left: 4px solid #ff4d4f;
}

.el-message--info {
  --el-message-bg-color: #f4f4f5;
  --el-message-border-color: #e9e9eb;
  border-left: 4px solid #909399;
}

.el-message .el-message__content {
  font-size: 14px;
}
</style>
