<template>
  <div id="app-root" v-loading="historyLoading" element-loading-text="正在拉取历史图纸...">
    <!-- Official page 全屏显示 -->
    <Officialpage v-if="showOfficial" />

    <!-- 右侧面板（侧边栏 + 内容区域，整体切换） -->
    <div v-if="!showOfficial" class="right-panel">
      <transition v-if="showTransition" name="page-slide" mode="out-in">
        <!-- 上传页：侧边栏 + 上传内容 -->
        <div v-if="!store.selectedFile" key="frontpage" class="upload-screen">
          <Mainsidebar
            ref="mainsidebarRef"
            v-model:collapsed="sidebarCollapsed"
            :qa-conversations="qaConversations"
            @navigate="handleNavigate"
            @new-project="handleNewProject"
            @login="handleLogin"
            @qa-conversation-select="handleConversationSelect"
            @project-select="handleProjectSelect"
          />
          <component :is="currentPageComponent" v-bind="currentPageProps" />
        </div>

        <!-- CAD 查看页 -->
        <div v-else key="drawingpage" class="drawing-container">
          <Drawingpage
            :file="store.selectedFile"
            @back="handleBack"
            @update:input-text="store.inputText = $event"
            @open-bim="handleOpenBim"
          />
        </div>
      </transition>

      <!-- 无过渡版本（首次渲染） -->
      <template v-else>
        <div v-if="!store.selectedFile" class="upload-screen">
          <Mainsidebar
            ref="mainsidebarRef"
            v-model:collapsed="sidebarCollapsed"
            :qa-conversations="qaConversations"
            @navigate="handleNavigate"
            @new-project="handleNewProject"
            @login="handleLogin"
            @qa-conversation-select="handleConversationSelect"
            @project-select="handleProjectSelect"
          />
          <component :is="currentPageComponent" v-bind="currentPageProps" />
        </div>
        <div v-else class="drawing-container">
          <Drawingpage
            :file="store.selectedFile"
            @back="handleBack"
            @update:input-text="store.inputText = $event"
            @open-bim="handleOpenBim"
          />
        </div>
      </template>
    </div>

    <!-- Login Modal -->
    <LoginModal v-model:visible="loginModalVisible" />

    <!-- BIM 查看器弹窗 -->
    <BimViewerModal
      v-if="bimModalVisible"
      :project-id="bimProjectId"
      :ifc-url="bimIfcUrl"
      @close="closeBimModal"
    />
  </div>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { createProject } from './api/project'
import BimViewerModal from './components/bim-viewer/BimViewerModal.vue'
import Mainsidebar from './components/front-page/Mainsidebar.vue'
import LoginModal from './components/front-page/Modals/LoginModal.vue'
import { useConversations } from './composables/front-page/useConversations'
import { initializeLocale } from './locale'
import Drawingpage from './pages/Drawingpage.vue'
import Frontpage from './pages/Frontpage.vue'
import Officialpage from './pages/Officialpage.vue'
import QaFrontpage from './pages/QaFrontpage.vue'
import { store } from './store'
import { isLoggedIn } from './store'

const route = useRoute()
const showOfficial = computed(() => route.path === '/official')
const showTransition = ref(false)
const sidebarCollapsed = ref(false)
const loginModalVisible = ref(false)
const mainsidebarRef = ref<InstanceType<typeof Mainsidebar> | null>(null)

// ─── 历史项目加载状态 ──────────────────────────────────────────────────────────────
/** 正在从历史记录拉取图纸文件 */
const historyLoading = ref(false)

// ─── BIM 弹窗状态 ──────────────────────────────────────────────────────────────
const bimModalVisible = ref(false)
const bimProjectId = ref<number | null>(null)
const bimIfcUrl = ref<string | null>(null)

const openBimModal = (projectId: number | null, ifcUrl: string | null) => {
  bimProjectId.value = projectId
  bimIfcUrl.value = ifcUrl
  bimModalVisible.value = true
}

const closeBimModal = () => {
  bimModalVisible.value = false
  bimProjectId.value = null
  bimIfcUrl.value = null
}

// ─── 知识问答对话状态（跨 Mainsidebar / QaFrontpage 共享） ──────────────────────
const qaConversations = useConversations()

// 有新对话时通知侧边栏刷新列表
watch(
  () => qaConversations.conversations.value.length,
  () => {
    if (isLoggedIn.value) {
      qaConversations.loadList()
    }
  },
)

const activeView = ref<'quantity' | 'qa'>('quantity')

watch(
  () => route.path,
  (path) => {
    if (path === '/qa') {
      activeView.value = 'qa'
      if (isLoggedIn.value) qaConversations.loadList()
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
      conversations: qaConversations,
      onConversationCreated: handleConversationCreated,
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
  if (path === '/qa') activeView.value = 'qa'
  else activeView.value = 'quantity'
}

const handleConversationSelect = (id: string) => {
  qaConversations.loadMessages(Number(id))
}

const handleConversationCreated = () => {
  if (isLoggedIn.value) qaConversations.loadList()
}

const handleLoginRequired = () => {
  ElMessage.warning('请先登录后再使用')
  loginModalVisible.value = true
}

const handleLogin = () => {
  loginModalVisible.value = true
}

const handleFileSubmit = async (file: File | null, text: string, ossUrl: string) => {
  if (!file) return
  store.inputText = text

  if (ossUrl) {
    try {
      const projectIdStr = await createProject(file.name.replace(/\.[^.]+$/, ''), ossUrl)
      store.projectId = Number(projectIdStr)
      store.projectName = file.name.replace(/\.[^.]+$/, '')
      store.selectedFile = file
    }
    catch (err) {
      store.uploadError = err instanceof Error ? err.message : '创建项目失败'
      ElMessage.error(store.uploadError)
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
  store.ifcUrl = null
  handleRefreshProjectList()
}

const handleOpenBim = ({ projectId, ifcUrl }: { projectId: number | null; ifcUrl: string | null }) => {
  openBimModal(projectId, ifcUrl)
}

const handleRefreshProjectList = () => {
  // defer 确保 Mainsidebar 完成 DOM 挂载后再调用
  nextTick(() => {
    mainsidebarRef.value?.loadProjectList()
  })
}

const handleNewProject = () => {
  store.selectedFile = null
}

async function loadRemoteFile(url: string): Promise<File | null> {
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const blob = await response.blob()
    const name = url.split('/').pop() ?? 'history.dxf'
    return new File([blob], name, { type: blob.type || 'application/octet-stream' })
  }
  catch {
    return null
  }
}

const handleProjectSelect = async (record: import('./api/project').ProjectRecord) => {
  if (historyLoading.value) return
  historyLoading.value = true

  store.projectId = record.id
  store.projectName = record.projectName
  store.ifcUrl = record.ifcUrl || null
  store.inputText = ''

  try {
    if (!record.dwg2dxfUrl) {
      ElMessage.error('该历史项目暂无图纸文件，无法打开')
      return
    }

    const file = await loadRemoteFile(record.dwg2dxfUrl)
    if (!file) {
      ElMessage.error('图纸文件拉取失败，请检查网络后重试')
      return
    }

    store.selectedFile = file
  }
  catch (err) {
    ElMessage.error(err instanceof Error ? err.message : '加载历史项目失败，请稍后重试')
  }
  finally {
    historyLoading.value = false
  }
}
</script>

<script lang="ts">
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
