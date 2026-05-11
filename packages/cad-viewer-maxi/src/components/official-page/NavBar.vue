<template>
  <nav
    class="nav-header"
    :class="{ 'nav-scrolled': scrolled }"
  >
    <div class="nav-container">
      <a href="#hero" class="nav-logo" @click.prevent="scrollTo('hero')">
        <img src="/logo.png" alt="明新智算" class="nav-logo-img" />
      </a>

      <div class="nav-items hidden-md">
        <a
          v-for="item in navItems"
          :key="item.id"
          :href="`#${item.id}`"
          class="nav-link"
          @click.prevent="emit('scroll-to', item.id)"
        >
          {{ item.label }}
        </a>
      </div>

      <div class="nav-actions hidden-lg">
        <button class="btn-primary" @click="emit('go-app')">在线体验</button>
      </div>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted,ref } from 'vue'

import { navItems } from '@/constants/official-page'

defineProps<{
}>()

const emit = defineEmits<{
  'scroll-to': [id: string]
  'go-app': []
}>()

const scrolled = ref(false)

function handleScroll() {
  scrolled.value = window.scrollY > 80
}

function scrollTo(id: string) {
  const el = document.getElementById(id)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

onMounted(() => {
  window.addEventListener('scroll', handleScroll, { passive: true })
})

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll)
})
</script>

<style scoped>
.nav-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 50;
  height: 72px;
  border-bottom: 1px solid transparent;
  background-color: transparent;
  transition: all 0.5s ease;
}

.nav-header.nav-scrolled {
  border-bottom-color: #dde3ec;
  background-color: rgba(245, 247, 250, 0.85);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.nav-container {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 100%;
  padding: 0 1.5rem;
}

@media (min-width: 1024px) {
  .nav-container {
    padding: 0 3rem;
  }
}

.nav-logo {
  display: flex;
  align-items: center;
}

.nav-logo-img {
  height: 40px;
  width: auto;
}

.nav-items {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.nav-link {
  padding: 0.5rem 1rem;
  font-size: 0.875rem;
  color: #64748b;
  border-radius: 9999px;
  transition: color 0.3s ease;
  cursor: pointer;
}

.nav-link:hover {
  color: #0f172a;
}

.nav-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.btn-login {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  font-size: 0.875rem;
  font-weight: 500;
  border-radius: 9999px;
  transition: all 0.3s ease;
  background-color: rgba(26, 86, 219, 0.1);
  color: #1a56db;
  border: 1px solid rgba(26, 86, 219, 0.2);
}

.btn-login:hover {
  background-color: rgba(26, 86, 219, 0.15);
}

.btn-primary {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  font-size: 0.875rem;
  font-weight: 500;
  border-radius: 9999px;
  transition: all 0.3s ease;
  background-color: #1a56db;
  color: #ffffff;
  border: none;
  cursor: pointer;
}

.btn-primary:hover {
  background-color: #1e40af;
}

.hidden-md {
  display: none;
}

@media (min-width: 768px) {
  .hidden-md {
    display: flex;
  }
}

.hidden-lg {
  display: flex;
}

@media (min-width: 1024px) {
  .hidden-lg {
    display: flex;
  }
}
</style>
