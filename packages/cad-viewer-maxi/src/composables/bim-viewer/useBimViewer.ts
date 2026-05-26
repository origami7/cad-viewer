/**
 * useBimViewer — 核心 BIM 查看器 composable
 *
 * 职责：OBC 初始化、IFC 加载、分类过滤（类别/楼层/系统）、高程标尺
 */

import * as OBC from '@thatopen/components'
import * as FRAGS from '@thatopen/fragments'
import Stats from 'stats.js'
import * as THREE from 'three'
import { computed, onBeforeUnmount, ref, watch, watchEffect } from 'vue'

import {
  fetchFloorsInfo,
  fetchIfcMapping,
  fetchIfcSelect,
  fetchSystems,
  reloadIfcFile,
} from '@/api/bim'
import type {
  BimSelectedData,
  FloorInfo,
  IfcMappingItem,
  InfoCardData,
} from '@/types/bim'

// ─── Constants ──────────────────────────────────────────────────────────────

const LARGE_COORD_THRESHOLD_MM = 1_000_000

// ─── System name helpers ────────────────────────────────────────────────────

const normalizeSystemName = (name: string) => name.replace(/\s+/g, '').trim()

const isCategoryOnlySystem = (name: string) => {
  const normalized = normalizeSystemName(name).toLowerCase()
  return normalized === '建筑系统' || normalized === 'architectural'
}

const normalizeLevelToken = (name: string) => name.replace(/\s+/g, '').toUpperCase()

const chineseNumeralToInt = (text: string): number | null => {
  const map: Record<string, number> = {
    零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5,
    六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
  }
  if (!text) return null
  if (text === '十') return 10
  if (text.includes('十')) {
    const [left, right] = text.split('十')
    const tens = left ? (map[left] ?? NaN) : 1
    const ones = right ? (map[right] ?? NaN) : 0
    if (!Number.isFinite(tens) || !Number.isFinite(ones)) return null
    return tens * 10 + ones
  }
  const value = map[text]
  return Number.isFinite(value) ? value : null
}

const extractLevelNumber = (name: string): number | null => {
  const normalized = normalizeLevelToken(name)
  const match = normalized.match(/-?\d+/)
  return match ? Number(match[0]) : null
}

const buildFloorAliases = (floor: FloorInfo): Set<string> => {
  const label = String(floor.idx || floor.name || '').trim()
  const aliases = new Set<string>()
  if (label) aliases.add(normalizeLevelToken(label))
  const num = extractLevelNumber(label)
  if (num !== null && Number.isFinite(num)) {
    aliases.add(normalizeLevelToken(`${num}F`))
    aliases.add(normalizeLevelToken(`${num}层`))
  }
  const cnMatch = label.match(/(负)?([一二三四五六七八九十]+)\s*层/i)
  if (cnMatch) {
    const cnNum = chineseNumeralToInt(cnMatch[2] || '')
    if (cnNum !== null) {
      const signed = cnMatch[1] ? -cnNum : cnNum
      aliases.add(normalizeLevelToken(`${signed}F`))
      aliases.add(normalizeLevelToken(`${signed}层`))
    }
  }
  return aliases
}

const matchesActiveLevel = (
  floor: FloorInfo,
  activeLevelTokens: Set<string>,
  activeLevelNums: Set<number>
): boolean => {
  const aliases = buildFloorAliases(floor)
  for (const alias of aliases) {
    if (activeLevelTokens.has(alias)) return true
  }
  for (const alias of aliases) {
    const num = extractLevelNumber(alias)
    if (num !== null && activeLevelNums.has(num)) return true
  }
  return false
}

// ─── Three.js helpers ──────────────────────────────────────────────────────

const disposeObject3D = (obj: THREE.Object3D) => {
  const maybeMesh = obj as THREE.Mesh
  const geometry = maybeMesh.geometry as THREE.BufferGeometry | undefined
  if (geometry?.dispose) geometry.dispose()
  const material = maybeMesh.material as THREE.Material | THREE.Material[] | undefined
  if (Array.isArray(material)) {
    material.forEach((m) => m?.dispose?.())
  } else {
    material?.dispose?.()
  }
  const spriteMaterial = (obj as THREE.Sprite).material as THREE.SpriteMaterial | undefined
  spriteMaterial?.map?.dispose()
}

// ─── Camera helpers ────────────────────────────────────────────────────────

const updateCameraClipping = (
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera | undefined,
  distance: number,
  isLargeCoords: boolean
) => {
  if (!camera) return
  const safeDistance = Math.max(distance, 1000)
  const baseNear = Math.max(0.1, safeDistance / 100000)
  const baseFar = safeDistance * (isLargeCoords ? 6 : 3)
  camera.near = Math.max(baseNear, 0.1)
  camera.far = Math.max(baseFar, camera.near + 1000)
  camera.updateProjectionMatrix()
}

