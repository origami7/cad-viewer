<template>
  <div :class="['message-bubble', `bubble-${role}`]">
    <div class="bubble-avatar">
      <div v-if="role === 'user'" class="avatar-user">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/>
        </svg>
      </div>
      <div v-else class="avatar-ai">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z"/>
        </svg>
      </div>
    </div>

    <div class="bubble-content">
      <div v-if="isLoading" class="typing-indicator">
        <span class="dot" />
        <span class="dot" />
        <span class="dot" />
      </div>
      <template v-else>
        <div class="bubble-text markdown-body" v-html="renderedContent" />

        <!-- 来源下拉 -->
        <div v-if="sources && sources.length > 0" class="sources-section">
          <button class="sources-toggle" @click="sourcesOpen = !sourcesOpen">
            <svg
              class="toggle-icon"
              :class="{ rotated: sourcesOpen }"
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" stroke-linecap="round" stroke-linejoin="round"/>
              <polyline points="13,2 13,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            参考文档 ({{ sources.length }})
          </button>
          <Transition name="sources-expand">
            <ul v-if="sourcesOpen" class="sources-list">
              <li v-for="source in sources" :key="source.id" class="source-item">
                <span class="source-badge">{{ source.id }}: {{ source.doc_name }}</span>
              </li>
            </ul>
          </Transition>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import MarkdownIt from 'markdown-it'
import hljs from 'highlight.js'
import type { Source } from '@/types/conversation'

const props = defineProps<{
  role: 'user' | 'assistant'
  content: string
  isLoading?: boolean
  sources?: Source[]
}>()

const isLoading = computed(() => props.isLoading ?? false)
const sourcesOpen = ref(false)

const md = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
  breaks: true,
  highlight(str: string, lang: string): string {
    const language = lang && hljs.getLanguage(lang) ? lang : ''
    try {
      if (language) {
        return (
          `<pre class="hljs-code-block"><code class="hljs language-${language}">` +
          hljs.highlight(str, { language, ignoreIllegals: true }).value +
          `</code></pre>`
        )
      }
      return (
        `<pre class="hljs-code-block"><code class="hljs">` +
        hljs.highlightAuto(str).value +
        `</code></pre>`
      )
    }
    catch {
      return `<pre class="hljs-code-block"><code>${str}</code></pre>`
    }
  },
})

const renderedContent = computed(() => md.render(props.content))
</script>

<style scoped>
.message-bubble {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  max-width: 100%;
}

.bubble-user {
  flex-direction: row-reverse;
}

.bubble-user .bubble-content {
  align-items: flex-end;
}

.bubble-user .bubble-text {
  background-color: #3761ff;
  color: #ffffff;
  border-radius: 16px 16px 4px 16px;
}

.bubble-assistant {
  flex-direction: row;
}

.bubble-assistant .bubble-text {
  background-color: #ffffff;
  color: #1a1a1a;
  border-radius: 16px 16px 16px 4px;
}

.bubble-avatar {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.avatar-user {
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #3761ff 0%, #5a7fff 100%);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar-ai {
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #f0f0f0 0%, #e0e0e0 100%);
  color: #666;
  display: flex;
  align-items: center;
  justify-content: center;
}

.bubble-content {
  display: flex;
  flex-direction: column;
  max-width: 75%;
}

.bubble-text {
  padding: 12px 16px;
  font-size: 14px;
  line-height: 1.7;
  word-break: break-word;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}

.typing-indicator {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 12px 16px;
  background-color: #ffffff;
  border-radius: 16px 16px 16px 4px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: #94a3b8;
  animation: typing-bounce 1.4s ease-in-out infinite;
}

.dot:nth-child(2) { animation-delay: 0.2s; }
.dot:nth-child(3) { animation-delay: 0.4s; }

@keyframes typing-bounce {
  0%, 60%, 100% { transform: translateY(0); }
  30% { transform: translateY(-5px); }
}

/* ── Markdown body styles ────────────────────────────────────── */

.markdown-body :deep(p) {
  margin: 0 0 8px;
}
.markdown-body :deep(p:last-child) {
  margin-bottom: 0;
}

.markdown-body :deep(code) {
  font-family: 'Fira Code', 'Cascadia Code', 'Consolas', monospace;
  font-size: 0.875em;
  border-radius: 4px;
  padding: 1px 5px;
}

/* inline code: user bubble uses light tint, assistant uses dark tint */
.bubble-user .markdown-body :deep(code):not(pre code) {
  background-color: rgba(255, 255, 255, 0.2);
  color: inherit;
}

.bubble-assistant .markdown-body :deep(code):not(pre code) {
  background-color: #f0f2f5;
  color: #c0392b;
}

/* code blocks */
.bubble-user .markdown-body :deep(pre),
.bubble-user .markdown-body :deep(.hljs-code-block) {
  background-color: rgba(0, 0, 0, 0.2);
  color: #e8e8e8;
  overflow-x: auto;
  border-radius: 8px;
  margin: 8px 0;
}
.bubble-user .markdown-body :deep(.hljs-keyword),
.bubble-user .markdown-body :deep(.hljs-built_in) {
  color: #a8d8ff;
}
.bubble-user .markdown-body :deep(.hljs-string) {
  color: #ffe082;
}

.bubble-assistant .markdown-body :deep(pre),
.bubble-assistant .markdown-body :deep(.hljs-code-block) {
  background-color: #1e1e1e;
  color: #d4d4d4;
  overflow-x: auto;
  border-radius: 8px;
  margin: 8px 0;
}
.bubble-assistant .markdown-body :deep(.hljs-keyword),
.bubble-assistant .markdown-body :deep(.hljs-built_in) {
  color: #569cd6;
}
.bubble-assistant .markdown-body :deep(.hljs-string) {
  color: #ce9178;
}

/* hljs code element inside pre */
.markdown-body :deep(pre code) {
  display: block;
  padding: 12px 16px;
  font-size: 13px;
  line-height: 1.6;
  overflow-x: auto;
}

.markdown-body :deep(ul),
.markdown-body :deep(ol) {
  margin: 4px 0 8px;
  padding-left: 20px;
}
.markdown-body :deep(li) {
  margin-bottom: 2px;
}

.markdown-body :deep(blockquote) {
  margin: 8px 0;
  padding: 6px 12px;
  border-radius: 6px;
  border-left: 3px solid;
}
.bubble-user .markdown-body :deep(blockquote) {
  background-color: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.4);
  color: rgba(255, 255, 255, 0.9);
}
.bubble-assistant .markdown-body :deep(blockquote) {
  background-color: #f0f4ff;
  border-color: #3761ff;
  color: #374151;
}

