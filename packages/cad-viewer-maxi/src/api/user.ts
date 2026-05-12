const BASE_URL = '/api'

export interface SendCodeRequest {
  email: string
}

export interface SendCodeResponse {
  code: number
  msg: string
  data: boolean
}

export interface LoginRequest {
  email: string
  code: string
}

export interface LoginResponse {
  code: number
  msg: string
  data: {
    userId: number
    userName: string
    token: string
  } | null
}

export interface UserInfoResponse {
  code: number
  msg: string
  data: {
    id: number
    userName: string
    phone: string
    email: string
    channelId: number
    status: number
    createTime: string
  } | null
}

export async function sendCode(email: string): Promise<SendCodeResponse> {
  const response = await fetch(`${BASE_URL}/user/send-code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email } satisfies SendCodeRequest),
  })
  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }
  return response.json()
}

export async function login(data: LoginRequest): Promise<LoginResponse> {
  const response = await fetch(`${BASE_URL}/user/login-by-code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }
  return response.json()
}

export async function getUserInfo(token: string): Promise<UserInfoResponse> {
  const response = await fetch(`${BASE_URL}/user/me`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      mtoken: token,
    },
  })
  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }
  return response.json()
}
