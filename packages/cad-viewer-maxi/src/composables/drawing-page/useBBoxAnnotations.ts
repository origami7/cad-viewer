/**
 * BBox 边界框标注管理 Composable
 *
 * 功能：在 CAD 画布上可视化边界框，绘制矩形框和填充矩形
 * 策略：支持自定义图层名和颜色，每个 BBox 独立图层
 *
 * @example
 * ```typescript
 * const { addBBox, clearAllBBoxes, setBBoxVisible } = useBBoxAnnotations()
 *
 * // 添加单个 BBox
 * addBBox({
 *   points: [
 *     { x: 0, y: 0 },
 *     { x: 100, y: 0 },
 *     { x: 100, y: 50 },
 *     { x: 0, y: 50 }
 *   ],
 *   color: '#FF0000',
 *   layerName: 'MY_BBOX'
 * })
 *
 * // 批量添加
 * addBBoxes([
 *   { points: [...], color: '#00FF00', layerName: 'BBOX_1' },
 *   { points: [...], color: '#0000FF', layerName: 'BBOX_2' }
 * ])
 *
 * // 隐藏指定图层
 * setBBoxVisible('MY_BBOX', false)
 *
 * // 清除所有
 * clearAllBBoxes()
 * ```
 */
import { AcApDocManager } from '@mlightcad/cad-simple-viewer'
import {
  AcCmColor,
  AcDbDatabase,
  AcDbLayerTableRecord,
  AcDbLine,
  AcDbObjectId,
  AcDbPolyline,
  AcGePoint2d,
  AcGePoint3d
} from '@mlightcad/data-model'
import { onScopeDispose } from 'vue'

/** BBox 边界框数据接口 */
export interface BBoxPoint {
  x: number
  y: number
}

export interface BBoxAnnotation {
  /** 四个角点坐标（顺时针或逆时针） */
  points: BBoxPoint[]
  /** 边框和填充颜色，支持 CSS 颜色字符串或 RGB 值 */
  color: string
  /** 自定义图层名称 */
  layerName: string
  /** 可选：填充透明度 (0-100)，默认 70 */
  transparency?: number
}

/** BBox 标注数据 */
interface BBoxData {
  /** 边框线实体 ID */
  lineIds: AcDbObjectId[]
  /** 填充实体 ID */
  fillId: AcDbObjectId | null
}

/** BBox 标注管理器类 */
class BBoxAnnotationManager {
  private static instance: BBoxAnnotationManager | null = null

  /** 所有 BBox 标注数据 */
  private bboxMap: Map<string, BBoxData> = new Map()

  private constructor() {}

  /** 获取单例实例 */
  static getInstance(): BBoxAnnotationManager {
    if (!BBoxAnnotationManager.instance) {
      BBoxAnnotationManager.instance = new BBoxAnnotationManager()
    }
    return BBoxAnnotationManager.instance
  }

  /**
   * 获取当前数据库
   */
  private getDatabase(): AcDbDatabase | null {
    return AcApDocManager.instance?.curDocument?.database ?? null
  }

  /**
   * 获取或创建指定名称的图层
   */
  private getOrCreateLayer(db: AcDbDatabase, layerName: string): string {
    if (db.tables.layerTable.has(layerName)) {
      return layerName
    }

    const record = new AcDbLayerTableRecord({
      name: layerName,
      isOff: false,
      isPlottable: true
    })

    db.tables.layerTable.add(record)
    return layerName
  }

  /**
   * 解析颜色字符串为 AcCmColor
   */
  private parseColor(colorStr: string): AcCmColor {
    const color = new AcCmColor()

    // 检查是否是十六进制颜色
    if (colorStr.startsWith('#')) {
      color.setRGBFromCss(colorStr)
    } else if (colorStr.includes(',')) {
      // RGB 格式 "r,g,b"
      const [r, g, b] = colorStr.split(',').map(v => parseInt(v.trim()))
      color.setRGB(r, g, b)
    } else {
      // 尝试作为颜色名称解析
      const parsed = AcCmColor.fromString(colorStr)
      if (parsed) {
        return parsed
      }
      // 默认红色
      color.setRGB(255, 0, 0)
    }

    return color
  }

