<template>
  <div class="official-page">
    <!-- Navigation -->
    <NavBar
      @scroll-to="scrollTo"
      @go-app="router.push('/app')"
    />

    <!-- Main Content -->
    <main>
      <!-- Hero Section -->
      <section id="hero" class="hero-section">
        <canvas ref="particleCanvas" class="particle-canvas"></canvas>
        <div class="hero-content">
          <div class="hero-tag">
            明新智算 · AI算量大模型
          </div>
          <h1 class="hero-title">
            <span v-for="(char, index) in titleChars" :key="index" class="hero-char" :style="{ animationDelay: `${0.3 + index * 0.05}s` }">
              {{ char }}
            </span>
          </h1>
          <div class="hero-subtitle">
            MAXI Multimodal Large Language Model
          </div>
          <p class="hero-desc" ref="heroDescRef">
            融合多模态理解、推理与生成能力，实现工程造价智能计算与 BIM "一键"建模
          </p>
          <div class="hero-buttons" ref="heroButtonsRef">
            <a href="#product" class="btn-hero-primary" @click.prevent="scrollTo('product')">
              查看产品演示
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <path d="M6 4L10 8L6 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </a>
            <a href="#api" class="btn-hero-outline" @click.prevent="scrollTo('api')">
              API 接入
            </a>
            <a href="#overview" class="btn-hero-red" @click.prevent="scrollTo('overview')">
              咨询与合作
            </a>
          </div>
        </div>
        <div class="scroll-indicator">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M12 5v14M5 12l7 7 7-7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </div>
      </section>

      <!-- Overview Section -->
      <section id="overview" class="overview-section" ref="overviewRef">
        <div class="floating-orb orb-hero-1"></div>
        <div class="floating-orb orb-hero-2"></div>
        <div class="overview-content">
          <div class="overview-grid">
            <div class="overview-left">
              <span class="section-label">关于MAXI大模型</span>
              <h2 class="overview-title">
                多模态大模型<br />工程智能算量
              </h2>
            </div>
            <div class="overview-right">
              <p class="overview-text">
                MAXI大模型是由苏州明新智算科技有限公司自主研发的面向建设工程造价与 BIM 建模的专用大模型，其创新性地融合三种模态输入，实现建设工程构件与管线的自动识别、智能切分与算量精准计算。
              </p>
              <p class="overview-text">
                基于海量建设工程数据与造价规范语料训练，模型深度理解 CAD 图纸、BIM 模型及工程量清单，可自动输出符合国家标准的造价数据，大幅提升造价工程师的工作效率与计算精度。
              </p>
              <div class="overview-tags">
                <span v-for="tag in featureTags" :key="tag" class="feature-tag">{{ tag }}</span>
              </div>
            </div>
          </div>
        </div>
        <div class="stats-bar" ref="statsRef">
          <div v-for="(stat, index) in stats" :key="index" class="stat-item">
            <span class="stat-value">
              <span class="stat-number">{{ animatedStats[index] }}</span>
              <span class="stat-suffix">{{ stat.suffix }}</span>
            </span>
            <span class="stat-label">{{ stat.label }}</span>
          </div>
        </div>
      </section>

      <!-- Capabilities Section -->
      <section id="capabilities" class="capabilities-section" ref="capabilitiesRef">
        <div class="floating-orb orb-cap-1"></div>
        <div class="floating-orb orb-cap-2"></div>
        <div class="capabilities-content">
          <div class="section-header">
            <span class="section-badge">核心能力</span>
            <h2 class="section-title">多模态数据融合，覆盖算量全流程</h2>
            <p class="section-desc">从图纸解析到算量输出，每一步都由 AI 精准驱动</p>
          </div>
          <div class="capabilities-grid">
            <div
              v-for="(cap, index) in capabilities"
              :key="cap.title"
              class="capability-card"
              :style="{ animationDelay: `${index * 0.1}s` }"
            >
              <span class="cap-icon">
                <component :is="cap.iconComponent" />
              </span>
              <h3 class="cap-title">{{ cap.title }}</h3>
              <p class="cap-desc">{{ cap.desc }}</p>
            </div>
          </div>
        </div>
      </section>

      <!-- Product Section -->
      <section id="product" class="product-section" ref="productRef">
        <div class="product-grid-bg"></div>
        <div class="product-orb"></div>
        <div class="product-content">
          <div class="section-header">
            <span class="section-badge">产品演示</span>
            <h2 class="section-title">从图纸到 BIM，全流程 AI 驱动</h2>
            <p class="section-desc">MAXI大模型深度集成算量工作流，实现全流程智能化</p>
          </div>
          <div class="product-layout">
            <div class="product-steps">
              <div
                v-for="(step, index) in productSteps"
                :key="step.num"
                class="product-step"
                :class="{ active: activeStep === index }"
                @click="switchStep(index)"
              >
                <div class="step-indicator">
                  <span class="step-number">{{ step.num }}</span>
                  <div v-if="index < productSteps.length - 1" class="step-line"></div>
                </div>
                <div class="step-content">
                  <div class="step-header">
                    <h3 class="step-title">{{ step.title }}</h3>
                    <span v-if="activeStep === index" class="step-tag">{{ step.tag }}</span>
                  </div>
                  <p v-if="activeStep === index" class="step-desc">{{ step.desc }}</p>
                </div>
              </div>
              <div class="step-progress">
                <div
                  v-for="(_, index) in productSteps"
                  :key="index"
                  class="progress-bar"
                >
                  <div class="progress-fill" :class="{ active: activeStep === index }"></div>
                </div>
              </div>
            </div>
            <div class="product-preview">
              <transition name="step-fade" mode="out-in">
                <div class="browser-mockup" :key="activeStep">
                  <div class="browser-chrome">
                    <div class="browser-dots">
                      <span class="dot dot-red"></span>
                      <span class="dot dot-yellow"></span>
                      <span class="dot dot-green"></span>
                    </div>
                    <div class="browser-url">
                      mingxin.ai/{{ productSteps[activeStep].tag.toLowerCase().replace(/\s/g, '-') }}
                    </div>
                  </div>
                  <div class="browser-content">
                    <img
                      :src="productSteps[activeStep].image"
                      :alt="productSteps[activeStep].title"
                      class="screenshot-image"
                    />
                    <div class="screenshot-gradient"></div>
                  </div>
                </div>
              </transition>
              <div class="preview-footer">
                <transition name="text-fade" mode="out-in">
                  <p :key="activeStep" class="preview-caption">{{ productSteps[activeStep].title }} — {{ productSteps[activeStep].desc.substring(0, 45) }}...</p>
                </transition>
                <div class="preview-dots">
                  <button
                    v-for="(_, index) in productSteps"
                    :key="index"
                    class="preview-dot"
                    :class="{ active: activeStep === index }"
                    @click="switchStep(index)"
                  ></button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- API Section -->
      <section id="api" class="api-section" ref="apiRef">
        <div class="floating-orb orb-api"></div>
        <div class="api-content">
          <div class="api-card">
            <div class="api-left">
              <span class="section-label-light">API 集成</span>
              <h2 class="api-title">轻松集成与调用</h2>
              <p class="api-desc">
                通过标准的 API 兼容接口，开发者可以将MAXI大模型的能力快速集成到工程管理系统或 BIM 平台中。支持上传 CAD 图纸、BIM 模型文件，自动返回工程量与造价数据与 BIM 模型。
              </p>
              <div class="api-languages">
                <span v-for="lang in languages" :key="lang" class="lang-tag">{{ lang }}</span>
              </div>
            </div>
            <div class="api-right">
              <div class="code-block">
                <div class="code-header">
                  <div class="code-dots">
                    <span class="dot dot-red"></span>
                    <span class="dot dot-yellow"></span>
                    <span class="dot dot-green"></span>
                  </div>
                  <button class="copy-btn" @click="copyCode">
                    <svg v-if="!copied" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <rect x="9" y="9" width="13" height="13" rx="2" />
                      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                    </svg>
                    <svg v-else width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M20 6L9 17l-5-5" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                    {{ copied ? '已复制' : '复制' }}
                  </button>
                </div>
                <pre class="code-content"><code>{{ codeSnippet }}</code></pre>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Footer Section -->
      <footer class="footer-section">
        <div class="footer-content">
          <div class="footer-top">
            <img src="/logo.png" alt="明新智算" class="footer-logo" />
            <p class="footer-slogan">
              致力于构建安全、可靠、可信的人工智能技术，持续深耕建设工程垂直场景，以扎实的工程落地能力推动国产AI不断向前！
            </p>
          </div>
          <div class="footer-links-grid">
            <div class="footer-links-col">
              <h4 class="footer-col-title">模型</h4>
              <ul class="footer-link-list">
                <li><button @click="scrollTo('overview')">模型概述</button></li>
                <li><button @click="scrollTo('capabilities')">核心能力</button></li>
                <li><button @click="scrollTo('product')">产品演示</button></li>
              </ul>
            </div>
            <div class="footer-links-col">
              <h4 class="footer-col-title">开发者</h4>
              <ul class="footer-link-list">
                <li><button @click="scrollTo('api')">API 文档</button></li>
                <li><span>GitHub</span></li>
              </ul>
            </div>
            <div class="footer-links-col">
              <h4 class="footer-col-title">关于</h4>
              <ul class="footer-link-list">
                <li><span>公司介绍</span></li>
                <li><span>联系方式</span></li>
                <li><span>加入我们</span></li>
              </ul>
            </div>
            <div class="footer-links-col">
              <h4 class="footer-col-title">法律条款</h4>
              <ul class="footer-link-list">
                <li><span>用户协议</span></li>
                <li><span>隐私政策</span></li>
                <li><span>用户反馈</span></li>
              </ul>
            </div>
          </div>
          <div class="footer-bottom">
            <p class="copyright">© {{ currentYear }} 苏州明新智算科技有限公司 版权所有</p>
            <div class="legal-links">
              <a href="https://beian.miit.gov.cn" target="_blank" rel="noopener noreferrer">苏ICP备2026022475号</a>
              <span class="divider">|</span>
              <a href="https://www.cac.gov.cn" target="_blank" rel="noopener noreferrer">生成式人工智能服务备案</a>
            </div>
          </div>
        </div>
      </footer>
    </main>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted,ref } from 'vue'
