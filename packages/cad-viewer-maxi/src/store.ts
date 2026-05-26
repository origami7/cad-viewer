import { reactive, ref } from 'vue'
import { getUserInfo } from './api/user'

export const store = reactive<{
  selectedFile: File | null
  inputText: string
  uploadingOss: boolean
  uploadError: string | null
  projectId: number | null
  projectName: string
  ifcUrl: string | null
  /** 历史记录跳转模式：跳过新建流程，直接加载已有数据 */
  historyMode: boolean
  /** 历史项目的 CAD 文件 URL（DXF/DWG） */
  dwg2dxfUrl: string
}>({
  selectedFile: null,
  inputText: '',
  uploadingOss: false,
  uploadError: null,
  projectId: null,
  projectName: '',
  ifcUrl: null,
  historyMode: false,
  dwg2dxfUrl: '',
})

export const isLoggedIn = ref(false)
export const authToken = ref('')
export const user = reactive({
  id: 0,
  nickname: 'MOMO',
  email: '',
  avatar: 'https://cube.elemecdn.com/0/88/03b0d39583f48206768a7534e55bcpng.png'
})

function persistToken(token: string) {
  if (token) {
    localStorage.setItem('auth_token', token)
  } else {
    localStorage.removeItem('auth_token')
  }
}

export function login(emailAddr: string, nickname = 'MOMO', token = '') {
  isLoggedIn.value = true
  user.email = emailAddr
  user.nickname = nickname
  authToken.value = token
  persistToken(token)
}

export function logout() {
  isLoggedIn.value = false
  authToken.value = ''
  user.id = 0
  user.nickname = 'MOMO'
  user.email = ''
  store.selectedFile = null
  store.inputText = ''
  store.uploadingOss = false
  store.uploadError = null
  store.projectId = null
  store.projectName = ''
  store.ifcUrl = null
  store.historyMode = false
  store.dwg2dxfUrl = ''
  persistToken('')
}

// Initialize token from localStorage on module load
const savedToken = localStorage.getItem('auth_token')
if (savedToken) {
  authToken.value = savedToken
  isLoggedIn.value = true
  // Fetch user info if token exists
  fetchCurrentUser()
}

export async function fetchCurrentUser() {
  const token = authToken.value || localStorage.getItem('auth_token')
  if (!token) {
    return
  }
  try {
    const res = await getUserInfo(token)
    if (res.code === 200 && res.data) {
      user.id = res.data.id
      user.nickname = res.data.userName
      user.email = res.data.email
    } else {
      logout()
    }
  } catch {
    console.warn('Failed to fetch user info, will retry on next page load')
  }
}