  /**
   * 绘制 BBox 边框线
   */
  private drawBorderLines(
    db: AcDbDatabase,
    points: BBoxPoint[],
    acColor: AcCmColor,
    layerName: string
  ): AcDbObjectId[] {
    const lineIds: AcDbObjectId[] = []

    if (points.length < 4) {
      console.warn('[BBoxAnnotationManager] BBox needs at least 4 points')
      return lineIds
    }

    // 绘制 4 条边框线
    for (let i = 0; i < 4; i++) {
      const start = points[i]
      const end = points[(i + 1) % 4]

      const line = new AcDbLine(
        new AcGePoint3d(start.x, start.y, 0),
        new AcGePoint3d(end.x, end.y, 0)
      )

      line.color = acColor
      line.layer = layerName

      db.tables.blockTable.modelSpace.appendEntity(line)
      lineIds.push(line.objectId)
    }

    return lineIds
  }

  /**
   * 绘制 BBox 填充矩形（使用 Polyline）
   */
  private drawFillRectangle(
    db: AcDbDatabase,
    points: BBoxPoint[],
    layerName: string
  ): AcDbObjectId | null {
    if (points.length < 4) {
      return null
    }

    // 使用 Polyline 创建填充区域
    const polyline = new AcDbPolyline()
    polyline.closed = true

    // 逐个添加顶点
    for (let i = 0; i < points.length; i++) {
      const p = points[i]
      polyline.addVertexAt(i, new AcGePoint2d(p.x, p.y))
    }

    polyline.layer = layerName
    db.tables.blockTable.modelSpace.appendEntity(polyline)

    return polyline.objectId
  }

  /**
   * 添加单个 BBox 标注
   */
  addBBox(bbox: BBoxAnnotation): boolean {
    const db = this.getDatabase()
    if (!db) {
      console.warn('[BBoxAnnotationManager] No active document')
      return false
    }

    const { points, color, layerName } = bbox

    if (points.length < 4) {
      console.warn('[BBoxAnnotationManager] BBox needs at least 4 points')
      return false
    }

    // 确保图层存在
    this.getOrCreateLayer(db, layerName)

    // 解析颜色
    const acColor = this.parseColor(color)

    // 绘制边框线
    const lineIds = this.drawBorderLines(db, points, acColor, layerName)

    // 绘制填充矩形
    const fillId = this.drawFillRectangle(db, points, layerName)

    // 存储数据
    this.bboxMap.set(layerName, {
      lineIds,
      fillId
    })

    return true
  }

  /**
   * 批量添加 BBox 标注
   */
  addBBoxes(bboxes: BBoxAnnotation[]): void {
    for (const bbox of bboxes) {
      this.addBBox(bbox)
    }
  }

  /**
   * 设置指定图层的可见性
   */
  setVisible(layerName: string, visible: boolean): boolean {
    const db = this.getDatabase()
    if (!db) return false

    if (!db.tables.layerTable.has(layerName)) {
      return false
    }

    const layer = db.tables.layerTable.getAt(layerName)
    if (layer) {
      layer.isOff = !visible
    }

    return true
  }

  /**
   * 获取指定图层是否可见
   */
  isVisible(layerName: string): boolean {
    const db = this.getDatabase()
    if (!db || !db.tables.layerTable.has(layerName)) {
      return false
    }

    const layer = db.tables.layerTable.getAt(layerName)
    return layer ? !layer.isOff : false
  }

