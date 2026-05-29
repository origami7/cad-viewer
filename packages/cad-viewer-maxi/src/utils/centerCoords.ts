/**
 * CAD 坐标字符串解析工具
 *
 * 将后端返回的坐标字符串解析为可用的数值类型：
 * - parseSingleCenter：解析 "(x, y)" 或 "x,y" → [x, y]
 * - parseDualCenter：  解析 "(x1, y1), (x2, y2)" → [{ x: x1, y: y1 }, { x: x2, y: y2 }]
 */

/** 解析单个坐标点 "(x, y)" 或 "x,y" */
export function parseSingleCenter(center: string): [number, number] | null {
  const trimmed = center.trim()
  const match = trimmed.match(/^[\(\s]*(-?[\d.]+)[\s,]+(-?[\d.]+)[\)\s]*$/)
  if (!match) return null
  const x = parseFloat(match[1])
  const y = parseFloat(match[2])
  if (isNaN(x) || isNaN(y)) return null
  return [x, y]
}

/** 解析两个坐标点 "(x1, y1), (x2, y2)" */
export function parseDualCenter(
  center: string,
): [{ x: number; y: number }, { x: number; y: number }] | null {
  const trimmed = center.trim()
  const match = trimmed.match(
    /^[\(\s]*(-?[\d.]+)[\s,]+(-?[\d.]+)[\)\s]*[\s,]+[\(\s]*(-?[\d.]+)[\s,]+(-?[\d.]+)[\)\s]*$/,
  )
  if (!match) return null
  const x1 = parseFloat(match[1])
  const y1 = parseFloat(match[2])
  const x2 = parseFloat(match[3])
  const y2 = parseFloat(match[4])
  if (isNaN(x1) || isNaN(y1) || isNaN(x2) || isNaN(y2)) return null
  return [{ x: x1, y: y1 }, { x: x2, y: y2 }]
}