// ─── Elevation marker helpers ───────────────────────────────────────────────

const createLabelSprite = (text: string): THREE.Sprite | null => {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const paddingX = 18
  ctx.font = 'bold 80px "Microsoft YaHei", "Segoe UI", sans-serif'
  const textWidth = Math.ceil(ctx.measureText(text).width)
  canvas.width = Math.max(560, textWidth + paddingX * 2)
  canvas.height = 120

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#1f2937'
  ctx.font = 'bold 80px "Microsoft YaHei", "Segoe UI", sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, paddingX, canvas.height / 2)

  const texture = new THREE.CanvasTexture(canvas)
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true

  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    })
  )
}

const formatElevationMeters = (elevationMm: number): string => {
  const m = elevationMm / 1000
  const abs = Math.abs(m)
  return `${m >= 0 ? '+' : '-'}${abs.toFixed(3)}m`
}

// ─── Classifier helpers ─────────────────────────────────────────────────────

const toLocalIdSet = (ids: number[] | Set<number> | undefined): Set<number> => {
  if (!ids) return new Set()
  return ids instanceof Set ? new Set(ids) : new Set(ids)
}

const intersectModelIdMaps = (
  base: OBC.ModelIdMap,
  filter: OBC.ModelIdMap
): OBC.ModelIdMap => {
  const result: OBC.ModelIdMap = {}
  for (const [modelId, baseIds] of Object.entries(base)) {
    const filterIds = toLocalIdSet(filter[modelId])
    if (filterIds.size === 0) continue
    const matchedIds: number[] = []
    for (const localId of toLocalIdSet(baseIds)) {
      if (filterIds.has(localId)) matchedIds.push(localId)
    }
    if (matchedIds.length > 0) result[modelId] = new Set(matchedIds)
  }
  return result
}

const isModelIdMapEmpty = (modelIdMap: OBC.ModelIdMap): boolean =>
  Object.values(modelIdMap).every((ids) => toLocalIdSet(ids).size === 0)

const cloneModelIdMap = (modelIdMap: OBC.ModelIdMap): OBC.ModelIdMap => {
  const cloned: OBC.ModelIdMap = {}
  for (const [modelId, ids] of Object.entries(modelIdMap)) {
    const idSet = toLocalIdSet(ids)
    if (idSet.size > 0) cloned[modelId] = new Set(idSet)
  }
  return cloned
}

const pickClassificationGroup = (
  classifier: OBC.Classifier | null,
  preferredName: string
): Map<string, unknown> | undefined => {
  if (!classifier?.list) return undefined
  const exact = classifier.list.get(preferredName) as Map<string, unknown> | undefined
  if (exact) return exact
  const preferredLower = preferredName.toLowerCase()
  for (const [name, group] of classifier.list.entries()) {
    if (String(name).toLowerCase() === preferredLower) {
      return group as Map<string, unknown>
    }
  }
  return undefined
}

// ─── Highlight style ───────────────────────────────────────────────────────

const HIGHLIGHT_STYLE: FRAGS.MaterialDefinition = {
  color: new THREE.Color(0x00d8ff),
  renderedFaces: FRAGS.RenderedFaces.TWO,
  opacity: 1,
  transparent: false,
  depthTest: false,
}

const EXCLUDE_FIELDS = new Set([
  'json_path', 'ifc_id', 'ifc_type', 'ifc_name', 'source_name', 'aligned_json'
])

export interface BimViewerOptions {
  /** 挂载 Three.js canvas 的 DOM 容器 */
  container: import('vue').Ref<HTMLDivElement | undefined>
  /** 外部传入的 IFC URL（直接加载模式） */
  ifcUrl?: string
  /** 外部传入的项目 ID（通过 API 查询 ifcUrl） */
  projectId?: number
}

// ─── Composable ────────────────────────────────────────────────────────────