import { useRouter } from 'vue-router'

import NavBar from '@/components/official-page/NavBar.vue'
import { useParticleCanvas } from '@/composables/official-page/useParticleCanvas'
import { useStatsCounter } from '@/composables/official-page/useStatsCounter'
import {
  capabilities,
  codeSnippet,
  featureTags,
  languages,
  productSteps,
  stats,
  titleChars,
} from '@/constants/official-page'

// Navigation state
const router = useRouter()

// Hero section
const particleCanvas = ref<HTMLCanvasElement | null>(null)
useParticleCanvas(particleCanvas)

// Overview section
const statsRef = ref<HTMLElement | null>(null)
const { animatedStats } = useStatsCounter(statsRef, stats)

// Product section
const activeStep = ref(0)
let autoPlayTimer: ReturnType<typeof setInterval> | null = null

// API section
const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | null = null

const currentYear = new Date().getFullYear()

// Functions
function scrollTo(id: string) {
  const el = document.getElementById(id)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

function switchStep(index: number) {
  activeStep.value = index
}

function startAutoPlay() {
  autoPlayTimer = setInterval(() => {
    activeStep.value = (activeStep.value + 1) % productSteps.length
  }, 6000)
}

function stopAutoPlay() {
  if (autoPlayTimer) {
    clearInterval(autoPlayTimer)
    autoPlayTimer = null
  }
}

async function copyCode() {
  try {
    await navigator.clipboard.writeText(codeSnippet)
    copied.value = true
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => { copied.value = false }, 2000)
  } catch (err) {
    console.error('Copy failed:', err)
  }
}

