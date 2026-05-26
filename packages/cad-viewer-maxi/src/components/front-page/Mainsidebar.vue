<template>
  <!-- 侧边栏根节点 -->
  <div :class="['dashboard-sidebar', { collapsed }]">
    <!-- 内部内容容器 - 固定宽度，防止被压缩 -->
    <div class="sidebar-inner-container">
      <!-- Logo 区域 -->
      <div class="sidebar-logo">
        <div class="logo-left">
          <img src="/logo.png" class="logo-icon" alt="logo" />
        </div>
        <!-- 只在展开时显示折叠按钮 -->
        <el-icon v-if="!collapsed" class="collapse-icon" @click="toggleCollapse">
          <Fold />
        </el-icon>
      </div>

      <!-- 新建按钮 -->
      <div class="new-project-btn">
        <el-button type="primary" round class="full-width-btn" @click="emit('new-project')">
          <el-icon style="margin-right: 8px"><Plus /></el-icon>
          新建算量项目
        </el-button>
      </div>

      <!-- 导航菜单 -->
      <nav class="sidebar-nav">
        <div class="nav-section-title">功能菜单</div>
        <ul class="nav-list">
          <li
            v-for="(item, index) in navItems"
            :key="index"
            :class="['nav-item', { active: item.active, 'nav-item--disabled': item.disabled }]"
            :title="item.title"
            @click="handleNavClick(index)"
          >
            <el-icon class="nav-icon">
              <component :is="item.icon" />
            </el-icon>
            <span class="nav-text">{{ item.title }}</span>
          </li>
        </ul>
      </nav>

      <!-- 历史记录模块 -->
      <div class="history-section">
        <div class="history-header">历史记录</div>

        <!-- 未登录时显示一行登录提示 -->
        <div v-if="!isLoggedIn" class="history-empty">
          <span class="history-empty-text">登录后可查看历史记录</span>
        </div>

        <!-- 登录后显示完整历史记录 -->
        <template v-else>
          <div
            class="history-list"
            @scroll="handleHistoryScroll"
          >
            <div
              v-for="(item, index) in historyItems"
              :key="item.id"
              :class="['history-item', {
                active: (activeHistoryTab === 'qa' && activeConvId === item.id) ||
                         (activeHistoryTab === 'project' && activeProjectId === Number(item.id))
              }]"
              @click="handleHistoryItemClick(item.id)"
            >
              <span class="history-title">{{ item.title }}</span>
              <!-- project tab: 删除按钮 -->
              <el-icon
                v-if="activeHistoryTab === 'project'"
                class="history-delete"
                @click.stop="handleDeleteProject(index)"
              >
                <Delete />
              </el-icon>
              <!-- qa tab: 删除按钮 -->
              <el-icon
                v-else-if="activeHistoryTab === 'qa'"
                class="history-delete"
                @click.stop="handleQaDelete(item.id)"
              >
                <Delete />
              </el-icon>
              <!-- bim tab: 删除按钮 -->
              <el-icon
                v-else
                class="history-delete"
                @click.stop="handleBimDelete(index)"
              >
                <Delete />
              </el-icon>
            </div>
            <div v-if="projectLoading" class="history-loading">
              加载中...
            </div>
          </div>
        </template>
      </div>

      <!-- 底部浮动模块 -->
      <div class="sidebar-bottom">
        <!-- 算量充值卡片 - 仅登录时显示 -->
        <div v-if="isLoggedIn" class="recharge-card">
          <div class="recharge-title">算量充值</div>
          <div class="recharge-desc">当前剩余算量次数 <span class="recharge-count">XX</span></div>
          <el-button type="primary" class="recharge-btn">立即充值</el-button>
        </div>

        <!-- 用户信息 - 已登录状态 -->
        <div v-if="isLoggedIn" class="user-info">
          <el-avatar :size="36" :src="user.avatar" />
          <div class="user-details">
            <div class="user-name">{{ user.nickname }}</div>
            <div class="user-email">{{ user.email }}</div>
          </div>
          <el-dropdown trigger="click" popper-class="user-dropdown" @command="handleUserCommand">
            <el-icon class="user-menu">
              <MoreFilled />
            </el-icon>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="settings">设置</el-dropdown-item>
                <el-dropdown-item command="logout" divided>
                  <span class="danger-item">退出登录</span>
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>

        <!-- 登录提示 - 未登录状态 -->
        <div v-else class="user-info guest-info">
          <el-avatar :size="36" class="guest-avatar">
            <el-icon :size="20"><User /></el-icon>
          </el-avatar>
          <div class="user-details">
            <div class="user-name login-hint" @click="handleLoginClick">登录</div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- 悬浮展开按钮 - 仅在折叠时显示 -->
  <div v-if="collapsed" class="floating-expand-btn" @click="toggleCollapse">
    <el-icon><Expand /></el-icon>
  </div>
