<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div v-if="visible" class="modal-overlay" @click.self="handleClose">
        <div class="modal-content">
          <div class="modal-header">
            <h2 class="modal-title">上传须知</h2>
            <button class="modal-close" @click="handleClose">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>
          <div class="modal-body">
            <div class="scroll-area">
              <div class="instructions-intro">
                请仔细阅读下列文字，带<span class="required-star">*</span>标注为必须满足的要求，其他为建议要求。
              </div>
              <div class="instructions-list">
                <div class="instruction-item">
                  <div class="instruction-number">1</div>
                  <div class="instruction-content">
                    <div class="instruction-title">格式要求 <span class="required-star">*</span></div>
                    <div class="instruction-desc">目前仅支持DWG格式的图纸，使用天正等插件绘图务必转成t3格式</div>
                  </div>
                </div>
                <div class="instruction-item">
                  <div class="instruction-number">2</div>
                  <div class="instruction-content">
                    <div class="instruction-title">图纸分布要求 <span class="required-star">*</span></div>
                    <div class="instruction-desc">v2.0版本要求图例表单独存在一个图框内</div>
                    <div class="instruction-image">
                      <img src="/legend-example.png" alt="图例表示例" />
                      <div class="image-caption">图例表示意：包含序号、图例、名称、规格、单位等列的设备材料表</div>
                    </div>
                  </div>
                </div>
                <div class="instruction-item">
                  <div class="instruction-number">3</div>
                  <div class="instruction-content">
                    <div class="instruction-title">外部参照要求 <span class="required-star">*</span></div>
                    <div class="instruction-desc">保证外部参照的绑定，否则无法读取外部参照图纸的信息</div>
                  </div>
                </div>
                <div class="instruction-item">
                  <div class="instruction-number">4</div>
                  <div class="instruction-content">
                    <div class="instruction-title">图纸位置要求 <span class="required-star">*</span></div>
                    <div class="instruction-desc">保证有效图纸、图框等有效信息在模型空间，v2.0无法读取布局空间中的图纸</div>
                  </div>
                </div>
                <div class="instruction-item">
                  <div class="instruction-number">5</div>
                  <div class="instruction-content">
                    <div class="instruction-title">图纸内容要求 <span class="required-star">*</span></div>
                    <div class="instruction-desc">v2.0仅支持单独楼栋的工程量计算，上传多栋楼的图纸会导致运行缓慢、程序崩溃等问题</div>
                  </div>
                </div>
                <div class="instruction-item">
                  <div class="instruction-number">6</div>
                  <div class="instruction-content">
                    <div class="instruction-title">图纸完整性</div>
                    <div class="instruction-desc">用户上传图纸，确保包含设计说明、图例材料表、系统图、每个楼层平面图、建筑立面图等具备构件计量必要信息的图纸，否则会导致识图信息的缺失，工程量计算不准</div>
                  </div>
                </div>
                <div class="instruction-item">
                  <div class="instruction-number">7</div>
                  <div class="instruction-content">
                    <div class="instruction-title">图纸标准性</div>
                    <div class="instruction-desc">请尽量保证构件、建筑底图、注释等图层分类清晰；使用标准图块绘制构件，尽量避免多个不成块的图元</div>
                  </div>
                </div>
                <div class="instruction-item">
                  <div class="instruction-number">8</div>
                  <div class="instruction-content">
                    <div class="instruction-title">标注与说明</div>
                    <div class="instruction-desc">保留关键尺寸标注及材料说明文字，删除无关批注和修订标记，减少干扰信息</div>
                  </div>
                </div>
                <div class="instruction-item warning">
                  <div class="instruction-number warning">!</div>
                  <div class="instruction-content">
                    <div class="instruction-title warning">注意</div>
                    <div class="instruction-desc">AI计算结果仅供参考，关键数据需由专业人员结合现场实际情况进行复核确认。</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="fixed-bottom">
              <div class="upload-section">
                <input
                  ref="fileInputRef"
                  type="file"
                  accept=".dwg,.dxf,.pdf"
                  style="display: none"
                  @change="handleFileChange"
                />
                <div
                  v-if="!localSelectedFile"
                  class="upload-area"
                  @click="triggerUpload"
                >
                  <div class="upload-icon">
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke-linecap="round" stroke-linejoin="round"/>
                      <polyline points="17,8 12,3 7,8" stroke-linecap="round" stroke-linejoin="round"/>
                      <line x1="12" y1="3" x2="12" y2="15" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                  </div>
                  <div class="upload-text">点击上传图纸文件</div>
                  <div class="upload-hint">支持 .dwg、.dxf、.pdf 格式</div>
                </div>
                <div v-else class="file-selected">
                  <div class="file-info">
                    <div class="file-icon">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
                        <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
                      </svg>
                    </div>
                    <div class="file-details">
                      <div class="file-name">{{ localSelectedFile.name }}</div>
                      <div class="file-size">{{ formatFileSize(localSelectedFile.size) }}</div>
                    </div>
                  </div>
                  <button class="remove-btn" @click="handleRemoveFile">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-secondary" @click="handleClose">取消</button>
            <button
              class="btn-primary"
              :disabled="!localSelectedFile || uploading"
              @click="handleConfirm"
            >
              <span v-if="uploading">上传中...</span>
              <span v-else>上传</span>
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  visible: boolean
  uploading?: boolean
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  'file-selected': [file: File | null]
  confirm: [file: File | null]
  cancel: []
}>()