  /**
   * 清除指定 BBox 标注
   */
  removeBBox(layerName: string): boolean {
    const db = this.getDatabase()
    if (!db) return false

    const data = this.bboxMap.get(layerName)
    if (!data) return false

    // 删除边框线
    for (const id of data.lineIds) {
      const entity = db.tables.blockTable.getEntityById(id)
      if (entity) {
        entity.erase()
      }
    }

    // 删除填充
    if (data.fillId) {
      const fill = db.tables.blockTable.getEntityById(data.fillId)
      if (fill) {
        fill.erase()
      }
    }

    this.bboxMap.delete(layerName)
    return true
  }

  /**
   * 清除所有 BBox 标注
   */
  clearAll(): void {
    // 复制图层名列表，因为 clear 会修改 Map
    const layerNames = Array.from(this.bboxMap.keys())
    for (const layerName of layerNames) {
      this.removeBBox(layerName)
    }
  }

  /**
   * 获取 BBox 数量
   */
  getCount(): number {
    return this.bboxMap.size
  }

  /**
   * 获取所有 BBox 的图层名称
   */
  getLayerNames(): string[] {
    return Array.from(this.bboxMap.keys())
  }

  /**
   * 检查指定图层是否存在
   */
  hasBBox(layerName: string): boolean {
    return this.bboxMap.has(layerName)
  }
}

/** Vue Composable 钩子 */
export function useBBoxAnnotations() {
  const manager = BBoxAnnotationManager.getInstance()

  /**
   * 添加单个 BBox 标注
   */
  function addBBox(bbox: BBoxAnnotation): boolean {
    return manager.addBBox(bbox)
  }

  /**
   * 批量添加 BBox 标注
   */
  function addBBoxes(bboxes: BBoxAnnotation[]): void {
    manager.addBBoxes(bboxes)
  }

  /**
   * 设置 BBox 可见性
   */
  function setBBoxVisible(layerName: string, visible: boolean): boolean {
    return manager.setVisible(layerName, visible)
  }

  /**
   * 获取 BBox 是否可见
   */
  function isBBoxVisible(layerName: string): boolean {
    return manager.isVisible(layerName)
  }

  /**
   * 删除指定 BBox
   */
  function removeBBox(layerName: string): boolean {
    return manager.removeBBox(layerName)
  }

  /**
   * 清除所有 BBox
   */
  function clearAllBBoxes(): void {
    manager.clearAll()
  }

  /**
   * 获取 BBox 数量
   */
  function getBBoxCount(): number {
    return manager.getCount()
  }

  /**
   * 获取所有图层名称
   */
  function getBBoxLayerNames(): string[] {
    return manager.getLayerNames()
  }

  /**
   * 检查指定图层是否存在
   */
  function hasBBox(layerName: string): boolean {
    return manager.hasBBox(layerName)
  }

  // 组件卸载时自动清理
  onScopeDispose(() => {
    // 可选择是否在组件卸载时清理
    // manager.clearAll()
  })

  return {
    addBBox,
    addBBoxes,
    setBBoxVisible,
    isBBoxVisible,
    removeBBox,
    clearAllBBoxes,
    getBBoxCount,
    getBBoxLayerNames,
    hasBBox
  }
}

/**
 * 直接添加 BBox 标注（无需使用 hook）
 */
export function createBBox(bbox: BBoxAnnotation): boolean {
  return BBoxAnnotationManager.getInstance().addBBox(bbox)
}

/**
 * 直接批量添加 BBox 标注
 */
export function createBBoxes(bboxes: BBoxAnnotation[]): void {
  BBoxAnnotationManager.getInstance().addBBoxes(bboxes)
}

/**
 * 直接设置 BBox 可见性
 */
export function setBBoxLayerVisible(layerName: string, visible: boolean): boolean {
  return BBoxAnnotationManager.getInstance().setVisible(layerName, visible)
}

/**
 * 直接清除所有 BBox 标注
 */
export function clearAllBBoxes(): void {
  BBoxAnnotationManager.getInstance().clearAll()
}
