/**
 * Line 直线标注管理 Composable
 *
 * 功能：在 CAD 画布上可视化直线，绘制单条线段
 * 策略：支持自定义图层名和颜色，每个 Line 独立图层
 *
 * @example
 * ```typescript
 * const { addLine, clearAllLines, setLineVisible } = useLineAnnotations()
 *
 * // 添加单个 Line
 * addLine({
 *   points: [[0, 0], [100, 50]],
 *   color: '#FF0000',
 *   layerName: 'MY_LINE'
 * })
 *
 * // 批量添加
 * addLines([
 *   { points: [[0, 0], [100, 50]], color: '#00FF00', layerName: 'LINE_1' },
 *   { points: [[50, 0], [50, 100]], color: '#0000FF', layerName: 'LINE_2' }
 * ])
 *
 * // 隐藏指定图层
 * setLineVisible('MY_LINE', false)
 *
 * // 清除所有
 * clearAllLines()
 * ```
 */
import { AcApDocManager } from '@mlightcad/cad-simple-viewer'
import {
  AcCmColor,
  AcDbDatabase,
  AcDbLayerTableRecord,
  AcDbLine,
  AcDbObjectId,
  AcGePoint3d
} from '@mlightcad/data-model'
import { onScopeDispose } from 'vue'

/** Line 直线数据接口 */
export interface LinePoint {
  /** X 坐标 */
  x: number
  /** Y 坐标 */
  y: number
}

export interface LineAnnotation {
  /** 两个端点坐标 [起点, 终点] */
  points: [LinePoint, LinePoint]
  /** 线条颜色，支持 CSS 颜色字符串或 RGB 值 */
  color: string
  /** 自定义图层名称 */
  layerName: string
}

/** Line 标注数据 */
interface LineData {
  /** 线实体 ID */
  lineId: AcDbObjectId
}

/** Line 标注管理器类 */
class LineAnnotationManager {
  private static instance: LineAnnotationManager | null = null

  /** 所有 Line 标注数据 */
  private lineMap: Map<string, LineData> = new Map()

  private constructor() {}

  /** 获取单例实例 */
  static getInstance(): LineAnnotationManager {
    if (!LineAnnotationManager.instance) {
      LineAnnotationManager.instance = new LineAnnotationManager()
    }
    return LineAnnotationManager.instance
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
   * 绘制 Line 直线
   */
  private drawLine(
    db: AcDbDatabase,
    points: [LinePoint, LinePoint],
    acColor: AcCmColor,
    layerName: string
  ): AcDbObjectId | null {
    const [start, end] = points

    const line = new AcDbLine(
      new AcGePoint3d(start.x, start.y, 0),
      new AcGePoint3d(end.x, end.y, 0)
    )

    line.color = acColor
    line.layer = layerName

    db.tables.blockTable.modelSpace.appendEntity(line)
    return line.objectId
  }

  /**
   * 添加单个 Line 标注
   */
  addLine(line: LineAnnotation): boolean {
    const db = this.getDatabase()
    if (!db) {
      console.warn('[LineAnnotationManager] No active document')
      return false
    }

    const { points, color, layerName } = line

    if (points.length < 2) {
      console.warn('[LineAnnotationManager] Line needs at least 2 points')
      return false
    }

    // 确保图层存在
    this.getOrCreateLayer(db, layerName)

    // 解析颜色
    const acColor = this.parseColor(color)

    // 绘制线
    const lineId = this.drawLine(db, points, acColor, layerName)

    if (!lineId) {
      return false
    }

    // 存储数据
    this.lineMap.set(layerName, {
      lineId
    })

    return true
  }

  /**
   * 批量添加 Line 标注
   */
  addLines(lines: LineAnnotation[]): void {
    for (const line of lines) {
      this.addLine(line)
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
   * 清除指定 Line 标注
   */
  removeLine(layerName: string): boolean {
    const db = this.getDatabase()
    if (!db) return false

    const data = this.lineMap.get(layerName)
    if (!data) return false

    // 删除线
    const entity = db.tables.blockTable.getEntityById(data.lineId)
    if (entity) {
      entity.erase()
    }

    this.lineMap.delete(layerName)
    return true
  }

  /**
   * 清除所有 Line 标注
   */
  clearAll(): void {
    // 复制图层名列表，因为 clear 会修改 Map
    const layerNames = Array.from(this.lineMap.keys())
    for (const layerName of layerNames) {
      this.removeLine(layerName)
    }
  }

  /**
   * 获取 Line 数量
   */
  getCount(): number {
    return this.lineMap.size
  }

  /**
   * 获取所有 Line 的图层名称
   */
  getLayerNames(): string[] {
    return Array.from(this.lineMap.keys())
  }

  /**
   * 检查指定图层是否存在
   */
  hasLine(layerName: string): boolean {
    return this.lineMap.has(layerName)
  }
}

/** Vue Composable 钩子 */
export function useLineAnnotations() {
  const manager = LineAnnotationManager.getInstance()

  /**
   * 添加单个 Line 标注
   */
  function addLine(line: LineAnnotation): boolean {
    return manager.addLine(line)
  }

  /**
   * 批量添加 Line 标注
   */
  function addLines(lines: LineAnnotation[]): void {
    manager.addLines(lines)
  }

  /**
   * 设置 Line 可见性
   */
  function setLineVisible(layerName: string, visible: boolean): boolean {
    return manager.setVisible(layerName, visible)
  }

  /**
   * 获取 Line 是否可见
   */
  function isLineVisible(layerName: string): boolean {
    return manager.isVisible(layerName)
  }

  /**
   * 删除指定 Line
   */
  function removeLine(layerName: string): boolean {
    return manager.removeLine(layerName)
  }

  /**
   * 清除所有 Line
   */
  function clearAllLines(): void {
    manager.clearAll()
  }

  /**
   * 获取 Line 数量
   */
  function getLineCount(): number {
    return manager.getCount()
  }

  /**
   * 获取所有图层名称
   */
  function getLineLayerNames(): string[] {
    return manager.getLayerNames()
  }

  /**
   * 检查指定图层是否存在
   */
  function hasLine(layerName: string): boolean {
    return manager.hasLine(layerName)
  }

  // 组件卸载时自动清理
  onScopeDispose(() => {
    // 可选择是否在组件卸载时清理
    // manager.clearAll()
  })

  return {
    addLine,
    addLines,
    setLineVisible,
    isLineVisible,
    removeLine,
    clearAllLines,
    getLineCount,
    getLineLayerNames,
    hasLine
  }
}

/**
 * 直接添加 Line 标注（无需使用 hook）
 */
export function createLine(line: LineAnnotation): boolean {
  return LineAnnotationManager.getInstance().addLine(line)
}

/**
 * 直接批量添加 Line 标注
 */
export function createLines(lines: LineAnnotation[]): void {
  LineAnnotationManager.getInstance().addLines(lines)
}

/**
 * 直接设置 Line 可见性
 */
export function setLineLayerVisible(layerName: string, visible: boolean): boolean {
  return LineAnnotationManager.getInstance().setVisible(layerName, visible)
}

/**
 * 直接清除所有 Line 标注
 */
export function clearAllLines(): void {
  LineAnnotationManager.getInstance().clearAll()
}
