/** 定位点标注管理 Composable
 *
 * 功能：在 CAD 画布上可视化标注定位点，样式为 X 符号
 * 策略：支持自定义图层名和颜色，每个 LocationMarker 独立图层
 *
 * @example
 * ```typescript
 * const { addLocationMarker, clearLocationMarkers, setLocationMarkersVisible } = useLocationMarkers()
 *
 * // 添加单个定位点
 * addLocationMarker({ x: 100, y: 200, label: 'A点', color: '#FF0000', layerName: 'MARKER_1' })
 *
 * // 批量添加定位点
 * addLocationMarkers([
 *   { x: 100, y: 200, label: 'A点', color: '#FF0000', layerName: 'MARKER_1' },
 *   { x: 300, y: 400, label: 'B点', color: '#00FF00', layerName: 'MARKER_2' }
 * ])
 *
 * // 隐藏指定图层标注
 * setLocationMarkersVisible('MARKER_1', false)
 *
 * // 显示指定图层标注
 * setLocationMarkersVisible('MARKER_1', true)
 *
 * // 清除所有标注
 * clearLocationMarkers()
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

/** 定位点数据接口 */
export interface LocationMarker {
  /** X 坐标 */
  x: number
  /** Y 坐标 */
  y: number
  /** 可选标注名称 */
  label?: string
  /** 可选唯一标识，默认使用递增 ID */
  id?: string
  /** 线条颜色，支持 CSS 颜色字符串或 RGB 值，默认红色 */
  color?: string
  /** 自定义图层名称 */
  layerName?: string
}

/** 定位点标注管理器类 */
class LocationMarkerManager {
  private static instance: LocationMarkerManager | null = null

  /** 标注图层名称前缀 */
  private static readonly LAYER_PREFIX = '$location_marker_'

  /** 默认标注颜色 (红色 ACI=1) */
  private static readonly DEFAULT_COLOR = '#FF0000'

  /** 标注线宽常量 */
  private static readonly MARKER_SIZE = 5

  /** 所有标注数据，按图层名索引 */
  private markerMap: Map<string, LocationMarkerData> = new Map()

  private constructor() {}

  /** 获取单例实例 */
  static getInstance(): LocationMarkerManager {
    if (!LocationMarkerManager.instance) {
      LocationMarkerManager.instance = new LocationMarkerManager()
    }
    return LocationMarkerManager.instance
  }

