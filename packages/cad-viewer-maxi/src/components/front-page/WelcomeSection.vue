<template>
  <div class="welcome-section">
    <div class="welcome-header">
      <img class="mascot-icon" src="/cow-icon.png" alt="吉祥物" />
      <div class="welcome-greeting">
        <h2 v-if="isLoggedIn" class="welcome-subtitle">你好，{{ user.nickname }}</h2>
        <h2 v-else class="welcome-subtitle">你好</h2>
      </div>
    </div>
    <h1 class="welcome-title">{{ isLoggedIn ? title : guestTitle }}</h1>
  </div>
</template>

<script setup lang="ts">
import { isLoggedIn, user } from '@/store'

// NOTE: props are auto-exposed to template via defineProps
withDefaults(defineProps<{
  /** Title shown when user is logged in */
  title?: string
  /** Title shown when user is not logged in (defaults to title) */
  guestTitle?: string
}>(), {
  title: '今天我可以帮你完成哪些工程算量呢？',
  guestTitle: '登录后即可开始使用工程算量服务',
})
</script>

<style scoped>
.welcome-section {
  text-align: center;
}

.welcome-header {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-bottom: 8px;
}

.mascot-icon {
  width: 160px;
  height: 160px;
  object-fit: contain;
}

.welcome-greeting {
  display: flex;
  align-items: center;
}

.welcome-subtitle {
  font-size: 24px;
  font-weight: 500;
  color: #666;
  margin: 0;
}

.welcome-title {
  font-size: 32px;
  font-weight: 700;
  color: #1a1a1a;
  margin: 0;
  line-height: 1.4;
}
</style>