onMounted(() => {
  startAutoPlay()
})

onUnmounted(() => {
  stopAutoPlay()
  if (copiedTimer) clearTimeout(copiedTimer)
})
</script>

<style scoped>
/* Base styles */
.official-page {
  --primary: #1a56db;
  --primary-dark: #1e40af;
  --accent-red: #e02424;
  --accent-red-dark: #b91c1c;
  --foreground: #0f172a;
  --muted: #64748b;
  --border: #c8d0e0;
  --card-bg: #e8ecf2;
  --font-mono: "JetBrains Mono", "SF Mono", monospace;
}

.official-page {
  background-color: #f5f7fa;
  color: #0f172a;
  font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif;
  overflow-x: hidden;
  -webkit-font-smoothing: antialiased;
  width: 100%;
  min-height: 100vh;
}

/* Hero Section */
.hero-section {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  overflow: hidden;
  min-height: 100vh;
  padding-top: 120px;
  padding-bottom: 80px;
  padding-left: clamp(1.5rem, 5vw, 4rem);
  padding-right: clamp(1.5rem, 5vw, 4rem);
  background: radial-gradient(ellipse at 50% 0%, rgba(26,86,219,0.04) 0%, transparent 60%);
}

.particle-canvas {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
  pointer-events: none;
}