.markdown-body :deep(table) {
  border-collapse: collapse;
  width: 100%;
  margin: 8px 0;
  font-size: 13px;
}
.markdown-body :deep(th),
.markdown-body :deep(td) {
  border: 1px solid;
  padding: 6px 10px;
  text-align: left;
}
.bubble-user .markdown-body :deep(th),
.bubble-user .markdown-body :deep(td) {
  border-color: rgba(255, 255, 255, 0.3);
}
.bubble-assistant .markdown-body :deep(th),
.bubble-assistant .markdown-body :deep(td) {
  border-color: #e5e7eb;
}
.bubble-user .markdown-body :deep(th) {
  background-color: rgba(255, 255, 255, 0.15);
}
.bubble-assistant .markdown-body :deep(th) {
  background-color: #f3f4f6;
}

.markdown-body :deep(a) {
  text-decoration: underline;
}
.bubble-user .markdown-body :deep(a) {
  color: #bfdbfe;
}
.bubble-assistant .markdown-body :deep(a) {
  color: #3761ff;
}

/* ── Sources section ─────────────────────────────────────────── */
.sources-section {
  margin-top: 8px;
}

.sources-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border: 1px solid #e5e7eb;
  border-radius: 14px;
  background: #f9fafb;
  color: #6b7280;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.sources-toggle:hover {
  color: #3761ff;
  border-color: #3761ff;
  background: #f0f7ff;
}

.toggle-icon {
  transition: transform 0.2s ease;
}

.toggle-icon.rotated {
  transform: rotate(180deg);
}

.sources-list {
  list-style: none;
  margin: 6px 0 0;
  padding: 6px 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.source-item {
  display: flex;
  align-items: center;
}

.source-badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 8px;
  border-radius: 10px;
  font-size: 12px;
  background: #f0f7ff;
  color: #3761ff;
  border: 1px solid #dde7ff;
}

.sources-expand-enter-active {
  transition: all 0.2s ease;
  overflow: hidden;
}
.sources-expand-enter-from {
  opacity: 0;
  max-height: 0;
}
.sources-expand-enter-to {
  opacity: 1;
  max-height: 300px;
}
.sources-expand-leave-active {
  transition: all 0.15s ease;
  overflow: hidden;
}
.sources-expand-leave-to {
  opacity: 0;
  max-height: 0;
}

.markdown-body :deep(hr) {
  border: none;
  border-top: 1px solid;
  margin: 12px 0;
}
.bubble-user .markdown-body :deep(hr) {
  border-color: rgba(255, 255, 255, 0.2);
}
.bubble-assistant .markdown-body :deep(hr) {
  border-color: #e5e7eb;
}

.markdown-body :deep(h1),
.markdown-body :deep(h2),
.markdown-body :deep(h3),
.markdown-body :deep(h4) {
  margin: 8px 0 4px;
  font-weight: 600;
}
.bubble-user .markdown-body :deep(h1),
.bubble-user .markdown-body :deep(h2),
.bubble-user .markdown-body :deep(h3),
.bubble-user .markdown-body :deep(h4) {
  color: #ffffff;
}
.bubble-assistant .markdown-body :deep(h1),
.bubble-assistant .markdown-body :deep(h2),
.bubble-assistant .markdown-body :deep(h3),
.bubble-assistant .markdown-body :deep(h4) {
  color: #111827;
}
</style>