const fileInputRef = ref<HTMLInputElement | null>(null)
const localSelectedFile = ref<File | null>(null)

// Sync visibility: always reset file when modal closes from any trigger
watch(() => props.visible, (newVal) => {
  if (!newVal) {
    resetFileSelection()
  }
})

function resetFileSelection() {
  localSelectedFile.value = null
  if (fileInputRef.value) {
    fileInputRef.value.value = ''
  }
}

const triggerUpload = () => {
  fileInputRef.value?.click()
}

const handleFileChange = (event: Event) => {
  const target = event.target as HTMLInputElement
  if (target.files && target.files.length > 0) {
    localSelectedFile.value = target.files[0]
    emit('file-selected', target.files[0])
  }
}

const handleRemoveFile = () => {
  localSelectedFile.value = null
  emit('file-selected', null)
  if (fileInputRef.value) {
    fileInputRef.value.value = ''
  }
}

const handleClose = () => {
  emit('cancel')
  emit('update:visible', false)
}

const handleConfirm = () => {
  emit('confirm', localSelectedFile.value)
}

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(15, 23, 42, 0.5);
}

.modal-content {
  position: relative;
  width: 100%;
  max-width: 36rem;
  max-height: 90vh;
  margin: 1rem;
  border-radius: 1rem;
  background-color: #ffffff;
  box-shadow: 0 24px 80px rgba(15, 23, 42, 0.25);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid #eef2f7;
  flex-shrink: 0;
}

.modal-title {
  font-size: 1.125rem;
  font-weight: 600;
  color: #0f172a;
  margin: 0;
}

.modal-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 0.625rem;
  color: #94a3b8;
  background-color: transparent;
  border: none;
  transition: all 0.2s ease;
  cursor: pointer;
}

.modal-close:hover {
  color: #0f172a;
  background-color: #f1f5f9;
}