</template>

<script setup lang="ts">
import {
  Box,
  Delete,
  Expand,
  Fold,
  MoreFilled,
  Odometer,
  Plus,
  QuestionFilled,
  User
} from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { computed, markRaw, onMounted, ref, watch } from 'vue'

import { deleteProject, getProjectList, type ProjectRecord } from '@/api/project'
import { isLoggedIn, logout, user } from '@/store'

const props = defineProps<{
  collapsed?: boolean
  qaConversations?: {
    conversations: { value: { id: number; title: string }[] }
    activeConversationId?: { value: number | null }
    loadList: () => void
    loadMessages: (id: number) => void
    removeConversation: (id: number) => Promise<void>
  }
}>()

const emit = defineEmits<{
  'update:collapsed': [value: boolean]
  'navigate': [path: string]
  'new-project': []
  'login': []
  'logout': []
  'qa-conversation-select': [id: string]
  'project-select': [record: ProjectRecord]
}>()

const toggleCollapse = () => {
  emit('update:collapsed', !props.collapsed)
}

// 导航菜单项（定义在前，供 activeHistoryTab 推导使用）
const navItems = ref([
  { title: '消防工程算量', icon: markRaw(Odometer), active: true, path: '/quantity' },
  { title: '算量知识问答', icon: markRaw(QuestionFilled), active: false, path: '/qa' },
  { title: 'BIM模型生成', icon: markRaw(Box), active: false, path: '/bim', disabled: true }
])

// 当前历史标签页 - 由导航菜单 active 状态推导
const activeHistoryTab = computed(() => {
  const activeItem = navItems.value.find((item) => item.active)
  if (!activeItem) return 'project'
  if (activeItem.path === '/qa') return 'qa'
  if (activeItem.path === '/bim') return 'bim'
  return 'project'
})

// 项目列表分页
const projectRecords = ref<ProjectRecord[]>([])
const projectLoading = ref(false)
const projectHasMore = ref(true)
const projectPage = ref(1)
const projectPageSize = 5

async function loadProjectList() {
  if (!user.id) return
  if (projectLoading.value || !projectHasMore.value) return
  projectLoading.value = true
  try {
    const data = await getProjectList({
      pageNum: projectPage.value,
      pageSize: projectPageSize,
      userId: user.id,
    })
    if (!data) return
    if (projectPage.value === 1) {
      projectRecords.value = data.records
    } else {
      projectRecords.value.push(...data.records)
    }
    projectHasMore.value = projectRecords.value.length < data.total
    projectPage.value++
  } catch {
    // ignore
  } finally {
    projectLoading.value = false
  }
}

onMounted(() => {
  if (isLoggedIn.value) {
    projectPage.value = 1
    projectRecords.value = []
    projectHasMore.value = true
  }
})

// 等 userId 获取到后再加载项目列表
watch(() => user.id, (id) => {
  if (id && isLoggedIn.value) {
    loadProjectList()
  }
})