.hero-content {
  position: relative;
  z-index: 10;
  max-width: 64rem;
  margin: 0 auto;
}

.hero-tag {
  display: inline-block;
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0.2em;
  padding: 0.375rem 1rem;
  border-radius: 9999px;
  color: #1a56db;
  background-color: rgba(26, 86, 219, 0.08);
  border: 1px solid rgba(26, 86, 219, 0.15);
  margin-bottom: 1.5rem;
}

.hero-title {
  font-size: clamp(3.5rem, 6vw, 7.5rem);
  font-weight: 500;
  line-height: 1.05;
  letter-spacing: 0.08em;
  color: #0f172a;
  margin-bottom: 0.5rem;
}

.hero-char {
  display: inline-block;
  opacity: 0;
  transform-style: preserve-3d;
  text-shadow: 0 0 60px rgba(26,86,219,0.08);
  animation: charReveal 0.6s ease-out forwards;
}

@keyframes charReveal {
  from {
    opacity: 0;
    transform: translateY(30px) rotateX(-40deg);
  }
  to {
    opacity: 1;
    transform: translateY(0) rotateX(0);
  }
}

.hero-subtitle {
  font-family: var(--font-mono);
  font-size: 0.875rem;
  letter-spacing: 0.15em;
  color: #94a3b8;
  margin-bottom: 1rem;
}

.hero-desc {
  font-size: clamp(1rem, 1.5vw, 1.25rem);
  line-height: 1.7;
  color: #64748b;
  max-width: 40rem;
  margin: 0 auto 2.5rem;
  opacity: 0;
  animation: fadeInUp 0.8s ease-out 0.8s forwards;
}

.hero-buttons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  opacity: 0;
  animation: fadeInUp 0.6s ease-out 1.1s forwards;
}

@keyframes fadeInUp {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.btn-hero-primary {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.875rem 1.75rem;
  font-size: 0.875rem;
  font-weight: 500;
  border-radius: 9999px;
  transition: all 0.3s ease;
  background-color: #1a56db;
  color: #ffffff;
  box-shadow: 0 4px 20px rgba(26,86,219,0.25);
}

.btn-hero-primary:hover {
  background-color: #1e40af;
  transform: translateY(-2px);
  box-shadow: 0 8px 30px rgba(26,86,219,0.35);
}

.btn-hero-outline {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.875rem 1.75rem;
  font-size: 0.875rem;
  font-weight: 500;
  border-radius: 9999px;
  transition: all 0.3s ease;
  background-color: transparent;
  color: #0f172a;
  border: 1px solid #c8d0e0;
}

.btn-hero-outline:hover {
  border-color: #1a56db;
  transform: translateY(-2px);
}

.btn-hero-red {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.875rem 1.75rem;
  font-size: 0.875rem;
  font-weight: 500;
  border-radius: 9999px;
  transition: all 0.3s ease;
  background-color: #e02424;
  color: #ffffff;
  box-shadow: 0 4px 20px rgba(224,36,36,0.2);
}

.btn-hero-red:hover {
  background-color: #b91c1c;
  transform: translateY(-2px);
  box-shadow: 0 8px 30px rgba(224,36,36,0.3);
}

.scroll-indicator {
  position: absolute;
  bottom: 2rem;
  left: 50%;
  transform: translateX(-50%);
  color: #c8d0e0;
  z-index: 10;
  animation: bounce 2s infinite;
}

@keyframes bounce {
  0%, 20%, 50%, 80%, 100% {
    transform: translateX(-50%) translateY(0);
  }
  40% {
    transform: translateX(-50%) translateY(-10px);
  }
  60% {
    transform: translateX(-50%) translateY(-5px);
  }
}

/* Overview Section */
.overview-section {
  position: relative;
  padding: 15vh clamp(1.5rem, 5vw, 4rem);
}

.floating-orb {
  position: absolute;
  pointer-events: none;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(26,86,219,0.08) 0%, transparent 70%);
  filter: blur(100px);
}

