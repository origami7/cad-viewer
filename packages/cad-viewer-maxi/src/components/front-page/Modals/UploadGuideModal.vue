<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div v-if="localVisible" class="modal-overlay">
        <div class="modal-content">
          <div class="modal-header">
            <h2 class="modal-title">算量参数设置</h2>
            <button class="modal-close" @click="handleCancel">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label class="form-label">项目类型</label>
              <div class="checkbox-group">
                <label v-for="type in projectTypes" :key="type.value" class="checkbox-item">
                  <input
                    v-model="localConfig.projectTypes"
                    type="checkbox"
                    :value="type.value"
                  />
                  <span class="checkbox-text">{{ type.label }}</span>
                </label>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">地区选择</label>
              <select v-model="localConfig.regionId" class="form-select" :disabled="loadingRegions">
                <option :value="0" disabled>请选择地区</option>
                <option v-for="item in regions" :key="item.id" :value="item.id">{{ item.name }}</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label">计算规则</label>
              <select v-model="localConfig.calculationRuleId" class="form-select" :disabled="!localConfig.regionId || loadingCalculationRules">
                <option :value="0" disabled>请选择计算规则</option>
                <option v-for="item in calculationRules" :key="item.id" :value="item.id">{{ item.name }}</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label">清单库</label>
              <select v-model="localConfig.listLibraryId" class="form-select" :disabled="!localConfig.regionId || loadingListLibraries">
                <option :value="0" disabled>请选择清单库</option>
                <option v-for="item in listLibraries" :key="item.id" :value="item.id">{{ item.name }}</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label">定额库</label>
              <select v-model="localConfig.quotaLibraryId" class="form-select" :disabled="!localConfig.regionId || loadingQuotaLibraries">
                <option :value="0" disabled>请选择定额库</option>
                <option v-for="item in quotaLibraries" :key="item.id" :value="item.id">{{ item.name }}</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label">算量模式</label>
              <div class="radio-group">
                <label class="radio-item">
                  <input v-model="localConfig.measurementMode" type="radio" value="简约模式：快速出量" />
                  <span class="radio-text">简约模式：快速出量</span>
                </label>
                <label class="radio-item">
                  <input v-model="localConfig.measurementMode" type="radio" value="专业模式：精准出量" />
                  <span class="radio-text">专业模式：精准出量</span>
                </label>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-secondary" @click="handleCancel">取消</button>
            <button class="btn-primary" :disabled="!isFormValid" @click="handleConfirm">确定</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { reactive, toRef, watch, ref, onMounted, computed } from 'vue'
import { getDictList } from '../../../api/dict'
import type { DictItem } from '../../../api/dict'

const projectTypes = [
  { label: '消防工程', value: '消防工程' },
  { label: '给排水工程', value: '给排水工程' },
  { label: '电气工程', value: '电气工程' },
  { label: '通风空调工程', value: '通风空调工程' },
]

const regions = ref<DictItem[]>([])
const calculationRules = ref<DictItem[]>([])
const listLibraries = ref<DictItem[]>([])
const quotaLibraries = ref<DictItem[]>([])

const loadingRegions = ref(false)
const loadingCalculationRules = ref(false)
const loadingListLibraries = ref(false)
const loadingQuotaLibraries = ref(false)

const props = defineProps<{
  visible: boolean
  modelValue: {
    projectTypes: string[]
    regionId: number
    calculationRuleId: number
    listLibraryId: number
    quotaLibraryId: number
    measurementMode: string
  }
}>()

const localVisible = toRef(props, 'visible')

const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: [config: typeof props.modelValue]
  cancel: []
}>()

const localConfig = reactive({
  projectTypes: ['消防工程'] as string[],
  regionId: 0,
  calculationRuleId: 0,
  listLibraryId: 0,
  quotaLibraryId: 0,
  measurementMode: '简约模式：快速出量',
})

const isFormValid = computed(() =>
  localConfig.projectTypes.length > 0 &&
  localConfig.regionId > 0 &&
  localConfig.calculationRuleId > 0 &&
  localConfig.listLibraryId > 0 &&
  localConfig.quotaLibraryId > 0,
)

watch(
  () => props.visible,
  (newVal) => {
    if (newVal) {
      Object.assign(localConfig, props.modelValue)
    }
  },
)