// 导航点击处理
const handleNavClick = (index: number) => {
  if (!isLoggedIn.value) {
    emit('login')
    return
  }
  if (navItems.value[index].disabled) {
    return
  }
  navItems.value.forEach((item, i) => {
    item.active = i === index
  })
  emit('navigate', navItems.value[index].path)
}

// 登录点击处理
const handleLoginClick = () => {
  emit('login')
}

// 用户下拉菜单命令处理
const handleUserCommand = (command: string) => {
  if (command === 'logout') {
    logout()
    emit('logout')
  } else if (command === 'settings') {
    console.log('settings')
  }
}

// BIM 仍用 mock 数据
const bimHistoryItems = ref([
  { title: '深圳南山区XX写字楼BIM模型', starred: false },
  { title: '广州天河区XX购物中心BIM...', starred: true },
  { title: '杭州西湖区XX酒店BIM模型...', starred: false }
])

// QA 历史记录：来自共享 composable
const qaHistoryItems = computed(() =>
  props.qaConversations?.conversations.value ?? [],
)

// 根据当前 Tab 过滤历史记录
const historyItems = computed(() => {
  if (!isLoggedIn.value) return []
  if (activeHistoryTab.value === 'project') {
    return projectRecords.value.map((r) => ({ id: String(r.id), title: r.projectName }))
  }
  if (activeHistoryTab.value === 'qa') return qaHistoryItems.value
  return bimHistoryItems.value.map((item, idx) => ({ id: String(idx), title: item.title }))
})

const activeConvId = computed(() => props.qaConversations?.activeConversationId?.value ?? null)
const activeProjectId = ref<number | null>(null)

// QA 历史项点击：加载对话
function handleHistoryItemClick(id: string | number) {
  if (activeHistoryTab.value === 'qa') {
    props.qaConversations?.loadMessages(Number(id))
    emit('qa-conversation-select', String(id))
  }
  else if (activeHistoryTab.value === 'project') {
    const record = projectRecords.value.find((r) => String(r.id) === String(id))
    if (record) {
      activeProjectId.value = record.id
      emit('project-select', record)
    }
  }
}

// QA 删除对话
async function handleQaDelete(id: string | number) {
  try {
    await ElMessageBox.confirm(
      '确定要删除该对话吗？删除后不可恢复。',
      '确认删除',
      {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning',
        confirmButtonClass: 'delete-confirm-btn',
      }
    )
  }
  catch {
    return
  }
  try {
    await props.qaConversations?.removeConversation(Number(id))
    ElMessage.success('删除成功')
  }
  catch (err) {
    ElMessage.error(err instanceof Error ? err.message : '删除失败')
  }
}

// BIM 删除（mock）
function handleBimDelete(index: number) {
  bimHistoryItems.value.splice(index, 1)
}

// 删除项目（仅 project tab 下有效）
const handleDeleteProject = async (index: number) => {
  const item = projectRecords.value[index]
  if (!item) return

  try {
    await ElMessageBox.confirm(
      `确定要删除项目「${item.projectName}」吗？删除后不可恢复。`,
      '确认删除',
      {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning',
        confirmButtonClass: 'delete-confirm-btn',
      }
    )
  }
  catch {
    // 用户取消，不做处理
    return
  }

  try {
    await deleteProject(item.id)
    projectRecords.value.splice(index, 1)
    ElMessage.success('删除成功')
    // 重置分页并重新拉取列表，保持列表数据最新
    projectPage.value = 1
    projectHasMore.value = true
    await loadProjectList()
  }
  catch (err) {
    ElMessage.error((err as Error).message || '删除失败，请重试')
  }
}

// 导航切换到 project 时重置并重新加载
watch(
  () => navItems.value.find((item) => item.active)?.path,
  (path) => {
    if (path === '/quantity') {
      projectPage.value = 1
      projectRecords.value = []
      projectHasMore.value = true
      loadProjectList()
    }
    else if (path === '/qa') {
      props.qaConversations?.loadList()
    }
  }
)