.orb-hero-1 {
  top: 10%;
  right: 5%;
  width: 500px;
  height: 500px;
}

.orb-hero-2 {
  bottom: 20%;
  left: -5%;
  width: 400px;
  height: 400px;
}

.orb-cap-1 {
  top: 30%;
  left: 10%;
  width: 350px;
  height: 350px;
  filter: blur(70px);
}

.orb-cap-2 {
  bottom: 10%;
  right: 5%;
  width: 300px;
  height: 300px;
  background: radial-gradient(circle, rgba(59,130,246,0.05) 0%, transparent 70%);
  filter: blur(60px);
}

.orb-api {
  top: 20%;
  left: -10%;
  width: 450px;
  height: 450px;
}

.overview-content {
  position: relative;
  z-index: 10;
  max-width: 80rem;
  margin: 0 auto;
}

.overview-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 3rem;
}

@media (min-width: 1024px) {
  .overview-grid {
    grid-template-columns: 5fr 7fr;
    gap: 5rem;
  }
}

.section-label {
  display: block;
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: #94a3b8;
  margin-bottom: 1rem;
}

.section-label-light {
  display: block;
  font-size: 0.875rem;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: rgba(241,245,249,0.4);
  margin-bottom: 1.5rem;
}

.overview-title {
  font-size: clamp(1.75rem, 3vw, 2.75rem);
  font-weight: 500;
  line-height: 1.2;
  letter-spacing: -0.02em;
  color: #0f172a;
}

.overview-text {
  font-size: 1.0625rem;
  line-height: 1.8;
  color: #64748b;
  margin-bottom: 1.5rem;
}

.overview-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.feature-tag {
  padding: 0.5rem 1rem;
  font-size: 0.875rem;
  border-radius: 9999px;
  background-color: #eef2f7;
  color: #475569;
  transition: all 0.3s ease;
}

.feature-tag:hover {
  box-shadow: 0 4px 12px rgba(0,0,0,0.08);
}

/* Stats Bar */
.stats-bar {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  margin-top: 5rem;
  border-radius: 1rem;
  background-color: #0f172a;
  overflow: hidden;
  box-shadow: 0 20px 60px rgba(15,23,42,0.15);
}

@media (min-width: 768px) {
  .stats-bar {
    grid-template-columns: repeat(4, 1fr);
  }
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2.5rem 1rem;
  text-align: center;
}

@media (min-width: 768px) {
  .stat-item:not(:last-child) {
    border-right: 1px solid rgba(241,245,249,0.08);
  }
}

.stat-value {
  font-size: 1.875rem;
  font-weight: 500;
  color: #f1f5f9;
  letter-spacing: -0.02em;
  margin-bottom: 0.5rem;
}

@media (min-width: 768px) {
  .stat-value {
    font-size: 2.25rem;
  }
}

.stat-suffix {
  font-family: var(--font-mono);
}

.stat-label {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: rgba(241,245,249,0.45);
}

/* Capabilities Section */
.capabilities-section {
  position: relative;
  padding: 10vh clamp(1.5rem, 5vw, 4rem);
}

.capabilities-content {
  position: relative;
  z-index: 10;
  max-width: 80rem;
  margin: 0 auto;
}

.section-header {
  text-align: center;
  margin-bottom: 4rem;
}

