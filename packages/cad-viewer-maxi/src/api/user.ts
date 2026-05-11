const BASE_URL = '/api'

export interface LoginRequest {
  emailPhone: string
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

export async function login(data: LoginRequest): Promise<LoginResponse> {
  const response = await fetch(`${BASE_URL}/user/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })
  return response.json()
}
