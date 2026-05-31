/**
 * 定位点标注管理 Composable
 *
 * 功能：在 CAD 画布上可视化标注定位点，样式为 X 符号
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

export interface LocationMarker {
  x: number
  y: number
  label?: string
  id?: string
  color?: string
  layerName?: string
  /** 线宽，CAD 单位，默认 50 (对应 LineWeight050) */
  lineWidth?: number
}

interface LocationMarkerData {
  markerIds: AcDbObjectId[]
  color: string
  position: { x: number; y: number }
  label?: string
}

class LocationMarkerManager {
  private static instance: LocationMarkerManager | null = null

  private static readonly LAYER_PREFIX = '$location_marker_'
  private static readonly DEFAULT_COLOR = '#FF0000'
  private static readonly MARKER_SIZE = 200
  private static readonly DEFAULT_LINE_WIDTH = 50

  private markerMap: Map<string, LocationMarkerData> = new Map()

  private constructor() {}

  static getInstance(): LocationMarkerManager {
    if (!LocationMarkerManager.instance) {
      LocationMarkerManager.instance = new LocationMarkerManager()
    }
    return LocationMarkerManager.instance
  }

  private getDatabase(): AcDbDatabase | null {
    return AcApDocManager.instance?.curDocument?.database ?? null
  }

  private getView() {
    return AcApDocManager.instance?.curView ?? null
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

  private toAcGiLineWeight(value: number): AcGiLineWeight {
    return (AcGiLineWeight as any)[`LineWeight${String(value).padStart(3, '0')}`] ?? AcGiLineWeight.LineWeight050
  }

  private generateUniqueLayerName(): string {
    const db = this.getDatabase()
    if (!db) {
      return `${LocationMarkerManager.LAYER_PREFIX}1`
    }
    const prefix = LocationMarkerManager.LAYER_PREFIX
    let index = 1
    let layerName = `${prefix}${index}`
    while (db.tables.layerTable.has(layerName)) {
      index++
      layerName = `${prefix}${index}`
    }
    return layerName
  }

  addMarker(marker: LocationMarker): AcDbObjectId[] {
    const db = this.getDatabase()
    const view = this.getView()
    if (!db || !view) {
      console.warn('[LocationMarkerManager] No active document or view')
      return []
    }

    const layerName = marker.layerName || this.generateUniqueLayerName()
    const color = marker.color || LocationMarkerManager.DEFAULT_COLOR
    const lineWidth = marker.lineWidth ?? LocationMarkerManager.DEFAULT_LINE_WIDTH

    this.getOrCreateLayer(db, view, layerName)
    const acColor = this.parseColor(color)
    const acLineWeight = this.toAcGiLineWeight(lineWidth)

    const size = LocationMarkerManager.MARKER_SIZE
    const x = marker.x
    const y = marker.y
    const z = 0

    const ids: AcDbObjectId[] = []

    const line1 = new AcDbLine(
      new AcGePoint3d(x - size, y - size, z),
      new AcGePoint3d(x + size, y + size, z)
    )
    const line2 = new AcDbLine(
      new AcGePoint3d(x + size, y - size, z),
      new AcGePoint3d(x - size, y + size, z)
    )

    line1.color = acColor
    line2.color = acColor
    line1.layer = layerName
    line2.layer = layerName
    line1.lineWeight = acLineWeight
    line2.lineWeight = acLineWeight

    db.tables.blockTable.modelSpace.appendEntity(line1)
    db.tables.blockTable.modelSpace.appendEntity(line2)
    view.addEntity(line1)
    view.addEntity(line2)

    ids.push(line1.objectId, line2.objectId)

    const existing = this.markerMap.get(layerName)
    if (existing) {
      existing.markerIds.push(...ids)
    } else {
      this.markerMap.set(layerName, {
        markerIds: ids,
        color,
        position: { x: marker.x, y: marker.y },
        label: marker.label,
      })
    }

    return ids
  }

  addMarkers(markers: LocationMarker[]): void {
    markers.forEach(marker => this.addMarker(marker))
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

  clearAll(): void {
    const layerNames = Array.from(this.markerMap.keys())
    for (const layerName of layerNames) {
      this.removeMarker(layerName)
    }
  }

  removeMarker(layerName: string): boolean {
    const db = this.getDatabase()
    if (!db) return false
    const data = this.markerMap.get(layerName)
    if (!data) return false
    for (const id of data.markerIds) {
      const entity = db.tables.blockTable.getEntityById(id)
      if (entity) entity.erase()
    }
    this.markerMap.delete(layerName)
    return true
  }

  getCount(): number {
    return this.markerMap.size
  }

  getLayerNames(): string[] {
    return Array.from(this.markerMap.keys())
  }

  hasMarker(layerName: string): boolean {
    return this.markerMap.has(layerName)
  }
}

export function useLocationMarkers() {
  const manager = LocationMarkerManager.getInstance()

  function addLocationMarker(marker: LocationMarker): AcDbObjectId[] {
    return manager.addMarker(marker)
  }

  function addLocationMarkers(markers: LocationMarker[]): void {
    manager.addMarkers(markers)
  }

  function clearLocationMarkers(): void {
    manager.clearAll()
  }

  function removeLocationMarker(layerName: string): boolean {
    return manager.removeMarker(layerName)
  }

  function setLocationMarkersVisible(layerName: string, visible: boolean): boolean {
    return manager.setVisible(layerName, visible)
  }

  function isLocationMarkersVisible(layerName: string): boolean {
    return manager.isVisible(layerName)
  }

  function getLocationMarkerCount(): number {
    return manager.getCount()
  }

  function getLocationMarkerLayerNames(): string[] {
    return manager.getLayerNames()
  }

  function hasLocationMarker(layerName: string): boolean {
    return manager.hasMarker(layerName)
  }

  onScopeDispose(() => {})

  return {
    addLocationMarker,
    addLocationMarkers,
    clearLocationMarkers,
    removeLocationMarker,
    setLocationMarkersVisible,
    isLocationMarkersVisible,
    getLocationMarkerCount,
    getLocationMarkerLayerNames,
    hasLocationMarker
  }
}

export function createLocationMarker(marker: LocationMarker): AcDbObjectId[] {
  return LocationMarkerManager.getInstance().addMarker(marker)
}

export function createLocationMarkers(markers: LocationMarker[]): void {
  LocationMarkerManager.getInstance().addMarkers(markers)
}

export function clearAllLocationMarkers(): void {
  LocationMarkerManager.getInstance().clearAll()
}

export function setLocationMarkersLayerVisible(layerName: string, visible: boolean): boolean {
  return LocationMarkerManager.getInstance().setVisible(layerName, visible)
}

export function removeLocationMarker(layerName: string): boolean {
  return LocationMarkerManager.getInstance().removeMarker(layerName)
}

export function getLocationMarkerLayerNames(): string[] {
  return LocationMarkerManager.getInstance().getLayerNames()
}