.section-badge {
  display: inline-block;
  font-size: 0.875rem;
  font-weight: 500;
  letter-spacing: 0.15em;
  padding: 0.75rem 2rem;
  border-radius: 9999px;
  color: #1a56db;
  background-color: rgba(26,86,219,0.06);
  border: 1px solid rgba(26,86,219,0.12);
  margin-bottom: 1rem;
}

.section-title {
  font-size: clamp(1.75rem, 3vw, 2.75rem);
  font-weight: 500;
  line-height: 1.2;
  letter-spacing: -0.02em;
  color: #0f172a;
  margin-bottom: 1rem;
}

.section-desc {
  font-size: 1rem;
  line-height: 1.7;
  color: #94a3b8;
  max-width: 32rem;
  margin: 0 auto;
}

.capabilities-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.25rem;
}

@media (min-width: 768px) {
  .capabilities-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 1024px) {
  .capabilities-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.capability-card {
  padding: 2rem 2.5rem;
  background-color: #ffffff;
  border-radius: 1rem;
  border: 1px solid #eef2f7;
  transition: all 0.3s ease;
  opacity: 0;
  animation: fadeInUp 0.7s ease-out forwards;
}

.capability-card:hover {
  border-color: rgba(26,86,219,0.15);
  box-shadow: 0 8px 40px rgba(26,86,219,0.08), 0 0 0 1px rgba(26,86,219,0.08);
}

.cap-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  border-radius: 0.75rem;
  background-color: #f0f5ff;
  color: #1a56db;
  margin-bottom: 1.5rem;
  box-shadow: 0 2px 8px rgba(26,86,219,0.06);
}

.cap-title {
  font-size: 1.125rem;
  font-weight: 500;
  color: #0f172a;
  margin-bottom: 0.75rem;
}

.cap-desc {
  font-size: 0.9375rem;
  line-height: 1.7;
  color: #94a3b8;
}

/* Product Section */
.product-section {
  position: relative;
  padding: 12vh clamp(1.5rem, 5vw, 4rem);
  background-color: #ffffff;
}

.product-grid-bg {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    linear-gradient(rgba(26,86,219,0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(26,86,219,0.03) 1px, transparent 1px);
  background-size: 60px 60px;
  mask-image: radial-gradient(ellipse at 50% 50%, black 30%, transparent 70%);
  -webkit-mask-image: radial-gradient(ellipse at 50% 50%, black 30%, transparent 70%);
}

.product-orb {
  position: absolute;
  top: 0;
  right: 0;
  width: 500px;
  height: 500px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(26,86,219,0.04) 0%, transparent 70%);
  filter: blur(60px);
  transform: translate(30%, -30%);
  pointer-events: none;
}

.product-content {
  position: relative;
  z-index: 10;
  max-width: 80rem;
  margin: 0 auto;
}

.product-layout {
  display: grid;
  grid-template-columns: 1fr;
  gap: 2rem;
}

@media (min-width: 1024px) {
  .product-layout {
    grid-template-columns: 4fr 8fr;
    gap: 3rem;
  }
}

.product-steps {
  display: flex;
  flex-direction: column;
}

.product-step {
  padding: 1.5rem 0;
  border-bottom: 1px solid #eef2f7;
  cursor: pointer;
  opacity: 0.55;
  transition: opacity 0.3s ease;
}

.product-step:last-child {
  border-bottom: none;
}

.product-step.active {
  opacity: 1;
}

.product-step:hover {
  opacity: 0.8;
}

.step-indicator {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
  margin-right: 1rem;
}

.step-number {
  font-family: var(--font-mono);
  font-size: 0.875rem;
  font-weight: 500;
  color: #cbd5e1;
  transition: color 0.3s;
}

.product-step.active .step-number {
  color: #1a56db;
}

.step-line {
  width: 1px;
  height: 2rem;
  margin-top: 0.5rem;
  background-color: #eef2f7;
  transition: background-color 0.3s;
}

.product-step.active .step-line {
  background-color: rgba(26,86,219,0.2);
}

.product-step {
  display: flex;
  align-items: flex-start;
}

