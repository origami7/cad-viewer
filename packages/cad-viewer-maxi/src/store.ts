import { reactive, ref } from 'vue'
import { getUserInfo } from './api/user'

export const store = reactive<{
  selectedFile: File | null
  inputText: string
}>({
  selectedFile: null,
  inputText: ''
})

export const isLoggedIn = ref(false)
export const authToken = ref('')
export const user = reactive({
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
  user.nickname = 'MOMO'
  user.email = ''
  store.selectedFile = null
  store.inputText = ''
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
      user.nickname = res.data.userName
      user.email = res.data.email
      if (res.data.avatar) {
        user.avatar = res.data.avatar
      }
    } else {
      // Token invalid or expired, clear login state
      logout()
    }
  } catch {
    // Network error, keep token but don't update user info
    console.warn('Failed to fetch user info, will retry on next page load')
  }
}