watch(
  () => localConfig.regionId,
  async (newRegionId) => {
    if (!newRegionId) {
      calculationRules.value = []
      listLibraries.value = []
      quotaLibraries.value = []
      localConfig.calculationRuleId = 0
      localConfig.listLibraryId = 0
      localConfig.quotaLibraryId = 0
      return
    }

    loadingCalculationRules.value = true
    loadingListLibraries.value = true
    loadingQuotaLibraries.value = true

    localConfig.calculationRuleId = 0
    localConfig.listLibraryId = 0
    localConfig.quotaLibraryId = 0
    calculationRules.value = []
    listLibraries.value = []
    quotaLibraries.value = []

    const fetchRules = getDictList({ type: 'calculation_rule', regionId: newRegionId })
      .then((data: DictItem[]) => { calculationRules.value = data })
      .finally(() => { loadingCalculationRules.value = false })

    const fetchListLibs = getDictList({ type: 'inventory_base', regionId: newRegionId })
      .then((data: DictItem[]) => { listLibraries.value = data })
      .finally(() => { loadingListLibraries.value = false })

    const fetchQuotaLibs = getDictList({ type: 'quota_base', regionId: newRegionId })
      .then((data: DictItem[]) => { quotaLibraries.value = data })
      .finally(() => { loadingQuotaLibraries.value = false })

    await Promise.all([fetchRules, fetchListLibs, fetchQuotaLibs])
  },
)

onMounted(async () => {
  loadingRegions.value = true
  try {
    regions.value = await getDictList({ type: 'region' })
  } finally {
    loadingRegions.value = false
  }
})

const handleConfirm = () => {
  emit('confirm', { ...localConfig })
  emit('update:visible', false)
}

const handleCancel = () => {
  emit('cancel')
  emit('update:visible', false)
}
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(15, 23, 42, 0.5);
}

.modal-content {
  position: relative;
  width: 100%;
  max-width: 32rem;
  margin: 1rem;
  border-radius: 1rem;
  background-color: #ffffff;
  box-shadow: 0 24px 80px rgba(15, 23, 42, 0.25);
  overflow: hidden;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.25rem 1.5rem;
  border-bottom: 1px solid #eef2f7;
}

.modal-title {
  font-size: 1.125rem;
  font-weight: 500;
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

.modal-close:active {
  transform: scale(0.95);
}

.modal-body {
  padding: 1.5rem;
  max-height: 60vh;
  overflow-y: auto;
}

.form-group {
  margin-bottom: 1.25rem;
}

.form-group:last-child {
  margin-bottom: 0;
}

.form-label {
  display: block;
  font-size: 0.875rem;
  font-weight: 500;
  color: #374151;
  margin-bottom: 0.5rem;
}

.form-select {
  width: 100%;
  padding: 0.75rem 1rem;
  border-radius: 0.75rem;
  font-size: 0.875rem;
  outline: none;
  transition: all 0.2s ease;
  background-color: #f8fafc;
  border: 1px solid #e2e8f0;
  color: #0f172a;
  cursor: pointer;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 1rem center;
}

.form-select:focus {
  border-color: #1a56db;
  background-color: #ffffff;
}

.form-select:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.checkbox-group {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.checkbox-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
}

.checkbox-item input[type="checkbox"] {
  appearance: none;
  -webkit-appearance: none;
  width: 18px;
  height: 18px;
  border: 2px solid #d1d5db;
  border-radius: 4px;
  background-color: #ffffff;
  cursor: pointer;
  position: relative;
  transition: all 0.2s ease;
  flex-shrink: 0;
}

.checkbox-item input[type="checkbox"]:checked {
  background-color: #1a56db;
  border-color: #1a56db;
}

.checkbox-item input[type="checkbox"]:checked::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%) rotate(45deg);
  width: 5px;
  height: 9px;
  border: solid #ffffff;
  border-width: 0 2px 2px 0;
  margin-top: -2px;
}

.checkbox-text {
  font-size: 0.875rem;
  color: #374151;
}

.radio-group {
  display: flex;
  gap: 1.5rem;
}

.radio-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
}

.radio-item input[type="radio"] {
  width: 18px;
  height: 18px;
  border: 2px solid #d1d5db;
  border-radius: 50%;
  background-color: #ffffff;
  cursor: pointer;
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  transition: all 0.2s ease;
}

.radio-item input[type="radio"]:checked {
  border-color: #1a56db;
}

.radio-item input[type="radio"]:checked::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: #1a56db;
}

.radio-text {
  font-size: 0.875rem;
  color: #374151;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1rem 1.5rem;
  border-top: 1px solid #eef2f7;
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

.btn-primary:hover {
  background-color: #1e40af;
}

.btn-primary:disabled {
  background-color: #93c5fd;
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
