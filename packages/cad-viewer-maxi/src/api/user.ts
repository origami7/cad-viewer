const BASE_URL = '/api'

export interface SendCodeRequest {
  email: string
}

export interface SendCodeResponse {
  code: number
  msg: string
}

export interface LoginRequest {
  email: string
  passCode: string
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
    userId: number
    userName: string
    email: string
    avatar?: string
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
  const response = await fetch(`${BASE_URL}/user/login`, {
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
  const response = await fetch(`${BASE_URL}/user/info`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }
  return response.json()
}