.step-content {
  flex: 1;
  min-width: 0;
}

.step-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.375rem;
}

.step-title {
  font-size: 1.0625rem;
  font-weight: 500;
  color: #64748b;
  transition: color 0.3s;
}

.product-step.active .step-title {
  color: #0f172a;
}

.step-tag {
  flex-shrink: 0;
  font-size: 0.6875rem;
  padding: 0.125rem 0.625rem;
  border-radius: 9999px;
  font-weight: 500;
  background-color: rgba(26,86,219,0.08);
  color: #1a56db;
}

.step-desc {
  font-size: 0.875rem;
  line-height: 1.6;
  color: #94a3b8;
  max-height: 0;
  opacity: 0;
  overflow: hidden;
  transition: all 0.35s ease-in-out;
}

.product-step.active .step-desc {
  max-height: 100px;
  opacity: 1;
}

.step-progress {
  display: flex;
  gap: 0.5rem;
  margin-top: 1.5rem;
}

.progress-bar {
  flex: 1;
  height: 0.125rem;
  border-radius: 9999px;
  background-color: #eef2f7;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  width: 0;
  border-radius: 9999px;
  background-color: #1a56db;
  transition: width 0.5s ease;
}

.progress-fill.active {
  width: 100%;
}

/* Browser Mockup */
.product-preview {
  width: 100%;
  position: relative;
}

.browser-mockup {
  border-radius: 1rem;
  overflow: hidden;
  background-color: #0f172a;
  border: 1px solid #1e293b;
  box-shadow: 0 32px 80px rgba(15,23,42,0.25), 0 0 0 1px rgba(26,86,219,0.06), inset 0 1px 0 rgba(241,245,249,0.04);
}

.browser-chrome {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.875rem 1.25rem;
  border-bottom: 1px solid #1e293b;
}

