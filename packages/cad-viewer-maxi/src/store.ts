import { reactive, ref } from 'vue'

export const store = reactive<{
  selectedFile: File | null
  inputText: string
}>({
  selectedFile: null,
  inputText: ''
})

export const isLoggedIn = ref(false)
export const user = reactive({
  nickname: 'MOMO',
  phone: '153****8899',
  avatar: 'https://cube.elemecdn.com/0/88/03b0d39583f48206768a7534e55bcpng.png'
})

export function login(phone: string, nickname = 'MOMO') {
  isLoggedIn.value = true
  user.phone = phone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2')
  user.nickname = nickname
}

export function logout() {
  isLoggedIn.value = false
  user.nickname = 'MOMO'
  user.phone = '153****8899'
  store.selectedFile = null
  store.inputText = ''
}
