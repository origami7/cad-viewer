import { computed, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { getDictList } from '@/api/dict'
import type { DictItem } from '@/api/dict'

export interface ProjectConfig {
  projectTypes: string[]
  regionId: number
  calculationRuleId: number
  listLibraryId: number
  quotaLibraryId: number
  measurementMode: string
}

// ─── Project type options ──────────────────────────────────────────────────────
export const PROJECT_TYPES = [
  { label: '消防工程', value: '消防工程' },
  { label: '给排水工程', value: '给排水工程' },
  { label: '电气工程', value: '电气工程' },
  { label: '通风空调工程', value: '通风空调工程' },
]

export function useUploadFlow() {
  const guideDialogVisible = ref(false)
  const instructionsDialogVisible = ref(false)

  const projectConfig = reactive<ProjectConfig>({
    projectTypes: ['消防工程'],
    regionId: 0,
    calculationRuleId: 0,
    listLibraryId: 0,
    quotaLibraryId: 0,
    measurementMode: '简约模式：快速出量',
  })

  const displayProjectTypes = computed(() => {
    if (projectConfig.projectTypes.length > 0) {
      return projectConfig.projectTypes.join('、') + '专业'
    }
    return ''
  })

  // ─── Dictionary data ────────────────────────────────────────────────────────
  const regions = ref<DictItem[]>([])
  const calculationRules = ref<DictItem[]>([])
  const listLibraries = ref<DictItem[]>([])
  const quotaLibraries = ref<DictItem[]>([])

  const loadingRegions = ref(false)
  const loadingCalculationRules = ref(false)
  const loadingListLibraries = ref(false)
  const loadingQuotaLibraries = ref(false)

  // ─── Dictionary loaders ────────────────────────────────────────────────────
  async function loadRegions() {
    loadingRegions.value = true
    try {
      regions.value = await getDictList({ type: 'region' })
    }
    catch (err) {
      ElMessage.error(err instanceof Error ? err.message : '加载地区列表失败')
      regions.value = []
    }
    finally {
      loadingRegions.value = false
    }
  }

  async function loadDependentDicts(regionId: number) {
    loadingCalculationRules.value = true
    loadingListLibraries.value = true
    loadingQuotaLibraries.value = true

    // Reset dependent selections immediately for responsiveness
    calculationRules.value = []
    listLibraries.value = []
    quotaLibraries.value = []
    projectConfig.calculationRuleId = 0
    projectConfig.listLibraryId = 0
    projectConfig.quotaLibraryId = 0

    if (!regionId) return

    const fetchRules = getDictList({ type: 'calculation_rule', regionId })
      .then((data) => { calculationRules.value = data })
      .catch((err) => {
        ElMessage.error(err instanceof Error ? err.message : '加载计算规则失败')
        calculationRules.value = []
      })
      .finally(() => { loadingCalculationRules.value = false })

    const fetchListLibs = getDictList({ type: 'inventory_base', regionId })
      .then((data) => { listLibraries.value = data })
      .catch((err) => {
        ElMessage.error(err instanceof Error ? err.message : '加载清单库失败')
        listLibraries.value = []
      })
      .finally(() => { loadingListLibraries.value = false })

    const fetchQuotaLibs = getDictList({ type: 'quota_base', regionId })
      .then((data) => { quotaLibraries.value = data })
      .catch((err) => {
        ElMessage.error(err instanceof Error ? err.message : '加载定额库失败')
        quotaLibraries.value = []
      })
      .finally(() => { loadingQuotaLibraries.value = false })

    await Promise.all([fetchRules, fetchListLibs, fetchQuotaLibs])
  }

  // ─── Dialog controls ───────────────────────────────────────────────────────
  function openGuideDialog() {
    guideDialogVisible.value = true
  }

  function handleGuideDialogConfirm(config: ProjectConfig) {
    Object.assign(projectConfig, config)
    guideDialogVisible.value = false
    instructionsDialogVisible.value = true
  }

  function handleGuideDialogCancel() {
    guideDialogVisible.value = false
  }

  function handleInstructionsDialogCancel() {
    instructionsDialogVisible.value = false
  }

  return {
    // Dialog visibility
    guideDialogVisible,
    instructionsDialogVisible,
    // Project config
    projectConfig,
    displayProjectTypes,
    // Dictionary data
    regions,
    calculationRules,
    listLibraries,
    quotaLibraries,
    loadingRegions,
    loadingCalculationRules,
    loadingListLibraries,
    loadingQuotaLibraries,
    // Dictionary actions
    loadRegions,
    loadDependentDicts,
    // Dialog actions
    openGuideDialog,
    handleGuideDialogConfirm,
    handleGuideDialogCancel,
    handleInstructionsDialogCancel,
  }
}
