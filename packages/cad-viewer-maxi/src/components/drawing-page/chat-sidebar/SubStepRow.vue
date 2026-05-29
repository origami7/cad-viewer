<template>
  <div class="sub-step-row">
    <!-- 缩进 + 状态图标 -->
    <div class="sub-step-indicator">
      <span v-if="status === 'completed'" class="sub-icon sub-icon--success">
        <el-icon><CircleCheck /></el-icon>
      </span>
      <span v-else-if="status === 'running'" class="sub-icon sub-icon--running">
        <el-icon class="is-loading"><Loading /></el-icon>
      </span>
      <span v-else-if="status === 'failed'" class="sub-icon sub-icon--error">
        <el-icon><CircleClose /></el-icon>
      </span>
      <span v-else class="sub-dot" />
    </div>

    <!-- 子步骤名称 + loading 动态点 -->
    <span
      class="sub-step-name"
      :class="`sub-step-name--${status}`"
    >
      {{ message }}{{ status === 'running' ? '' : '' }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { CircleCheck, CircleClose, Loading } from '@element-plus/icons-vue'
import type { SubStepStatus } from '@/types/chat-sidebar'

const props = defineProps<{
  name: string
  status: SubStepStatus
  pendingMessage?: string
  runningMessage?: string
  successMessage?: string
}>()

const message = computed(() => {
  switch (props.status) {
    case 'completed': return props.successMessage ?? props.name
    case 'running':   return props.runningMessage ?? `正在进行${props.name}...`
    case 'failed':    return `${props.name}失败`
    default:          return props.pendingMessage ?? props.name
  }
})
</script>

<style scoped>
.sub-step-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 0 2px 24px;
}

.sub-step-indicator {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.sub-icon {
  font-size: 13px;
  display: flex;
}
.sub-icon--success { color: #52c41a; }
.sub-icon--running { color: #3761ff; }
.sub-icon--error   { color: #ff4d4f; }

.sub-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #d9d9d9;
  flex-shrink: 0;
}

.sub-step-name {
  font-size: 12px;
  line-height: 1.6;
  color: #888;
}
.sub-step-name--completed { color: #52c41a; }
.sub-step-name--running   { color: #666; }
.sub-step-name--failed    { color: #ff4d4f; }
.sub-step-name--pending   { color: #bbb; }

/* running 状态的省略号动画 */
.sub-step-name--running::after {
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
</style>
