import { authToken } from '../store'

const BASE_URL = '/api'

function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

function authHeaders(): Record<string, string> {
  const token = authToken.value || localStorage.getItem('auth_token')
  return token ? { mtoken: token } : {}
}

// ─── OSS Policy ──────────────────────────────────────────────────────────────

export interface OssPolicy {
  accessKeyId: string
  policy: string
  signature: string
  dir: string
  host: string
  expire: number
}

export async function getOssPolicy(): Promise<OssPolicy> {
  const response = await fetch(`${BASE_URL}/oss/policy`, {
    method: 'GET',
    headers: authHeaders(),
  })
  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }
  const result = await response.json() as OssPolicy
  if (!result.accessKeyId || !result.policy || !result.signature || !result.host) {
    throw new Error('获取上传凭证失败：响应格式异常')
  }
  return result
}

// ─── Direct OSS Upload ───────────────────────────────────────────────────────

export async function uploadFileToOss(
  file: File,
  policy: OssPolicy,
  key: string,
): Promise<string> {
  const { accessKeyId, policy: policyStr, signature, host } = policy

  const formData = new FormData()
  formData.append('key', key)
  formData.append('OSSAccessKeyId', accessKeyId)
  formData.append('policy', policyStr)
  formData.append('signature', signature)
  formData.append('file', file)

  const response = await fetch(host, {
    method: 'POST',
    body: formData,
  })

  if (!response.ok) {
    throw new Error(`OSS 上传失败: ${response.status}`)
  }

  const text = await response.text()
  if (text && text.includes('<Error>')) {
    const msgMatch = text.match(/<Message>(.*?)<\/Message>/)
    throw new Error(msgMatch ? `OSS 上传失败: ${msgMatch[1]}` : 'OSS 上传失败')
  }

  return `${host}/${key}`
}

// ─── DWG Upload ─────────────────────────────────────────────────────────────

export async function uploadDwgToOss(file: File): Promise<string> {
  const policy = await getOssPolicy()
  const ext = file.name.split('.').pop() ?? ''
  const key = `${policy.dir}${generateUUID()}${ext ? `.${ext}` : ''}`
  return uploadFileToOss(file, policy, key)
}
