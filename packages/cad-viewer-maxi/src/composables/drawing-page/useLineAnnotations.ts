/**
 * Line 直线标注管理 Composable
 *
 * 功能：在 CAD 画布上可视化直线，绘制单条线段
 * 策略：通过 database 路径创建实体，使用 addEntity 触发渲染
 */
import { AcApDocManager } from '@mlightcad/cad-simple-viewer'
import {
  AcCmColor,
  AcDbDatabase,
  AcDbLayerTableRecord,
  AcDbLine,
  AcDbObjectId,
  AcGePoint3d,
  AcGiLineWeight
} from '@mlightcad/data-model'
import { onScopeDispose } from 'vue'

/** Line 直线数据接口 */
export interface LinePoint {
  x: number
  y: number
}

export interface LineAnnotation {
  points: [LinePoint, LinePoint]
  color: string
  layerName: string
  /** 线宽，CAD 单位，默认 50 (对应 LineWeight050) */
  lineWidth?: number
}

const DEFAULT_LINE_WIDTH = 50

function toAcGiLineWeight(value: number): AcGiLineWeight {
  return (AcGiLineWeight as any)[`LineWeight${String(value).padStart(3, '0')}`] ?? AcGiLineWeight.LineWeight050
}

/** Line 标注数据 */
interface LineData {
  ids: AcDbObjectId[]
}

/** Line 标注管理器类 */
class LineAnnotationManager {
  private static instance: LineAnnotationManager | null = null

  private lineMap: Map<string, LineData> = new Map()

  private constructor() {}

  static getInstance(): LineAnnotationManager {
    if (!LineAnnotationManager.instance) {
      LineAnnotationManager.instance = new LineAnnotationManager()
    }
    return LineAnnotationManager.instance
  }

  private getDatabase(): AcDbDatabase | null {
    return AcApDocManager.instance?.curDocument?.database ?? null
  }

  private getView() {
    return AcApDocManager.instance?.curView ?? null
  }

  private getOrCreateLayer(db: AcDbDatabase, view: any, layerName: string): string {
    if (db.tables.layerTable.has(layerName)) {
      return layerName
    }
    const record = new AcDbLayerTableRecord({
      name: layerName,
      isOff: false,
      isPlottable: true
    })
    db.tables.layerTable.add(record)

    // 同步图层到渲染 scene（通过 view.addLayer 走完整流程：注册材质 + 更新 scene）
    view.addLayer(record)

    return layerName
  }

  private parseColor(colorStr: string): AcCmColor {
    if (colorStr.startsWith('#')) {
      const hex = colorStr.slice(1)
      const r = parseInt(hex.slice(0, 2), 16)
      const g = parseInt(hex.slice(2, 4), 16)
      const b = parseInt(hex.slice(4, 6), 16)
      const color = new AcCmColor()
      color.setRGB(r, g, b)
      return color
    }
    if (colorStr.includes(',')) {
      const [r, g, b] = colorStr.split(',').map(v => parseInt(v.trim()))
      const color = new AcCmColor()
      color.setRGB(r, g, b)
      return color
    }
    const parsed = AcCmColor.fromString(colorStr)
    if (parsed) return parsed
    const color = new AcCmColor()
    color.setRGB(255, 0, 0)
    return color
  }

  addLine(line: LineAnnotation): boolean {
    const db = this.getDatabase()
    const view = this.getView()
    if (!db || !view) {
      console.warn('[LineAnnotationManager] No active document or view')
      return false
    }

    const { points, color, layerName, lineWidth = DEFAULT_LINE_WIDTH } = line
    if (points.length < 2) {
      console.warn('[LineAnnotationManager] Line needs at least 2 points')
      return false
    }

    this.getOrCreateLayer(db, view, layerName)
    const acColor = this.parseColor(color)
    const acLineWeight = toAcGiLineWeight(lineWidth)

    const [start, end] = points
    const dbLine = new AcDbLine(
      new AcGePoint3d(start.x, start.y, 0),
      new AcGePoint3d(end.x, end.y, 0)
    )
    dbLine.color = acColor
    dbLine.layer = layerName
    dbLine.lineWeight = acLineWeight

    // 先添加到数据库（设置 ownerId 等属性）
    db.tables.blockTable.modelSpace.appendEntity(dbLine)
    // 再通知视图渲染
    view.addEntity(dbLine)

    // 同一图层支持多条线，append 而非覆盖
    const existing = this.lineMap.get(layerName) ?? { ids: [] }
    existing.ids.push(dbLine.objectId)
    this.lineMap.set(layerName, existing)

    return true
  }

  addLines(lines: LineAnnotation[]): void {
    for (const line of lines) {
      this.addLine(line)
    }
  }

  setVisible(layerName: string, visible: boolean): boolean {
    const db = this.getDatabase()
    if (!db) return false
    if (!db.tables.layerTable.has(layerName)) return false
    const layer = db.tables.layerTable.getAt(layerName)
    if (layer) layer.isOff = !visible
    return true
  }

  isVisible(layerName: string): boolean {
    const db = this.getDatabase()
    if (!db || !db.tables.layerTable.has(layerName)) return false
    const layer = db.tables.layerTable.getAt(layerName)
    return layer ? !layer.isOff : false
  }

  removeLine(layerName: string): boolean {
    const db = this.getDatabase()
    if (!db) return false
    const data = this.lineMap.get(layerName)
    if (!data) return false
    for (const id of data.ids) {
      const entity = db.tables.blockTable.getEntityById(id)
      if (entity) entity.erase()
    }
    this.lineMap.delete(layerName)
    return true
  }

  clearAll(): void {
    const layerNames = Array.from(this.lineMap.keys())
    for (const layerName of layerNames) {
      this.removeLine(layerName)
    }
  }

  getCount(): number {
    return this.lineMap.size
  }

  getLayerNames(): string[] {
    return Array.from(this.lineMap.keys())
  }

  hasLine(layerName: string): boolean {
    return this.lineMap.has(layerName)
  }
}

export function useLineAnnotations() {
  const manager = LineAnnotationManager.getInstance()

  function addLine(line: LineAnnotation): boolean {
    return manager.addLine(line)
  }

  function addLines(lines: LineAnnotation[]): void {
    manager.addLines(lines)
  }

  function setLineVisible(layerName: string, visible: boolean): boolean {
    return manager.setVisible(layerName, visible)
  }

  function isLineVisible(layerName: string): boolean {
    return manager.isVisible(layerName)
  }

  function removeLine(layerName: string): boolean {
    return manager.removeLine(layerName)
  }

  function clearAllLines(): void {
    manager.clearAll()
  }

  function getLineCount(): number {
    return manager.getCount()
  }

  function getLineLayerNames(): string[] {
    return manager.getLayerNames()
  }

  function hasLine(layerName: string): boolean {
    return manager.hasLine(layerName)
  }

  onScopeDispose(() => {})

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

export function createLine(line: LineAnnotation): boolean {
  return LineAnnotationManager.getInstance().addLine(line)
}

export function createLines(lines: LineAnnotation[]): void {
  LineAnnotationManager.getInstance().addLines(lines)
}

export function setLineLayerVisible(layerName: string, visible: boolean): boolean {
  return LineAnnotationManager.getInstance().setVisible(layerName, visible)
}

export function clearAllLines(): void {
  LineAnnotationManager.getInstance().clearAll()
}