.modal-body {
  padding: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.scroll-area {
  flex: 1;
  overflow-y: auto;
  padding: 1rem 1.5rem;
}

.scroll-area::-webkit-scrollbar {
  width: 4px;
}
.scroll-area::-webkit-scrollbar-track {
  background: transparent;
}
.scroll-area::-webkit-scrollbar-thumb {
  background: #d9d9d9;
  border-radius: 4px;
}

.fixed-bottom {
  flex-shrink: 0;
  padding: 0.75rem 1.5rem 1rem;
  border-top: 1px solid #eef2f7;
  background-color: #ffffff;
}

.instructions-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.instructions-intro {
  font-size: 0.8125rem;
  color: #374151;
  line-height: 1.6;
  margin-bottom: 0.75rem;
  padding: 0.625rem 0.75rem;
  background-color: #f0f9ff;
  border-radius: 0.5rem;
  border-left: 3px solid #1a56db;
}

.instruction-item {
  display: flex;
  gap: 0.5rem;
  padding: 0.625rem 0.75rem;
  background-color: #f8fafc;
  border-radius: 0.5rem;
}

.instruction-item.warning {
  background-color: #fffbeb;
  border: 1px solid #fcd34d;
}

.instruction-number {
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 50%;
  background-color: #1a56db;
  color: #ffffff;
  font-size: 0.75rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.instruction-number.warning {
  background-color: #f59e0b;
}

.instruction-content {
  flex: 1;
  min-width: 0;
}

.instruction-title {
  font-size: 0.8125rem;
  font-weight: 600;
  color: #0f172a;
  margin-bottom: 0.125rem;
}

.required-star {
  color: #ef4444;
  font-weight: 700;
}

.instruction-title.warning {
  color: #b45309;
}

.instruction-desc {
  font-size: 0.75rem;
  color: #64748b;
  line-height: 1.5;
}

.instruction-image {
  margin-top: 0.5rem;
  border-radius: 0.5rem;
  overflow: hidden;
  border: 1px solid #e2e8f0;
}

.instruction-image img {
  width: 100%;
  height: auto;
  display: block;
}

.image-caption {
  padding: 0.375rem 0.5rem;
  font-size: 0.6875rem;
  color: #64748b;
  background-color: #f8fafc;
  border-top: 1px solid #e2e8f0;
}

.upload-area {
  border: 2px dashed #e2e8f0;
  border-radius: 0.5rem;
  padding: 1.25rem;
  text-align: center;
  cursor: pointer;
  transition: all 0.2s ease;
}

.upload-area:hover {
  border-color: #1a56db;
  background-color: #f0f7ff;
}

.upload-icon {
  color: #94a3b8;
  margin-bottom: 0.5rem;
}

.upload-icon svg {
  width: 32px;
  height: 32px;
}

.upload-text {
  font-size: 0.875rem;
  font-weight: 500;
  color: #0f172a;
  margin-bottom: 0.125rem;
}

.upload-hint {
  font-size: 0.75rem;
  color: #94a3b8;
}

.file-selected {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1rem;
  background-color: #f0f7ff;
  border: 1px solid #1a56db;
  border-radius: 0.75rem;
}

.file-info {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
  min-width: 0;
}

.file-icon {
  color: #1a56db;
  flex-shrink: 0;
}

.file-details {
  min-width: 0;
  flex: 1;
}

.file-name {
  font-size: 0.875rem;
  font-weight: 500;
  color: #0f172a;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-size {
  font-size: 0.75rem;
  color: #64748b;
  margin-top: 0.125rem;
}

.remove-btn {
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 50%;
  background-color: transparent;
  border: none;
  color: #94a3b8;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
  flex-shrink: 0;
}

.remove-btn:hover {
  background-color: #fee2e2;
  color: #ef4444;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 0.75rem 1.5rem;
  border-top: 1px solid #eef2f7;
  flex-shrink: 0;
  background-color: #ffffff;
}

.btn-primary,
.btn-secondary {
  padding: 0.625rem 1.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  transition: all 0.3s ease;
  border: none;
  cursor: pointer;
  border-radius: 0.75rem;
}

.btn-primary {
  background-color: #1a56db;
  color: #ffffff;
}

.btn-primary:hover:not(:disabled) {
  background-color: #1e40af;
}

.btn-primary:disabled {
  background-color: #94a3b8;
  cursor: not-allowed;
}

.btn-secondary {
  background-color: #ffffff;
  color: #666;
  border: 1px solid #d9d9d9;
}

.btn-secondary:hover {
  color: #1a56db;
  border-color: #1a56db;
}

.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: all 0.3s ease;
}

.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}

.modal-fade-enter-from .modal-content,
.modal-fade-leave-to .modal-content {
  transform: scale(0.95);
}
</style>