function handleHistoryScroll(e: Event) {
  const el = e.target as HTMLElement
  const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60
  if (nearBottom && activeHistoryTab.value === 'project') {
    loadProjectList()
  }
}

defineExpose({
  loadProjectList,
})
</script>

<style scoped>
/* 侧边栏根节点 */
.dashboard-sidebar {
  width: 280px;
  height: 100%;
  background-color: #ffffff;
  border-right: 1px solid #e8e8e8;
  overflow: hidden;
  transition: width 0.3s ease;
  flex-shrink: 0;
}

.dashboard-sidebar.collapsed {
  width: 0;
  border-right: none;
}

/* 内部内容容器 - 固定宽度，防止被压缩 */
.sidebar-inner-container {
  width: 280px;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* Logo 区域 */
.sidebar-logo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 16px;
  border-bottom: 1px solid #f0f0f0;
  flex-shrink: 0;
}

.logo-left {
  display: flex;
  align-items: center;
  gap: 10px;
  overflow: hidden;
}

.logo-icon {
  width: 96px;
  height: 32px;
  border-radius: 6px;
  flex-shrink: 0;
  object-fit: contain;
}

.logo-text {
  font-size: 14px;
  font-weight: 600;
  color: #1a1a1a;
  white-space: nowrap;
}

.collapse-icon {
  font-size: 18px;
  color: #666;
  cursor: pointer;
  padding: 4px;
  flex-shrink: 0;
  transition: transform 0.3s ease;
}

.collapse-icon:hover {
  color: #3761ff;
}

/* 新建按钮 */
.new-project-btn {
  padding: 16px;
  flex-shrink: 0;
}

.full-width-btn {
  width: 100%;
  height: 44px;
  font-size: 15px;
  font-weight: 500;
  background: #3761ff !important;
  border-color: #3761ff !important;
  transition: all 0.2s ease;
}

.full-width-btn:hover {
  background: #2b4dff !important;
  border-color: #2b4dff !important;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(55, 97, 255, 0.35);
}

.full-width-btn:active {
  transform: translateY(0);
  box-shadow: 0 2px 6px rgba(55, 97, 255, 0.25);
}

/* 导航菜单 */
.sidebar-nav {
  padding: 0 12px 16px;
  flex-shrink: 0;
}

.nav-section-title {
  font-size: 12px;
  color: #999;
  padding: 8px 12px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.nav-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  margin: 4px 0;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  color: #666;
  overflow: hidden;
}

.nav-item:hover {
  background-color: #f5f5f5;
}

.nav-item.active {
  background-color: #f0f0f0;
  color: #1a1a1a;
  font-weight: 500;
}

.nav-item--disabled {
  opacity: 0.45;
  cursor: not-allowed;
  pointer-events: none;
}

.nav-icon {
  font-size: 18px;
  color: inherit;
  flex-shrink: 0;
}

.nav-text {
  font-size: 14px;
  white-space: nowrap;
}

/* 历史记录模块 */
.history-section {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 0 16px;
  overflow: hidden;
  min-height: 0;
}

.history-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 16px;
}

.history-empty-text {
  font-size: 13px;
  color: #94a3b8;
  text-align: center;
}

.history-header {
  font-size: 12px;
  color: #999;
  padding: 8px 0;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  flex-shrink: 0;
}

.history-list {
  flex: 1;
  overflow-y: auto;
  margin: 0 -4px;
}

/* 历史记录项 */
.history-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 4px;
  border-bottom: 1px solid #f5f5f5;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
  position: relative;
}

.history-item:hover {
  background-color: #f0f5ff;
}

.history-item:hover .history-title {
  color: #3761ff;
}

.history-item:hover .history-delete {
  opacity: 1;
}

.history-item.active {
  background-color: #e8eeff;
}

.history-item.active .history-title {
  color: #3761ff;
  font-weight: 600;
}

.history-item.active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 60%;
  background-color: #3761ff;
  border-radius: 0 2px 2px 0;
}

.history-item:last-child {
  border-bottom: none;
}

