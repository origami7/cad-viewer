const BASE_URL = '/api'

// ─── OSS Policy ──────────────────────────────────────────────────────────────

export interface OssPolicy {
  accessKeyId: string
  policy: string
  signature: string
  dir: string
  host: string
  expire: number
}

export interface OssPolicyResponse {
  code: number
  msg: string
  data: OssPolicy | null
}

export async function getOssPolicy(): Promise<OssPolicy> {
  const response = await fetch(`${BASE_URL}/oss/policy`, {
    method: 'GET',
  })
  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }
  const result: OssPolicyResponse = await response.json()
  if (result.code !== 200 || !result.data) {
    throw new Error(result.msg || '获取上传凭证失败')
  }
  return result.data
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

  return `${host}/${key}`
}

// ─── DWG Upload ─────────────────────────────────────────────────────────────

export async function uploadDwgToOss(file: File): Promise<string> {
  const policy = await getOssPolicy()
  const key = `${policy.dir}${Date.now()}_${file.name}`
  return uploadFileToOss(file, policy, key)
}
