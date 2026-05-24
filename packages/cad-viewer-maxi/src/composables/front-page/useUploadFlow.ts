import { computed, reactive, ref } from 'vue'

export interface ProjectConfig {
  projectTypes: string[]
  regionId: number
  calculationRuleId: number
  listLibraryId: number
  quotaLibraryId: number
  measurementMode: string
}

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

  function handleInstructionsDialogConfirm() {
    instructionsDialogVisible.value = false
  }

  return {
    guideDialogVisible,
    instructionsDialogVisible,
    projectConfig,
    displayProjectTypes,
    openGuideDialog,
    handleGuideDialogConfirm,
    handleGuideDialogCancel,
    handleInstructionsDialogConfirm
  }
}
