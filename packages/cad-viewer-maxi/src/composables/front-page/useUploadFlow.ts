import { computed, reactive, ref } from 'vue'

export interface ProjectConfig {
  projectTypes: string[]
  region: string
  calculationRules: string
  listLibrary: string
  quotaLibrary: string
  measurementMode: string
}

export function useUploadFlow() {
  const guideDialogVisible = ref(false)
  const instructionsDialogVisible = ref(false)

  const projectConfig = reactive<ProjectConfig>({
    projectTypes: ['消防工程'],
    region: '江苏省',
    calculationRules: '2024建设工程工程量计算规则',
    listLibrary: '江苏2013安装清单库',
    quotaLibrary: '江苏省安装工程计价表（2014）',
    measurementMode: '简约模式：快速出量'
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