  /**
   * 获取当前数据库
   */
  private getDatabase(): AcDbDatabase | null {
    return AcApDocManager.instance?.curDocument?.database ?? null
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
   * 生成唯一图层名称
   */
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

  /**
   * 创建 X 标注
   *
   * @param db 数据库
   * @param x X 坐标
   * @param y Y 坐标
   * @param acColor 颜色
   * @param layerName 图层名
   * @returns 创建的两条线段的 ID
   */
  private createXMarker(
    db: AcDbDatabase,
    x: number,
    y: number,
    acColor: AcCmColor,
    layerName: string
  ): AcDbObjectId[] {
    const size = LocationMarkerManager.MARKER_SIZE
    const z = 0 // 二维标注，Z=0

    // 创建两条线段形成 X
    const line1 = new AcDbLine(
      new AcGePoint3d(x - size, y - size, z),
      new AcGePoint3d(x + size, y + size, z)
    )

    const line2 = new AcDbLine(
      new AcGePoint3d(x + size, y - size, z),
      new AcGePoint3d(x - size, y + size, z)
    )

    // 设置颜色
    line1.color = acColor
    line2.color = acColor

    // 设置图层
    line1.layer = layerName
    line2.layer = layerName

    // 添加到模型空间
    const modelSpace = db.tables.blockTable.modelSpace
    modelSpace.appendEntity(line1)
    modelSpace.appendEntity(line2)

    return [line1.objectId, line2.objectId]
  }

  /**
   * 添加单个定位点标注
   */
  addMarker(marker: LocationMarker): AcDbObjectId[] {
    const db = this.getDatabase()
    if (!db) {
      console.warn('[LocationMarkerManager] No active document')
      return []
    }

    const layerName = marker.layerName || this.generateUniqueLayerName()
    const color = marker.color || LocationMarkerManager.DEFAULT_COLOR

    // 确保图层存在
    this.getOrCreateLayer(db, layerName)

    // 解析颜色
    const acColor = this.parseColor(color)

    // 创建标注
    const ids = this.createXMarker(db, marker.x, marker.y, acColor, layerName)

    // 存储数据
    this.markerMap.set(layerName, {
      markerIds: ids,
      color,
      position: { x: marker.x, y: marker.y },
      label: marker.label
    })

    return ids
  }

  /**
   * 批量添加定位点标注
   */
  addMarkers(markers: LocationMarker[]): void {
    markers.forEach(marker => this.addMarker(marker))
  }

  /**
   * 设置标注图层的可见性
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
   * 获取标注是否可见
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
   * 清除所有定位点标注
   */
  clearAll(): void {
    const db = this.getDatabase()
    if (!db) return

    // 复制图层名列表，因为 clear 会修改 Map
    const layerNames = Array.from(this.markerMap.keys())
    for (const layerName of layerNames) {
      this.removeMarker(layerName)
    }
  }

  /**
   * 删除指定标注
   */
  removeMarker(layerName: string): boolean {
    const db = this.getDatabase()
    if (!db) return false

    const data = this.markerMap.get(layerName)
    if (!data) return false

    // 删除所有标注实体
    for (const id of data.markerIds) {
      const entity = db.tables.blockTable.getEntityById(id)
      if (entity) {
        entity.erase()
      }
    }

    this.markerMap.delete(layerName)
    return true
  }

  /**
   * 获取当前标注数量
   */
  getCount(): number {
    return this.markerMap.size
  }

  /**
   * 获取所有标注图层名称
   */
  getLayerNames(): string[] {
    return Array.from(this.markerMap.keys())
  }

  /**
   * 检查指定图层是否存在
   */
  hasMarker(layerName: string): boolean {
    return this.markerMap.has(layerName)
  }
}

/** 标注数据接口 */
interface LocationMarkerData {
  markerIds: AcDbObjectId[]
  color: string
  position: { x: number; y: number }
  label?: string
}

/** Vue Composable 钩子 */
export function useLocationMarkers() {
  const manager = LocationMarkerManager.getInstance()

  /**
   * 添加单个定位点标注
   */
  function addLocationMarker(marker: LocationMarker): AcDbObjectId[] {
    return manager.addMarker(marker)
  }

  /**
   * 批量添加定位点标注
   */
  function addLocationMarkers(markers: LocationMarker[]): void {
    manager.addMarkers(markers)
  }

  /**
   * 清除所有定位点标注
   */
  function clearLocationMarkers(): void {
    manager.clearAll()
  }

  /**
   * 删除指定标注
   */
  function removeLocationMarker(layerName: string): boolean {
    return manager.removeMarker(layerName)
  }

  /**
   * 设置标注显示/隐藏
   */
  function setLocationMarkersVisible(layerName: string, visible: boolean): boolean {
    return manager.setVisible(layerName, visible)
  }

  /**
   * 获取标注是否可见
   */
  function isLocationMarkersVisible(layerName: string): boolean {
    return manager.isVisible(layerName)
  }

  /**
   * 获取当前标注数量
   */
  function getLocationMarkerCount(): number {
    return manager.getCount()
  }

  /**
   * 获取所有标注图层名称
   */
  function getLocationMarkerLayerNames(): string[] {
    return manager.getLayerNames()
  }

  /**
   * 检查指定图层是否存在
   */
  function hasLocationMarker(layerName: string): boolean {
    return manager.hasMarker(layerName)
  }

  // 组件卸载时自动清理（可选）
  onScopeDispose(() => {
    // 可以选择是否在组件卸载时清理
    // manager.clearAll()
  })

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

/**
 * 直接创建定位点标注（无需使用 hook）
 * 适用于非 Vue 环境或需要直接调用的场景
 */
export function createLocationMarker(marker: LocationMarker): AcDbObjectId[] {
  return LocationMarkerManager.getInstance().addMarker(marker)
}

/**
 * 直接创建多个定位点标注
 */
export function createLocationMarkers(markers: LocationMarker[]): void {
  LocationMarkerManager.getInstance().addMarkers(markers)
}

/**
 * 清除所有定位点标注
 */
export function clearAllLocationMarkers(): void {
  LocationMarkerManager.getInstance().clearAll()
}

/**
 * 设置定位点标注图层可见性
 */
export function setLocationMarkersLayerVisible(layerName: string, visible: boolean): boolean {
  return LocationMarkerManager.getInstance().setVisible(layerName, visible)
}