/* 选中态左侧指示条 */

.history-title {
  flex: 1;
  font-size: 13px;
  color: #333;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-right: 8px;
}

.history-star {
  font-size: 14px;
  color: #ccc;
  cursor: pointer;
  flex-shrink: 0;
  transition: color 0.2s ease;
}

.history-star:hover,
.history-star.starred {
  color: #ffb800;
}

.history-delete {
  font-size: 14px;
  color: #ccc;
  cursor: pointer;
  flex-shrink: 0;
  transition: color 0.2s ease;
}

.history-delete:hover {
  color: #f56c6c;
}

.history-loading {
  text-align: center;
  padding: 12px 0;
  font-size: 12px;
  color: #94a3b8;
}

/* 底部浮动模块 */
.sidebar-bottom {
  padding: 16px;
  background: linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,1) 20%);
  flex-shrink: 0;
}

/* 算量充值卡片 */
.recharge-card {
  background: linear-gradient(135deg, #f3e8ff 0%, #e8d5ff 100%);
  border-radius: 12px;
  padding: 16px;
  margin-bottom: 12px;
}

.recharge-title {
  font-size: 15px;
  font-weight: 600;
  color: #1a1a1a;
  margin-bottom: 4px;
}

.recharge-desc {
  font-size: 12px;
  color: #666;
  margin-bottom: 12px;
}

.recharge-count {
  color: #3761ff;
  font-weight: 600;
}

.recharge-btn {
  width: 100%;
  height: 36px;
  background-color: #ffffff;
  border: 1px solid #e2e8f0;
  color: #0f172a;
  font-weight: 500;
  transition: all 0.2s ease;
}

.recharge-btn:hover {
  background-color: #f8fafc;
  border-color: #3761ff;
  color: #3761ff;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(55, 97, 255, 0.15);
}

.recharge-btn:active {
  transform: translateY(0);
  box-shadow: none;
}

/* 用户信息 */
.user-info {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background-color: #fafafa;
  border-radius: 10px;
  overflow: hidden;
}

.user-details {
  flex: 1;
  min-width: 0;
}

.user-name {
  font-size: 14px;
  font-weight: 500;
  color: #1a1a1a;
}

.user-email {
  font-size: 12px;
  color: #999;
}

.user-menu {
  font-size: 18px;
  color: #999;
  cursor: pointer;
  flex-shrink: 0;
  outline: none;
}

.user-menu:hover {
  color: #666;
}

/* 访客状态样式 */
.guest-info {
  background-color: #f5f5f5;
  cursor: default;
}

.guest-avatar {
  background-color: #e0e0e0;
  color: #999;
}

.login-hint {
  color: #3761ff;
  cursor: pointer;
  transition: color 0.2s ease;
}

.login-hint:hover {
  color: #2b4dff;
}

/* 悬浮展开按钮 */
.floating-expand-btn {
  position: fixed;
  left: 0;
  top: 24px;
  z-index: 999;
  width: 28px;
  height: 48px;
  background-color: #ffffff;
  border: 1px solid #e8e8e8;
  border-left: none;
  border-top-right-radius: 12px;
  border-bottom-right-radius: 12px;
  box-shadow: 2px 0 8px rgba(0, 0, 0, 0.1);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s ease;
  color: #666;
}

.floating-expand-btn:hover {
  background-color: #f0f5ff;
  color: #3761ff;
  box-shadow: 2px 0 12px rgba(55, 97, 255, 0.2);
}

.floating-expand-btn:active {
  transform: scale(0.95);
}

.floating-expand-btn .el-icon {
  font-size: 16px;
}
</style>

<style>
/* 全局样式 - 强制用户下拉菜单白底亮色，不受暗色模式影响 */
.user-dropdown {
  background-color: #ffffff !important;
  border: 1px solid #e8e8e8 !important;
  border-radius: 8px !important;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12) !important;
}

