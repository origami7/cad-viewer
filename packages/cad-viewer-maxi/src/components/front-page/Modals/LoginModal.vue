<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div v-if="visible" class="modal-overlay" @click.self="handleClose">
        <div class="modal-content">
          <!-- Logo Area -->
          <div class="modal-logo">
            <img src="/logo.png" class="logo-icon" alt="logo" />
            <button class="modal-close" @click="handleClose">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>

          <!-- Main Split Layout -->
          <div class="modal-body">
            <!-- Left: WeChat QR Code -->
            <div class="split-left">
              <h3 class="section-title">微信扫码登录</h3>
              <div class="qrcode-wrapper">
                <div class="qrcode-placeholder">
                  <svg class="qr-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="3" width="7" height="7"/>
                    <rect x="14" y="3" width="7" height="7"/>
                    <rect x="14" y="14" width="7" height="7"/>
                    <rect x="3" y="14" width="7" height="7"/>
                  </svg>
                </div>
                <div class="qrcode-hint">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#666" stroke-width="2">
                    <path d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/>
                  </svg>
                  <span>打开微信扫一扫</span>
                </div>
              </div>
            </div>

            <!-- Divider -->
            <div class="split-divider"></div>

            <!-- Right: Email Login -->
            <div class="split-right">
              <h3 class="section-title">邮箱验证码登录</h3>

              <!-- Email Input -->
              <div class="input-group">
                <el-input
                  v-model="email"
                  placeholder="请输入邮箱地址"
                  class="custom-input"
                />
              </div>

              <!-- Verification Code Input -->
              <div class="input-group">
                <el-input
                  v-model="verifyCode"
                  placeholder="请输入验证码"
                  maxlength="6"
                  class="custom-input"
                >
                  <template #suffix>
                    <button
                      class="send-code-btn"
                      :disabled="countdown > 0 || sendLoading"
                      @click="handleSendCode"
                    >
                      {{ sendLoading ? '发送中...' : countdown > 0 ? `${countdown}s` : '发送验证码' }}
                    </button>
                  </template>
                </el-input>
              </div>

              <!-- Login Button -->
              <el-button
                type="primary"
                class="login-btn"
                :loading="loginLoading"
                @click="handleLogin"
              >
                <template v-if="!loginLoading">
                  <el-icon style="margin-right: 6px"><Lightning /></el-icon>
                  登录
                </template>
                <template v-else>登录中...</template>
              </el-button>

              <!-- Agreement Checkbox -->
              <div class="agreement-row">
                <div
                  :class="['checkbox-wrapper', { checked: isAgreed }]"
                  @click="isAgreed = !isAgreed"
                >
                  <svg v-if="isAgreed" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                    <polyline points="20,6 9,17 4,12" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </div>
                <span class="agreement-text">
                  已阅读同意
                  <a href="#" class="agreement-link" @click.prevent>《模型服务协议》</a>
                  和
                  <a href="#" class="agreement-link" @click.prevent>《用户隐私协议》</a>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>

    <!-- Agreement Confirmation Dialog -->
    <Transition name="dialog-fade">
      <div v-if="showAgreementDialog" class="agreement-dialog-overlay">
        <div class="agreement-dialog-content">
          <div class="agreement-dialog-body">
            <svg class="warning-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            <p class="agreement-dialog-text">
              登录即代表你已阅读并同意<br/>
              《用户协议》和《隐私协议》
            </p>
          </div>
          <div class="agreement-dialog-footer">
            <button class="btn-cancel" @click="handleAgreementCancel">取消</button>
            <button class="btn-confirm" @click="handleAgreementConfirm">
              <el-icon style="margin-right: 4px"><Lightning /></el-icon>
              确认
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { Lightning } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { nextTick, ref } from 'vue'

import { login as apiLogin, sendCode } from '@/api/user'
import { login as storeLogin } from '@/store'

defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  success: []
}>()

const email = ref('')
const verifyCode = ref('')
const isAgreed = ref(false)
const showAgreementDialog = ref(false)
const countdown = ref(0)
const sendLoading = ref(false)
const loginLoading = ref(false)
let countdownTimer: ReturnType<typeof setInterval> | null = null

const handleClose = () => {
  emit('update:visible', false)
}

const handleSendCode = async () => {
  if (!email.value || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) {
    ElMessage.warning('请输入正确的邮箱地址')
    return
  }
  sendLoading.value = true
  try {
    const res = await sendCode(email.value)
    if (res.code === 200 && res.data === true) {
      ElMessage.success('验证码已发送')
      startCountdown()
    } else {
      ElMessage.error(res.msg || '发送失败，请稍后重试')
    }
  } catch {
    ElMessage.error('网络异常，请检查网络连接')
  } finally {
    sendLoading.value = false
  }
}

const startCountdown = () => {
  countdown.value = 60
  countdownTimer = setInterval(() => {
    countdown.value--
    if (countdown.value <= 0) {
      if (countdownTimer) clearInterval(countdownTimer)
    }
  }, 1000)
}

const handleLogin = () => {
  if (!isAgreed.value) {
    showAgreementDialog.value = true
    return
  }
  performLogin()
}

const handleAgreementCancel = () => {
  showAgreementDialog.value = false
}

const handleAgreementConfirm = () => {
  isAgreed.value = true
  showAgreementDialog.value = false
  performLogin()
}