export function useBimViewer(options: BimViewerOptions) {
  const { container, ifcUrl: externalIfcUrl } = options

  // ── State ──────────────────────────────────────────────────────────────

  const viewerReady = ref(false)
  const loading = ref(false)
  const loadingProgress = ref(0)
  const errorMessage = ref('')

  const selectedData = ref<BimSelectedData | null>(null)
  const selectedLoading = ref(false)
  const selectedError = ref('')

  const showInfoCard = ref(false)
  const infoCardPosition = ref({ x: 0, y: 0 })
  const infoCardData = ref<InfoCardData>({ type: '', fields: [] })

  const categoryGroups = ref<string[]>([])
  const levelGroups = ref<string[]>([])
  const systemGroups = ref<string[]>([])
  const activeCategories = ref<string[]>([])
  const activeLevels = ref<string[]>([])
  const activeSystems = ref<string[]>([])

  // ── Internal OBC refs ──────────────────────────────────────────────────

  let components: OBC.Components | null = null
  let world: OBC.World | null = null
  let ifcLoader: OBC.IfcLoader | null = null
  let fragments: OBC.FragmentsManager | null = null
  let classifier: OBC.Classifier | null = null
  let finder: OBC.ItemsFinder | null = null
  let hider: OBC.Hider | null = null
  let casters: OBC.Raycasters | null = null
  let worldGrid: OBC.SimpleGrid | null = null
  let elevationMarkersGroup: THREE.Group | null = null
  let currentHighlightKey: string | null = null
  let rendererCanvas: HTMLCanvasElement | null = null
  let stats: Stats | null = null

  // ── Internal Maps ──────────────────────────────────────────────────────

  const modelSystemMap = new Map<string, string>()
  const systemModelsMap = new Map<string, Set<string>>()
  let mappedModelIdMap: OBC.ModelIdMap | null = null

  // ── Computed ──────────────────────────────────────────────────────────

  const isReady = computed(() => viewerReady.value && !!ifcLoader && !!fragments && !!world)

  // ── Elevation Markers ─────────────────────────────────────────────────

  const clearElevationMarkers = () => {
    if (!world?.scene?.three || !elevationMarkersGroup) return
    world.scene.three.remove(elevationMarkersGroup)
    elevationMarkersGroup.traverse(disposeObject3D)
    elevationMarkersGroup.clear()
    elevationMarkersGroup = null
  }

  const getModelsBoundingBox = (): THREE.Box3 | null => {
    if (!fragments) return null
    const models = Array.from(fragments.list.values())
    if (models.length === 0) return null
    const box = new THREE.Box3()
    for (const model of models) box.expandByObject(model.object)
    return box.isEmpty() ? null : box
  }

  const rebuildElevationMarkers = async () => {
    clearElevationMarkers()
    if (!world?.scene?.three || !fragments || fragments.list.size === 0) return

    const box = getModelsBoundingBox()
    if (!box) return

    let floors: FloorInfo[] = []
    try {
      floors = await fetchFloorsInfo()
    } catch (err) {
      console.warn('Failed to load floor elevations:', err)
      return
    }

    const allFloors = [...floors]
    const hasLevels = levelGroups.value.length > 0
    const allLevelsSelected = !hasLevels || activeLevels.value.length === levelGroups.value.length
    if (hasLevels && activeLevels.value.length === 0) return
    if (!allLevelsSelected && activeLevels.value.length > 0) {
      const activeLevelTokens = new Set(activeLevels.value.map((n) => normalizeLevelToken(String(n || ''))))
      const activeLevelNums = new Set<number>()
      for (const levelName of activeLevels.value) {
        const n = extractLevelNumber(String(levelName || ''))
        if (n !== null && Number.isFinite(n)) activeLevelNums.add(n)
      }
      floors = floors.filter((floor) => matchesActiveLevel(floor, activeLevelTokens, activeLevelNums))
    }

    if (floors.length === 0 || allFloors.length === 0) return

    const group = new THREE.Group()
    group.name = 'ElevationMarkers'

    const floorElevations = allFloors
      .map((f) => Number(f.elevation))
      .filter((z) => Number.isFinite(z))
      .sort((a, b) => a - b)
    if (floorElevations.length === 0) return

    const minFloorElevMm = floorElevations[0] as number
    const maxFloorElevMm = floorElevations[floorElevations.length - 1] as number
    const floorRangeMm = Math.max(maxFloorElevMm - minFloorElevMm, 1)

    const resolveVerticalUnit = () => {
      const axisYRange = Math.max(box.max.y - box.min.y, 1e-6)
      const floorRangeM = floorRangeMm * 0.001
      const errMm = Math.abs(axisYRange - floorRangeMm) / Math.max(floorRangeMm, 1.0)
      const errM = Math.abs(axisYRange - floorRangeM) / Math.max(floorRangeM, 1e-6)
      return errMm <= errM ? 1.0 : 0.001
    }

    const vertical = { axis: 'y' as const, mmToModel: resolveVerticalUnit() }
    const verticalMin = box.min.y
    const verticalMax = box.max.y
    const verticalOffset = verticalMin - minFloorElevMm * vertical.mmToModel
    const toVerticalCoord = (elevationMm: number) => elevationMm * vertical.mmToModel + verticalOffset

    const unit = vertical.mmToModel
    const sideGap = 2600 * unit
    const tickHalfLength = 1100 * unit
    const textOffsetX = 260 * unit
    const triangleSize = 180 * unit
    const labelHeight = 980 * unit
    const stemX = box.min.x - sideGap
    const depthCoord = box.min.z - sideGap
    const buildingMinX = box.min.x
    const buildingMinZ = box.min.z
    const modelSpanX = Math.max(box.max.x - box.min.x, 1e-6)
    const modelSpanZ = Math.max(box.max.z - box.min.z, 1e-6)
    const minGuideLength = sideGap * 8.0
    const xGuideLength = Math.max(modelSpanX * 0.6, minGuideLength)
    const zGuideLength = Math.max(modelSpanZ * 0.6, minGuideLength)
    const lineStartX = stemX - tickHalfLength
    const lineEndX = stemX + tickHalfLength
    const visualFloorCoords = floorElevations.map(toVerticalCoord)
    const minVisualFloorCoord = visualFloorCoords[0] as number
    const maxVisualFloorCoord = visualFloorCoords[visualFloorCoords.length - 1] as number
    const stemPadding = 500 * unit
    const stemBottom = Math.min(minVisualFloorCoord, verticalMin) - stemPadding
    const stemTop = Math.max(maxVisualFloorCoord, verticalMax) + stemPadding

    const makePoint = (x: number, v: number, d: number) => new THREE.Vector3(x, v, d)

    const stemMaterial = new THREE.LineBasicMaterial({
      color: 0x1f2937, transparent: true, opacity: 0.95, depthTest: true, depthWrite: false,
    })
    const tickMaterial = new THREE.LineBasicMaterial({
      color: 0x2f3b52, transparent: true, opacity: 0.95, depthTest: true, depthWrite: false,
    })

    const seenElevation = new Set<number>()
    const visibleElevationSet = new Set<number>()

    for (const floor of floors) {
      const elevation = Number(floor.elevation)
      if (!Number.isFinite(elevation)) continue
      const roundedElevation = Math.round(elevation)
      if (seenElevation.has(roundedElevation)) continue
      seenElevation.add(roundedElevation)
      visibleElevationSet.add(roundedElevation)
      const v = toVerticalCoord(elevation)
      const tickAnchor = makePoint(stemX, v, depthCoord)

      const levelLineGeo = new THREE.BufferGeometry().setFromPoints([
        makePoint(lineStartX, v, depthCoord),
        makePoint(lineEndX, v, depthCoord),
      ])
      group.add(new THREE.Line(levelLineGeo, tickMaterial.clone()))

      const xGuideDir = Math.sign(buildingMinX - stemX) || 1
      const zGuideDir = Math.sign(buildingMinZ - depthCoord) || 1
      const xGuideEndX = stemX + xGuideDir * xGuideLength
      const zGuideEndZ = depthCoord + zGuideDir * zGuideLength
      group.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([tickAnchor, makePoint(xGuideEndX, v, depthCoord)]),
        tickMaterial.clone()
      ))
      group.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([tickAnchor, makePoint(stemX, v, zGuideEndZ)]),
        tickMaterial.clone()
      ))

      const triGeo = new THREE.BufferGeometry().setFromPoints([
        makePoint(lineStartX - triangleSize * 0.5, v, depthCoord),
        makePoint(lineStartX - triangleSize, v + triangleSize * 0.32, depthCoord),
        makePoint(lineStartX, v + triangleSize * 0.32, depthCoord),
        makePoint(lineStartX - triangleSize * 0.5, v, depthCoord),
      ])
      group.add(new THREE.Line(triGeo, tickMaterial.clone()))

      const floorLabel = (floor.idx || floor.name || 'F').trim()
      const label = `${floorLabel}  ${formatElevationMeters(elevation)}`
      const sprite = createLabelSprite(label)
      if (sprite) {
        const spriteHeight = labelHeight
        const spriteWidth = spriteHeight * 3.8
        sprite.scale.set(spriteWidth, spriteHeight, 1)
        sprite.position.copy(makePoint(
          lineStartX - triangleSize - textOffsetX - spriteWidth * 0.5,
          v,
          depthCoord
        ))
        group.add(sprite)
      }
    }

    const uniqueElevations = Array.from(
      new Set(
        allFloors
          .map((f) => Number(f.elevation))
          .filter((z) => Number.isFinite(z))
          .map((z) => Math.round(z))
      )
    ).sort((a, b) => a - b)

    if (uniqueElevations.length >= 2) {
      for (let i = 0; i < uniqueElevations.length - 1; i++) {
        const currElev = uniqueElevations[i] as number
        const nextElev = uniqueElevations[i + 1] as number
        if (!visibleElevationSet.has(currElev)) continue
        group.add(new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            makePoint(stemX, toVerticalCoord(currElev), depthCoord),
            makePoint(stemX, toVerticalCoord(nextElev), depthCoord),
          ]),
          stemMaterial.clone()
        ))
      }
    } else {
      group.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          makePoint(stemX, stemBottom, depthCoord),
          makePoint(stemX, stemTop, depthCoord),
        ]),
        stemMaterial.clone()
      ))
    }

    elevationMarkersGroup = group
    world.scene.three.add(group)
    fragments.core.update(true)
  }

  // ── Model lifecycle ────────────────────────────────────────────────────

  const deleteAllModels = () => {
    clearElevationMarkers()
    if (!fragments) return
    for (const [modelId] of fragments.list) {
      fragments.core.disposeModel(modelId)
    }
  }

  const ensureModelVisible = async () => {
    if (!fragments || !world || !world.camera.controls) return

    await hider?.set(true)

    const models = Array.from(fragments.list.values())
    if (models.length === 0) return

    const box = new THREE.Box3()
    for (const model of models) box.expandByObject(model.object)

    if (box.isEmpty()) {
      updateCameraClipping(world.camera.three as THREE.PerspectiveCamera | THREE.OrthographicCamera, 2000, false)
      await world.camera.controls.setLookAt(50, 50, 50, 0, 0, 0, false)
      fragments.core.update(true)
      return
    }

    if (worldGrid?.three) {
      worldGrid.three.position.y = box.min.y
      worldGrid.three.updateMatrixWorld(true)
    }

    const center = box.getCenter(new THREE.Vector3())
    const sizeVec = box.getSize(new THREE.Vector3())
    const extent = Math.max(sizeVec.x, sizeVec.y, sizeVec.z)
    const maxAbsCoord = Math.max(
      Math.abs(box.min.x), Math.abs(box.min.y), Math.abs(box.min.z),
      Math.abs(box.max.x), Math.abs(box.max.y), Math.abs(box.max.z)
    )
    const isLargeCoords = maxAbsCoord > LARGE_COORD_THRESHOLD_MM
    const distance = Math.max(extent * (isLargeCoords ? 2.4 : 1.8), 2000)
    const cam = world.camera.three as THREE.PerspectiveCamera | THREE.OrthographicCamera
    updateCameraClipping(cam, distance, isLargeCoords)
    await world.camera.controls.setLookAt(
      center.x + distance, center.y + distance, center.z + distance,
      center.x, center.y, center.z, false
    )

    if (isLargeCoords) {
      updateCameraClipping(cam, distance * 1.2, true)
      await world.camera.controls.setLookAt(
        center.x + distance * 1.05, center.y + distance * 1.05, center.z + distance * 1.05,
        center.x, center.y, center.z, false
      )
    }

    fragments.core.update(true)
  }

  // ── IFC Loading ───────────────────────────────────────────────────────

  const loadIFCBuffer = async (buffer: Uint8Array, sourceName: string) => {
    if (!ifcLoader || !fragments) return

    await ifcLoader.load(buffer, false, sourceName, {
      processData: {
        progressCallback: (progress) => {
          loadingProgress.value = Math.round(progress * 100)
        },
      },
    })

    await ensureModelVisible()
    resetClassifier()
    await buildClassifier()
    await loadSystemMapping()
    await rebuildElevationMarkers()
    console.log('IFC loaded:', { sourceName, bytes: buffer.byteLength, modelCount: fragments.list.size })
  }

  const loadIFCFromUrl = async (url: string) => {
    if (!isReady.value) return
    loading.value = true
    loadingProgress.value = 0
    errorMessage.value = ''

    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`Failed to fetch IFC: ${response.status} ${response.statusText}`)
      const blob = await response.blob()
      const fileName = url.split('/').pop() || 'model.ifc'
      await loadIFCBuffer(new Uint8Array(await blob.arrayBuffer()), fileName)
    } catch (error) {
      console.error('IFC load from URL failed:', error)
      errorMessage.value = `Failed to load IFC: ${(error as Error).message}`
    } finally {
      loading.value = false
    }
  }

  const reloadIFC = async () => {
    if (!isReady.value) return
    loading.value = true
    loadingProgress.value = 0

    try {
      deleteAllModels()
      const buffer = await reloadIfcFile()
      await loadIFCBuffer(buffer, 'test_3D.ifc')
    } catch (error) {
      console.error('IFC reload failed:', error)
      errorMessage.value = `Failed to reload IFC: ${(error as Error).message}`
    } finally {
      loading.value = false
    }
  }

  // ── Classification ────────────────────────────────────────────────────

  const resetClassifier = () => {
    if (!classifier) return
    if (classifier.list) classifier.list.clear()
    categoryGroups.value = []
    levelGroups.value = []
    systemGroups.value = []
    activeCategories.value = []
    activeLevels.value = []
    activeSystems.value = []
  }

  const buildClassifier = async () => {
    if (!classifier || !finder) return
    await classifier.byCategory()
    await classifier.byIfcBuildingStorey({ classificationName: 'Levels' })
    const categories = pickClassificationGroup(classifier, 'Categories')
    const levels = pickClassificationGroup(classifier, 'Levels')
    categoryGroups.value = categories ? Array.from(categories.keys()).sort() : []
    levelGroups.value = levels ? Array.from(levels.keys()).sort() : []
    activeCategories.value = [...categoryGroups.value]
    activeLevels.value = [...levelGroups.value]
    await applyClassifierFilter()
  }

  const loadSystemMapping = async () => {
    modelSystemMap.clear()
    systemModelsMap.clear()
    mappedModelIdMap = null

    const systemsFromJson = await fetchSystems()
    const mappings: IfcMappingItem[] = await fetchIfcMapping()

    const uniqueSystems = new Set<string>()
    const mappedGuidsSet = new Set<string>()

    for (const item of mappings) {
      const ifc_id = typeof item.ifc_id === 'string' ? item.ifc_id.trim() : ''
      const system_name = String(item.source_name || item.system_name || item.system || '').trim()
      if (ifc_id) mappedGuidsSet.add(ifc_id)
      if (system_name) {
        modelSystemMap.set(ifc_id, system_name)
        if (!isCategoryOnlySystem(system_name)) uniqueSystems.add(system_name)
      }
    }

    const mappedGuids = Array.from(mappedGuidsSet)
    if (mappedGuids.length > 0 && fragments) {
      mappedModelIdMap = await fragments.guidsToModelIdMap(mappedGuids)
    }

    const mergedSystems = new Set<string>([
      ...systemsFromJson.filter((name) => !isCategoryOnlySystem(name)),
      ...Array.from(uniqueSystems),
    ])
    systemGroups.value = Array.from(mergedSystems).sort()
    activeSystems.value = [...systemGroups.value]
    await applyClassifierFilter()
  }

  const applyClassifierFilter = async () => {
    if (!classifier || !hider || !fragments) return
    if (
      categoryGroups.value.length === 0 &&
      levelGroups.value.length === 0 &&
      systemGroups.value.length === 0 &&
      (!mappedModelIdMap || Object.keys(mappedModelIdMap).length === 0)
    ) return

    const hasCategories = categoryGroups.value.length > 0
    const hasLevels = levelGroups.value.length > 0
    const hasSystems = systemGroups.value.length > 0
    const allCategoriesSelected = !hasCategories || activeCategories.value.length === categoryGroups.value.length
    const allLevelsSelected = !hasLevels || activeLevels.value.length === levelGroups.value.length
    const allSystemsSelected = !hasSystems || activeSystems.value.length === systemGroups.value.length
    const noneCategoriesSelected = hasCategories && activeCategories.value.length === 0
    const noneLevelsSelected = hasLevels && activeLevels.value.length === 0
    const noneSystemsSelected = hasSystems && activeSystems.value.length === 0

    if (noneCategoriesSelected || noneLevelsSelected || noneSystemsSelected) {
      await hider.set(false)
      fragments.core.update(true)
      return
    }

    if (allCategoriesSelected && allLevelsSelected && allSystemsSelected) {
      if (mappedModelIdMap && !isModelIdMapEmpty(mappedModelIdMap)) {
        await hider.set(false)
        await hider.set(true, mappedModelIdMap)
      } else {
        await hider.set(true)
      }
      fragments.core.update(true)
      return
    }

    const query: Record<string, string[]> = {}
    if (!allCategoriesSelected && activeCategories.value.length > 0) query.Categories = activeCategories.value
    if (!allLevelsSelected && activeLevels.value.length > 0) query.Levels = activeLevels.value

    let modelIdMap: OBC.ModelIdMap
    if (Object.keys(query).length === 0) {
      modelIdMap = mappedModelIdMap && !isModelIdMapEmpty(mappedModelIdMap)
        ? cloneModelIdMap(mappedModelIdMap)
        : await classifier.find({})
    } else {
      modelIdMap = await classifier.find(query)
    }

    if (mappedModelIdMap && Object.keys(mappedModelIdMap).length > 0) {
      modelIdMap = intersectModelIdMaps(modelIdMap, mappedModelIdMap)
    }

    if (!allSystemsSelected && activeSystems.value.length > 0 && modelSystemMap.size > 0) {
      const activeNormalized = new Set(activeSystems.value.map(normalizeSystemName))
      const visibleGuids = Array.from(modelSystemMap.entries())
        .filter(([, system]) => {
          if (isCategoryOnlySystem(system)) return true
          return activeNormalized.has(normalizeSystemName(system))
        })
        .map(([guid]) => guid)
      if (visibleGuids.length > 0) {
        const systemModelIdMap = await fragments.guidsToModelIdMap(visibleGuids)
        modelIdMap = intersectModelIdMaps(modelIdMap, systemModelIdMap)
      }
    }

    if (isModelIdMapEmpty(modelIdMap)) {
      await hider.set(false)
      fragments.core.update(true)
      return
    }

    await hider.set(false)
    await hider.set(true, modelIdMap)
    fragments.core.update(true)
  }

  const toggleAllClasses = () => {
    const hasCategories = categoryGroups.value.length > 0
    const hasLevels = levelGroups.value.length > 0
    const hasSystems = systemGroups.value.length > 0
    const allSelected =
      (!hasCategories || activeCategories.value.length === categoryGroups.value.length) &&
      (!hasLevels || activeLevels.value.length === levelGroups.value.length) &&
      (!hasSystems || activeSystems.value.length === systemGroups.value.length)

    if (allSelected) {
      if (hasCategories) activeCategories.value = []
      if (hasLevels) activeLevels.value = []
      if (hasSystems) activeSystems.value = []
    } else {
      if (hasCategories) activeCategories.value = [...categoryGroups.value]
      if (hasLevels) activeLevels.value = [...levelGroups.value]
      if (hasSystems) activeSystems.value = [...systemGroups.value]
    }
  }

  // Auto-apply filter when selection changes
  watch(
    [activeCategories, activeSystems],
    async () => {
      await applyClassifierFilter()
    },
    { deep: true }
  )

  watch(
    activeLevels,
    async () => {
      await applyClassifierFilter()
      await rebuildElevationMarkers()
    },
    { deep: true }
  )

  // ── Selection ──────────────────────────────────────────────────────────

  const beginHighlight = async (modelIdMap: OBC.ModelIdMap, highlightKey: string) => {
    if (!fragments) return
    if (currentHighlightKey === highlightKey) {
      await fragments.resetHighlight()
      currentHighlightKey = null
      fragments.core.update(true)
      return
    }
    currentHighlightKey = highlightKey
    await fragments.resetHighlight()
    await fragments.highlight(HIGHLIGHT_STYLE, modelIdMap)
    fragments.core.update(true)
  }

  const extractInfoFromData = (data: BimSelectedData | null): InfoCardData | undefined => {
    if (!data) return undefined
    const type = data.source_name || data.ifc_type || ''
    const fields: Array<{ label: string; value: string }> = []
    const obj = data.data
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      for (const [key, value] of Object.entries(obj)) {
        if (key === 'idx' || key === '分支') continue
        if (EXCLUDE_FIELDS.has(key)) continue
        if (value === '' || value === null || value === undefined) continue
        const displayValue = typeof value === 'object' ? JSON.stringify(value) : String(value)
        fields.push({ label: key, value: displayValue })
      }
    }
    return { type, fields }
  }

  const updateInfoCard = (hit: THREE.Vector3, data: BimSelectedData | null) => {
    if (!container.value || !world) return
    if (!data) return
    const vector = hit.clone()
    vector.project(world.camera.three as THREE.Camera)
    const x = (vector.x * 0.5 + 0.5) * container.value.clientWidth
    const y = (-(vector.y * 0.5) + 0.5) * container.value.clientHeight
    infoCardPosition.value = { x: x + 20, y: y - 20 }
    const extracted = extractInfoFromData(data)
    if (extracted) infoCardData.value = extracted
    showInfoCard.value = true
  }

  const handleCanvasClick = async () => {
    if (!casters || !world || !fragments) return

    const raycaster = casters.get(world)
    const hit = await raycaster.castRay()
    if (!hit) {
      showInfoCard.value = false
      return
    }

    if ('localId' in hit && 'fragments' in hit && hit.fragments) {
      const fragHit = hit as FRAGS.RaycastResult
      const modelIdMap: OBC.ModelIdMap = {
        [fragHit.fragments.modelId]: new Set([fragHit.localId]),
      }
      const highlightKey = `${fragHit.fragments.modelId}-${fragHit.localId}`
      await beginHighlight(modelIdMap, highlightKey)

      if (hit.point) {
        showInfoCard.value = true
        const vector = hit.point.clone()
        vector.project(world.camera.three as THREE.Camera)
        infoCardPosition.value = {
          x: (vector.x * 0.5 + 0.5) * (container.value?.clientWidth || 0) + 20,
          y: (-(vector.y * 0.5) + 0.5) * (container.value?.clientHeight || 0) - 20,
        }
      }

      selectedLoading.value = true
      selectedError.value = ''

      try {
        const guids = await fragments.modelIdMapToGuids(modelIdMap)
        if (!guids.length) throw new Error('No GUID found for selected IFC item.')
        const data = await fetchIfcSelect(guids[0])
        selectedData.value = data
        if (hit.point) updateInfoCard(hit.point, data)
      } catch (e) {
        selectedError.value = (e as Error).message
        selectedData.value = null
      } finally {
        selectedLoading.value = false
      }
    }
  }

  // ── Viewer Init ───────────────────────────────────────────────────────

  const initViewer = async () => {
    if (!container.value) return

    try {
      components = new OBC.Components()
      const worlds = components.get(OBC.Worlds)
      const createdWorld = worlds.create<OBC.SimpleScene, OBC.SimpleCamera, OBC.SimpleRenderer>()
      createdWorld.scene = new OBC.SimpleScene(components)
      createdWorld.renderer = new OBC.SimpleRenderer(components, container.value)
      createdWorld.camera = new OBC.SimpleCamera(components)
      world = createdWorld

      components.init()
      ;(world.scene as OBC.SimpleScene).setup()
      ;(world.scene.three as THREE.Scene).background = new THREE.Color(0x111111)
      if (world.camera.controls) {
        await world.camera.controls.setLookAt(50, 50, 50, 0, 0, 0)
      }

      const grids = components.get(OBC.Grids)
      worldGrid = grids.create(world)

      fragments = components.get(OBC.FragmentsManager)
      fragments.init('/worker.mjs')
      classifier = components.get(OBC.Classifier)
      finder = components.get(OBC.ItemsFinder)
      hider = components.get(OBC.Hider)
      casters = components.get(OBC.Raycasters)
      ifcLoader = components.get(OBC.IfcLoader)
      await ifcLoader.setup({
        autoSetWasm: false,
        wasm: { path: '/', absolute: true },
      })

      if (world.camera.controls) {
        world.camera.controls.addEventListener('rest', () => {
          fragments?.core.update(true)
        })
      }

      fragments.list.onItemSet.add(({ value: model }) => {
        if (world?.camera.three) {
          model.useCamera(world.camera.three as THREE.PerspectiveCamera | THREE.OrthographicCamera)
        }
        world?.scene.three.add(model.object)
        fragments?.core.update(true)
      })

      const renderer = world.renderer as OBC.SimpleRenderer
      rendererCanvas = renderer.three.domElement
      rendererCanvas.addEventListener('click', handleCanvasClick)

      // Stats overlay
      stats = new Stats()
      stats.showPanel(0)
      stats.dom.style.position = 'absolute'
      stats.dom.style.left = '0px'
      stats.dom.style.top = '0px'
      stats.dom.style.zIndex = '100'
      container.value?.appendChild(stats.dom)
      if (world.renderer) {
        world.renderer.onBeforeUpdate.add(() => stats?.begin())
        world.renderer.onAfterUpdate.add(() => stats?.end())
      }

      viewerReady.value = true
      errorMessage.value = ''
      console.log('BimViewer init success')
    } catch (error) {
      viewerReady.value = false
      console.error('BimViewer init failed:', error)
      errorMessage.value = `Viewer init failed: ${(error as Error).message}`
    }
  }

  // ── Lifecycle ─────────────────────────────────────────────────────────

  onBeforeUnmount(() => {
    clearElevationMarkers()
    if (rendererCanvas) rendererCanvas.removeEventListener('click', handleCanvasClick)
    if (stats?.dom?.parentElement) {
      stats.dom.parentElement.removeChild(stats.dom)
    }
    components?.dispose()
  })

  // Auto-load IFC when viewer is ready and URL is provided
  watchEffect(async () => {
    if (isReady.value && ifcLoader && fragments) {
      const url = externalIfcUrl
      if (url) await loadIFCFromUrl(url)
    }
  })

  const worldRef = computed(() => world)

  return {
    // Refs
    container,
    worldRef,

    // State
    viewerReady,
    loading,
    loadingProgress,
    errorMessage,
    selectedData,
    selectedLoading,
    selectedError,
    showInfoCard,
    infoCardPosition,
    infoCardData,
    categoryGroups,
    levelGroups,
    systemGroups,
    activeCategories,
    activeLevels,
    activeSystems,

    // Methods
    initViewer,
    reloadIFC,
    buildClassifier,
    toggleAllClasses,
    handleCanvasClick,
    isReady,
  }
}
