<template>
  <div class="log-stream">
    <!-- 初始化日志（独立展示，不属于任何步骤） -->
    <div
      v-for="(log, idx) in initLogs"
      :key="`init-${idx}`"
      class="log-init-row"
    >
      <el-icon
        v-if="log.type === 'success'"
        class="log-icon log-icon--success"
      >
        <CircleCheck />
      </el-icon>
      <el-icon
        v-else-if="log.type === 'loading'"
        class="log-icon log-icon--loading is-loading"
      >
        <Loading />
      </el-icon>
      <el-icon
        v-else-if="log.type === 'error'"
        class="log-icon log-icon--error"
      >
        <CircleClose />
      </el-icon>
      <span v-else class="log-dot" />
      <span class="log-init-text">{{ log.title }}</span>
    </div>

    <!-- 步骤日志组（每个步骤一个可折叠面板） -->
    <div
      v-for="(group, gIdx) in stepLogGroups"
      :key="group.id"
      class="log-step-group"
    >
      <!-- 步骤头部（可点击展开/折叠） -->
      <div
        class="log-step-header"
        :class="`log-step-header--${group.status}`"
        @click="emit('toggle-step', gIdx)"
      >
        <!-- 状态图标 -->
        <el-icon
          v-if="group.status === 'completed'"
          class="step-icon step-icon--success"
        >
          <CircleCheck />
        </el-icon>
        <el-icon
          v-else-if="group.status === 'running'"
          class="step-icon step-icon--running is-loading"
        >
          <Loading />
        </el-icon>
        <el-icon
          v-else-if="group.status === 'failed'"
          class="step-icon step-icon--failed"
        >
          <CircleClose />
        </el-icon>
        <span v-else class="step-icon step-icon--pending" />

        <!-- 步骤名称 -->
        <span class="step-name">{{ group.name }}</span>

        <!-- 展开箭头 -->
        <el-icon
          class="step-arrow"
          :class="{ 'step-arrow--open': expandedSteps.has(gIdx) }"
        >
          <ArrowRight />
        </el-icon>
      </div>

      <!-- 步骤详情（可折叠内容） -->
      <div
        v-if="group.logs.length > 0 || group.subSteps.length > 0"
        class="log-step-body"
        :class="{ 'log-step-body--visible': expandedSteps.has(gIdx) }"
      >
        <div>
          <!-- 步骤级日志 -->
          <div
            v-for="(log, lIdx) in group.logs"
            :key="`${gIdx}-${lIdx}`"
            class="log-detail-row"
          >
            <el-icon
              v-if="log.type === 'success'"
              class="log-icon log-icon--success"
            >
              <CircleCheck />
            </el-icon>
            <span v-if="log.type === 'success'" class="log-detail-text">{{ log.title }}</span>
            <el-icon
              v-else-if="log.type === 'error'"
              class="log-icon log-icon--error"
            >
              <CircleClose />
            </el-icon>
            <span
              v-else-if="log.type === 'loading'"
              class="log-detail-text log-detail-text--loading"
            >{{ log.title }}</span>
            <span v-else class="log-detail-text">{{ log.title }}</span>
          </div>

          <!-- 子进程列表 -->
          <SubStepRow
            v-for="sub in group.subSteps"
            :key="sub.id"
            :name="sub.name"
            :status="sub.status"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  ArrowRight,
  CircleCheck,
  CircleClose,
  Loading,
} from '@element-plus/icons-vue'
import type { LogGroup, SubTaskLog } from '@/types/chat-sidebar'
import { SubStepRow } from './index'

const props = defineProps<{
  initLogs: SubTaskLog[]
  stepLogGroups: LogGroup[]
  expandedSteps: Set<number>
}>()

const emit = defineEmits<{
  'toggle-step': [index: number]
}>()
</script>

<style scoped>
/* ── 实时日志流（可折叠层级列表） ──────────────────────────────────────── */
.log-stream {
  width: 100%;
  margin-top: 4px;
}

/* 初始化日志行 */
.log-init-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 0;
  font-size: 13px;
}
.log-init-text {
  color: #666;
  font-size: 13px;
}

/* 步骤分组容器 */
.log-step-group {
  padding: 4px 0;
}

/* 步骤头部（可点击） */
.log-step-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 0;
  cursor: pointer;
  transition: opacity 0.15s;
  user-select: none;
}
.log-step-header:hover { opacity: 0.75; }

/* 步骤状态图标 */
.step-icon {
  font-size: 15px;
  flex-shrink: 0;
}
.step-icon--success { color: #52c41a; }
.step-icon--running { color: #3761ff; }
.step-icon--pending {
  display: inline-block;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: #d0d0d0;
  flex-shrink: 0;
}
.step-icon--failed { color: #ff4d4f; }

.step-name {
  flex: 1;
  font-size: 13px;
  color: #666;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.log-step-header--failed .step-name { color: #ff4d4f; }

/* 折叠箭头 */
.step-arrow {
  font-size: 12px;
  color: #bbb;
  transition: transform 0.2s ease;
  flex-shrink: 0;
}
.step-arrow--open {
  transform: rotate(90deg);
  color: #888;
}

/* 步骤详情（可折叠内容） */
.log-step-body {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.25s ease;
  overflow: hidden;
}
.log-step-body--visible {
  grid-template-rows: 1fr;
}
.log-step-body > div {
  overflow: hidden;
}

.log-detail-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 3px 0 3px 24px;
}

/* 共享图标样式 */
.log-icon {
  font-size: 14px;
  flex-shrink: 0;
  margin-top: 1px;
}
.log-icon--success { color: #52c41a; }
.log-icon--error   { color: #ff4d4f; }

.log-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #d9d9d9;
  flex-shrink: 0;
  margin-top: 5px;
}

.log-detail-text {
  flex: 1;
  font-size: 12px;
  color: #666;
  line-height: 1.6;
  word-break: break-word;
}

.log-detail-text--loading::after {
  content: '';
  display: inline-block;
  animation: ellipsis-bounce 1.4s infinite steps(4, end);
}

@keyframes ellipsis-bounce {
  0%   { content: ''; }
  25%  { content: '.'; }
  50%  { content: '..'; }
  75%  { content: '...'; }
  100% { content: ''; }
}

/* 动态日志流滚动条美化 */
.log-init-row::-webkit-scrollbar { display: none; }
</style>