const performLogin = async () => {
  if (!email.value || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) {
    ElMessage.warning('请输入正确的邮箱地址')
    return
  }
  if (!verifyCode.value || verifyCode.value.length < 4) {
    ElMessage.warning('请输入验证码')
    return
  }
  loginLoading.value = true
  try {
    const res = await apiLogin({ email: email.value, code: verifyCode.value })
    if (res.code === 200 && res.data) {
      storeLogin(email.value, res.data.userName, res.data.token)
      ElMessage.success('登录成功')
      emit('update:visible', false)
      emit('success')
    } else {
      ElMessage.error(res.msg || '登录失败，请检查验证码')
      verifyCode.value = ''
      await nextTick()
      focusVerifyCodeInput()
    }
  } catch {
    ElMessage.error('网络异常，请检查网络连接')
    verifyCode.value = ''
    await nextTick()
    focusVerifyCodeInput()
  } finally {
    loginLoading.value = false
  }
}

const focusVerifyCodeInput = () => {
  const input = document.querySelector<HTMLInputElement>('.verify-code-input .el-input__inner')
  input?.focus()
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
  background-color: rgba(15, 23, 42, 0.6);
}

.modal-content {
  width: 640px;
  border-radius: 16px;
  background-color: #ffffff;
  box-shadow: 0 24px 80px rgba(15, 23, 42, 0.3);
  overflow: hidden;
}

.modal-logo {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 24px;
  border-bottom: 1px solid #f0f0f0;
}

.logo-icon {
  width: 96px;
  height: 32px;
  object-fit: contain;
}

.logo-text {
  font-size: 18px;
  font-weight: 600;
  color: #1a1a1a;
}

.modal-close {
  margin-left: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  color: #94a3b8;
  background-color: transparent;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
}

.modal-close:hover {
  color: #0f172a;
  background-color: #f1f5f9;
}

.modal-body {
  display: flex;
  padding: 32px;
}

.split-left,
.split-right {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.split-divider {
  width: 1px;
  background-color: #E2E8F0;
  margin: 0 32px;
  flex-shrink: 0;
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  color: #1a1a1a;
  margin: 0 0 24px 0;
  text-align: center;
}

.qrcode-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.qrcode-placeholder {
  width: 180px;
  height: 180px;
  background-color: #f8fafc;
  border: 1px dashed #e2e8f0;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.qr-icon {
  width: 64px;
  height: 64px;
  color: #ccc;
}

.qrcode-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  color: #666;
}

.input-group {
  width: 100%;
  margin-bottom: 16px;
}

.custom-input {
  width: 100%;
}

.custom-input :deep(.el-input__wrapper) {
  padding: 12px 16px;
  border-radius: 10px;
  box-shadow: none;
  border: 1px solid #e2e8f0;
  background-color: #f8fafc;
}

.custom-input :deep(.el-input__inner) {
  color: #1f2937;
}

.custom-input :deep(.el-input__wrapper:hover) {
  border-color: #3761ff;
}

.custom-input :deep(.el-input__wrapper.is-focus) {
  border-color: #3761ff;
  box-shadow: 0 0 0 2px rgba(55, 97, 255, 0.1);
  background-color: #ffffff;
}

.send-code-btn {
  font-size: 13px;
  color: #3761ff;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0 8px;
  transition: color 0.2s;
}

.send-code-btn:hover:not(:disabled) {
  color: #2b4dff;
}

.send-code-btn:disabled {
  color: #ccc;
  cursor: not-allowed;
}

.send-code-btn:disabled:hover {
  color: #ccc;
}

.login-btn {
  width: 100%;
  height: 48px;
  font-size: 16px;
  font-weight: 500;
  border-radius: 10px;
  background-color: #3761ff;
  border: none;
  margin-top: 8px;
  transition: all 0.2s ease;
}

.login-btn:hover {
  background-color: #2b4dff;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(55, 97, 255, 0.3);
}

.agreement-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 16px;
  width: 100%;
}

.checkbox-wrapper {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid #d1d5db;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s ease;
  flex-shrink: 0;
  color: white;
}

.checkbox-wrapper.checked {
  background-color: #3761ff;
  border-color: #3761ff;
}

.agreement-text {
  font-size: 12px;
  color: #666;
  line-height: 1.4;
}

.agreement-link {
  color: #3761ff;
  text-decoration: none;
  cursor: pointer;
}

.agreement-link:hover {
  text-decoration: underline;
}

/* Agreement Dialog */
.agreement-dialog-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(15, 23, 42, 0.5);
}

.agreement-dialog-content {
  width: 340px;
  background-color: #ffffff;
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 20px 60px rgba(15, 23, 42, 0.25);
}

.agreement-dialog-body {
  padding: 32px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  text-align: center;
}

.warning-icon {
  color: #ff9500;
}

.agreement-dialog-text {
  font-size: 15px;
  color: #333;
  line-height: 1.6;
  margin: 0;
}

.agreement-dialog-footer {
  display: flex;
  border-top: 1px solid #f0f0f0;
}

.btn-cancel,
.btn-confirm {
  flex: 1;
  padding: 16px;
  font-size: 15px;
  font-weight: 500;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-cancel {
  background-color: #f0f7ff;
  color: #3761ff;
}

.btn-cancel:hover {
  background-color: #e6f0ff;
}

.btn-confirm {
  background-color: #3761ff;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-confirm:hover {
  background-color: #2b4dff;
}

/* Transitions */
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

.dialog-fade-enter-active,
.dialog-fade-leave-active {
  transition: all 0.2s ease;
}

.dialog-fade-enter-from,
.dialog-fade-leave-to {
  opacity: 0;
}

.dialog-fade-enter-from .agreement-dialog-content,
.dialog-fade-leave-to .agreement-dialog-content {
  transform: scale(0.9);
}
</style>