.browser-dots {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.dot {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  display: inline-block;
  box-shadow: inset 0 0 0 0.5px rgba(0,0,0,0.1);
}

.dot-red { background-color: #ff5f56; }
.dot-yellow { background-color: #ffbd2e; }
.dot-green { background-color: #27c93f; }

.browser-url {
  flex: 1;
  padding: 0.375rem 1rem;
  border-radius: 0.5rem;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  text-align: center;
  background-color: rgba(241,245,249,0.04);
  color: rgba(241,245,249,0.35);
  border: 1px solid rgba(241,245,249,0.06);
}

.browser-content {
  position: relative;
  line-height: 0;
}

.screenshot-image {
  width: 100%;
  display: block;
  border-radius: 0;
}

.screenshot-gradient {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 5rem;
  background: linear-gradient(to top, #0f172a, transparent);
  pointer-events: none;
}

.preview-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 1.25rem;
  padding: 0 0.25rem;
}

.preview-caption {
  font-size: 0.875rem;
  color: #94a3b8;
}

.preview-dots {
  display: flex;
  gap: 0.5rem;
}

.preview-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: #cbd5e1;
  transition: all 0.3s ease;
  border: none;
  cursor: pointer;
  padding: 0;
}

.preview-dot.active {
  width: 24px;
  border-radius: 4px;
  background-color: #1a56db;
}

/* Step transition animations */
.step-fade-enter-active,
.step-fade-leave-active {
  transition: all 0.35s ease-in-out;
}

.step-fade-enter-from {
  opacity: 0;
  transform: translateX(30px);
}

.step-fade-enter-to {
  opacity: 1;
  transform: translateX(0);
}

.step-fade-leave-from {
  opacity: 1;
  transform: translateX(0);
}

.step-fade-leave-to {
  opacity: 0;
  transform: translateX(-30px);
}

.text-fade-enter-active,
.text-fade-leave-active {
  transition: all 0.25s ease-in-out;
}

.text-fade-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.text-fade-enter-to {
  opacity: 1;
  transform: translateY(0);
}

.text-fade-leave-from {
  opacity: 1;
  transform: translateY(0);
}

.text-fade-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

/* API Section */
.api-section {
  position: relative;
  padding: 10vh clamp(1.5rem, 5vw, 4rem);
}

.api-content {
  position: relative;
  z-index: 10;
  max-width: 80rem;
  margin: 0 auto;
}

.api-card {
  padding: clamp(2.5rem, 5vw, 4rem);
  background-color: #0f172a;
  color: #f1f5f9;
  border-radius: 1.5rem;
  box-shadow: 0 24px 80px rgba(15,23,42,0.15), 0 0 0 1px rgba(26,86,219,0.06);
  overflow: hidden;
}

.api-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 3rem;
}

@media (min-width: 1024px) {
  .api-grid {
    grid-template-columns: 1fr 1fr;
    gap: 5rem;
  }
}

.api-title {
  font-size: clamp(1.75rem, 3vw, 2.5rem);
  font-weight: 500;
  line-height: 1.2;
  letter-spacing: -0.02em;
  color: #f1f5f9;
  margin-bottom: 1.5rem;
}

.api-desc {
  font-size: 1rem;
  line-height: 1.7;
  color: rgba(241,245,249,0.55);
}

.api-languages {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 2rem;
}

.lang-tag {
  padding: 0.5rem 1rem;
  font-size: 0.875rem;
  border-radius: 9999px;
  background-color: rgba(241,245,249,0.06);
  color: rgba(241,245,249,0.7);
  border: 1px solid rgba(241,245,249,0.08);
}

.code-block {
  border-radius: 0.75rem;
  overflow: hidden;
  background-color: #080c18;
  border: 1px solid rgba(241,245,249,0.06);
}

.code-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1.25rem;
  border-bottom: 1px solid rgba(241,245,249,0.06);
}

.copy-btn {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.75rem;
  color: rgba(241,245,249,0.4);
  transition: color 0.2s;
  background: none;
  border: none;
  cursor: pointer;
}

.copy-btn:hover {
  color: #f1f5f9;
}

.code-content {
  padding: 1.25rem;
  overflow-x: auto;
  font-family: var(--font-mono);
  font-size: 0.875rem;
  line-height: 1.7;
  color: #d4d0c8;
  margin: 0;
  white-space: pre;
}

/* Footer */
.footer-section {
  background-color: #0f172a;
  color: #f1f5f9;
  padding: clamp(3rem, 6vw, 5rem) clamp(1.5rem, 5vw, 4rem);
}

.footer-content {
  max-width: 80rem;
  margin: 0 auto;
}

.footer-top {
  padding-bottom: 3rem;
  margin-bottom: 3rem;
  border-bottom: 1px solid rgba(241,245,249,0.1);
}

.footer-logo {
  height: 3rem;
  width: auto;
  filter: brightness(1.2);
  margin-bottom: 1rem;
}

.footer-slogan {
  font-size: 0.9375rem;
  color: rgba(241,245,249,0.5);
  line-height: 1.6;
  max-width: 40rem;
}

.footer-links-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 2rem;
  margin-bottom: 4rem;
}

@media (min-width: 768px) {
  .footer-links-grid {
    grid-template-columns: repeat(4, 1fr);
  }
}

.footer-col-title {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: rgba(241,245,249,0.4);
  margin-bottom: 1.25rem;
}

.footer-link-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.footer-link-list li span,
.footer-link-list li button {
  font-size: 0.875rem;
  color: rgba(241,245,249,0.6);
  background: none;
  border: none;
  cursor: pointer;
  transition: color 0.3s;
  padding: 0;
  text-align: left;
}

.footer-link-list li button:hover {
  color: #f1f5f9;
}

.footer-bottom {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding-top: 2rem;
  border-top: 1px solid rgba(241,245,249,0.1);
}

@media (min-width: 768px) {
  .footer-bottom {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}

.copyright {
  font-size: 0.8125rem;
  color: rgba(241,245,249,0.35);
}

.legal-links {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.legal-links a {
  font-size: 0.75rem;
  color: rgba(241,245,249,0.3);
  transition: color 0.3s;
  text-decoration: none;
}

.legal-links a:hover {
  color: rgba(241,245,249,0.6);
}

.divider {
  font-size: 0.75rem;
  color: rgba(241,245,249,0.2);
}
</style>
