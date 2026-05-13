const BASE_URL = '/oss'

export interface Dwg2dxfResponse {
  code: number
  msg: string
  data: {
    url: string
    filename: string
    fileType: string
  } | null
}

export interface Dwg2dxfResult {
  url: string
  filename: string
  fileType: string
}

export async function dwg2dxf(file: File, token: string): Promise<Dwg2dxfResult> {
  const formData = new FormData()
  formData.append('file', file)

  const response = await fetch(`${BASE_URL}/project/dwg2dxf`, {
    method: 'POST',
    headers: { mtoken: token },
    body: formData,
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const result: Dwg2dxfResponse = await response.json()

  if (result.code !== 200) {
    throw new Error(result.msg || '文件转换失败')
  }

  if (!result.data) {
    throw new Error('转换结果为空')
  }

  return result.data
}
