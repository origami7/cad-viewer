<template>
  <div class="welcome-section">
    <img class="mascot-icon" src="/cow-icon.png" alt="吉祥物" />
    <h2 v-if="isLoggedIn" class="welcome-subtitle">你好，{{ user.nickname }}</h2>
    <h2 v-else class="welcome-subtitle">你好</h2>
    <h1 class="welcome-title">{{ isLoggedIn ? '今天我可以帮你完成哪些工程算量呢？' : '登录后即可开始使用工程算量服务' }}</h1>
  </div>
</template>

<script setup lang="ts">
import { isLoggedIn, user } from '@/store'
</script>

<style scoped>
.welcome-section {
  text-align: center;
}

.mascot-icon {
  width: 80px;
  height: 80px;
  margin-bottom: 16px;
  object-fit: contain;
}

.welcome-subtitle {
  font-size: 20px;
  font-weight: 500;
  color: #666;
  margin: 0 0 8px 0;
}

.welcome-title {
  font-size: 32px;
  font-weight: 700;
  color: #1a1a1a;
  margin: 0;
  line-height: 1.4;
}
</style>
