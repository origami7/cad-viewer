/**
 * BBox 边界框标注管理 Composable
 *
 * 功能：在 CAD 画布上可视化边界框，绘制矩形框和填充矩形
 * 策略：通过 database 路径创建实体，使用 appendEntity + addEntity + regen 渲染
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

export interface BBoxPoint {
  x: number
  y: number
}

export interface BBoxAnnotation {
  points: BBoxPoint[]
  color: string
  layerName: string
  transparency?: number
}

interface BBoxData {
  lineIds: AcDbObjectId[]
  fillId: AcDbObjectId | null
}

class BBoxAnnotationManager {
  private static instance: BBoxAnnotationManager | null = null

  private bboxMap: Map<string, BBoxData> = new Map()

  private constructor() {}

  static getInstance(): BBoxAnnotationManager {
    if (!BBoxAnnotationManager.instance) {
      BBoxAnnotationManager.instance = new BBoxAnnotationManager()
    }
    return BBoxAnnotationManager.instance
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

  addBBox(bbox: BBoxAnnotation): boolean {
    const db = this.getDatabase()
    const view = this.getView()
    if (!db || !view) {
      console.warn('[BBoxAnnotationManager] No active document or view')
      return false
    }

    const { points, color, layerName } = bbox
    if (points.length < 4) {
      console.warn('[BBoxAnnotationManager] BBox needs at least 4 points')
      return false
    }

    this.getOrCreateLayer(db, view, layerName)
    const acColor = this.parseColor(color)

    const lineIds: AcDbObjectId[] = []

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
      view.addEntity(line)
      lineIds.push(line.objectId)
    }

    const polyline = new AcDbPolyline()
    polyline.closed = true
    for (let i = 0; i < points.length; i++) {
      polyline.addVertexAt(i, new AcGePoint2d(points[i].x, points[i].y))
    }
    polyline.layer = layerName
    db.tables.blockTable.modelSpace.appendEntity(polyline)
    view.addEntity(polyline)
    const fillId = polyline.objectId

    this.bboxMap.set(layerName, { lineIds, fillId })
    return true
  }

  addBBoxes(bboxes: BBoxAnnotation[]): void {
    for (const bbox of bboxes) {
      this.addBBox(bbox)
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

  removeBBox(layerName: string): boolean {
    const db = this.getDatabase()
    if (!db) return false
    const data = this.bboxMap.get(layerName)
    if (!data) return false
    for (const id of data.lineIds) {
      const entity = db.tables.blockTable.getEntityById(id)
      if (entity) entity.erase()
    }
    if (data.fillId) {
      const fill = db.tables.blockTable.getEntityById(data.fillId)
      if (fill) fill.erase()
    }
    this.bboxMap.delete(layerName)
    return true
  }

  clearAll(): void {
    const layerNames = Array.from(this.bboxMap.keys())
    for (const layerName of layerNames) {
      this.removeBBox(layerName)
    }
  }

  getCount(): number {
    return this.bboxMap.size
  }

  getLayerNames(): string[] {
    return Array.from(this.bboxMap.keys())
  }

  hasBBox(layerName: string): boolean {
    return this.bboxMap.has(layerName)
  }
}

export function useBBoxAnnotations() {
  const manager = BBoxAnnotationManager.getInstance()

  function addBBox(bbox: BBoxAnnotation): boolean {
    return manager.addBBox(bbox)
  }

  function addBBoxes(bboxes: BBoxAnnotation[]): void {
    manager.addBBoxes(bboxes)
  }

  function setBBoxVisible(layerName: string, visible: boolean): boolean {
    return manager.setVisible(layerName, visible)
  }

  function isBBoxVisible(layerName: string): boolean {
    return manager.isVisible(layerName)
  }

  function removeBBox(layerName: string): boolean {
    return manager.removeBBox(layerName)
  }

  function clearAllBBoxes(): void {
    manager.clearAll()
  }

  function getBBoxCount(): number {
    return manager.getCount()
  }

  function getBBoxLayerNames(): string[] {
    return manager.getLayerNames()
  }

  function hasBBox(layerName: string): boolean {
    return manager.hasBBox(layerName)
  }

  onScopeDispose(() => {})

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

export function createBBox(bbox: BBoxAnnotation): boolean {
  return BBoxAnnotationManager.getInstance().addBBox(bbox)
}

export function createBBoxes(bboxes: BBoxAnnotation[]): void {
  BBoxAnnotationManager.getInstance().addBBoxes(bboxes)
}

export function setBBoxLayerVisible(layerName: string, visible: boolean): boolean {
  return BBoxAnnotationManager.getInstance().setVisible(layerName, visible)
}

export function clearAllBBoxes(): void {
  BBoxAnnotationManager.getInstance().clearAll()
}