.user-dropdown .el-dropdown-menu {
  background-color: #ffffff !important;
  border: none !important;
  padding: 4px 0 !important;
}

.user-dropdown .el-dropdown-menu__item {
  color: #333333 !important;
  font-size: 14px !important;
  padding: 8px 16px !important;
  line-height: 1.5 !important;
  transition: background-color 0.15s ease, color 0.15s ease !important;
  background-color: transparent !important;
}

.user-dropdown .el-dropdown-menu__item:hover,
.user-dropdown .el-dropdown-menu__item:focus,
.user-dropdown .el-dropdown-menu__item:focus-visible,
.user-dropdown .el-dropdown-menu__item:focus-within {
  background-color: #f0f5ff !important;
  color: #3761ff !important;
  outline: none !important;
  box-shadow: none !important;
}

.user-dropdown .el-dropdown-menu__item--divided {
  border-top: 1px solid #f0f0f0 !important;
  margin-top: 4px !important;
}

/* 危险项（退出登录） */
.user-dropdown .danger-item {
  color: #f56c6c !important;
  transition: color 0.15s ease !important;
}

.user-dropdown .el-dropdown-menu__item:has(.danger-item):hover,
.user-dropdown .el-dropdown-menu__item:has(.danger-item):focus,
.user-dropdown .el-dropdown-menu__item:has(.danger-item):focus-visible {
  background-color: #fef0f0 !important;
}

.user-dropdown .el-dropdown-menu__item:has(.danger-item):hover .danger-item,
.user-dropdown .el-dropdown-menu__item:has(.danger-item):focus .danger-item,
.user-dropdown .el-dropdown-menu__item:has(.danger-item):focus-visible .danger-item {
  color: #f56c6c !important;
}

/* 修复 popper 箭头为白色 */
.user-dropdown .el-popper__arrow::before,
.user-dropdown .el-popper.is-light > .el-popper__arrow::before {
  background-color: #ffffff !important;
  border-color: #e8e8e8 !important;
}

/* 去除 el-dropdown 触发器点击时的 focus 边框 */
.user-dropdown-trigger:focus,
.user-dropdown-trigger:focus-visible {
  outline: none !important;
  box-shadow: none !important;
}

/* 删除确认弹窗按钮 - 主色调一致 */
.delete-confirm-btn {
  background-color: #3761ff !important;
  border-color: #3761ff !important;
  color: #ffffff !important;
  transition: all 0.2s ease !important;
}

.delete-confirm-btn:hover {
  background-color: #2b4dff !important;
  border-color: #2b4dff !important;
  box-shadow: 0 4px 12px rgba(55, 97, 255, 0.35) !important;
}

/* 强制 MessageBox 弹窗白底，不受暗色模式影响 */
.el-message-box {
  background-color: #ffffff !important;
  border: 1px solid #e8e8e8 !important;
  border-radius: 12px !important;
}

.el-message-box .el-message-box__header {
  background-color: #ffffff !important;
}

.el-message-box .el-message-box__content {
  background-color: #ffffff !important;
  color: #333333 !important;
}

.el-message-box .el-message-box__title {
  color: #1a1a1a !important;
}

/* MessageBox 底部按钮区域 */
.el-message-box__btns {
  background-color: #ffffff !important;
}

/* 取消按钮 - 白色边框样式 */
.el-message-box__btns .el-button:not(.el-button--primary):not(.el-button--danger) {
  background-color: #ffffff !important;
  border-color: #e8e8e8 !important;
  color: #333333 !important;
  box-shadow: none !important;
}

.el-message-box__btns .el-button:not(.el-button--primary):not(.el-button--danger):hover {
  background-color: #f5f5f5 !important;
  border-color: #d0d0d0 !important;
  color: #3761ff !important;
}

/* 确保没有暗色模式覆盖 */
body .el-message-box .el-button--default,
html body .el-message-box .el-button--default {
  background-color: #ffffff !important;
  color: #333333 !important;
  border-color: #e8e8e8 !important;
}
</style>
