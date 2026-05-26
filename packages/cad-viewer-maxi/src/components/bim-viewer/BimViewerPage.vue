<script setup lang="ts">
import * as OBC from '@thatopen/components'
import * as FRAGS from '@thatopen/fragments'
import Stats from 'stats.js'
import * as THREE from 'three'
import { onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue'

import JsonTree from './JsonTree.vue'

const IFC_API_BASE = '/ifc-api'

const emit = defineEmits<{
  back: []
}>()

const props = defineProps<{
  /** Project ID used to fetch ifcUrl from the API */
  projectId?: number | null
  /** Direct IFC URL to load (overrides projectId lookup) */
  ifcUrl?: string | null
}>()

const container = ref<HTMLDivElement>()
const loading = ref(false)
const loadingProgress = ref(0)
const errorMessage = ref('')
const viewerReady = ref(false)

const selectedData = ref<BimSelectedData | null>(null)
const selectedLoading = ref(false)
const selectedError = ref('')

const showInfoCard = ref(false)
const infoCardPosition = ref({ x: 0, y: 0 })
const infoCardData = ref<{ type: string; fields: Array<{ label: string; value: string }> }>({
  type: '',
  fields: []
})

type PatchOp =
  | { op: 'replace'; path: string; value: unknown }
  | { op: 'remove'; path: string }
  | { op: 'add'; path: string; value: unknown }

const pendingPatches = ref<PatchOp[]>([])
const pendingIfcChanges = ref<Array<{ ifc_id: string; field: string; value: unknown }>>([])
const categoryGroups = ref<string[]>([])
const levelGroups = ref<string[]>([])
const systemGroups = ref<string[]>([])
const activeCategories = ref<string[]>([])
const activeLevels = ref<string[]>([])
const activeSystems = ref<string[]>([])

const modelSystemMap = new Map<string, string>()
const systemModelsMap = new Map<string, Set<string>>()
let mappedModelIdMap: OBC.ModelIdMap | null = null

const normalizeSystemName = (name: string) => name.replace(/\s+/g, '').trim()
const isCategoryOnlySystem = (name: string) => {
  const normalized = normalizeSystemName(name).toLowerCase()
  return normalized === '建筑系统' || normalized === 'architectural'
}
const normalizeLevelToken = (name: string) => name.replace(/\s+/g, '').toUpperCase()
const chineseNumeralToInt = (text: string) => {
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
const extractLevelNumber = (name: string) => {
  const normalized = normalizeLevelToken(name)
  const match = normalized.match(/-?\d+/)
  return match ? Number(match[0]) : null
}
const buildFloorAliases = (floor: FloorInfo) => {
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
) => {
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

let components: OBC.Components | null = null
let world: OBC.World | null = null
let ifcLoader: OBC.IfcLoader | null = null
let fragments: OBC.FragmentsManager | null = null
let classifier: OBC.Classifier | null = null
let finder: OBC.ItemsFinder | null = null
let hider: OBC.Hider | null = null
let stats: Stats | null = null
let casters: OBC.Raycasters | null = null
let rendererCanvas: HTMLCanvasElement | null = null
let currentHighlightKey: string | null = null
const LARGE_COORD_THRESHOLD_MM = 1_000_000
let elevationMarkersGroup: THREE.Group | null = null
let worldGrid: OBC.SimpleGrid | null = null

type FloorInfo = {
  idx?: string
  name?: string
  elevation?: number | null
  layer_height?: number | null
  system?: string
}

/** BIM 构件选中后的完整数据 */
export interface BimSelectedData {
  ifc_id: string
  ifc_type?: string
  source_name?: string
  json_path?: string
  data?: Record<string, unknown>
}

const updateCameraClipping = (distance: number, isLargeCoords: boolean) => {
  const camera = world?.camera?.three as
    | THREE.PerspectiveCamera
    | THREE.OrthographicCamera
    | undefined
  if (!camera) return

  const safeDistance = Math.max(distance, 1000)
  const baseNear = Math.max(0.1, safeDistance / 100000)
  const baseFar = safeDistance * (isLargeCoords ? 6 : 3)
  camera.near = Math.max(baseNear, 0.1)
  camera.far = Math.max(baseFar, camera.near + 1000)
  camera.updateProjectionMatrix()
}

const parseBackendError = async (response: Response) => {
  const text = await response.text()
  try {
    const parsed = JSON.parse(text) as { detail?: string }
    if (parsed.detail) return parsed.detail
  } catch {
    // keep plain text
  }
  return text || `${response.status} ${response.statusText}`
}

const disposeObject3D = (obj: THREE.Object3D) => {
  const maybeMesh = obj as THREE.Mesh
  const geometry = maybeMesh.geometry as THREE.BufferGeometry | undefined
  if (geometry?.dispose) geometry.dispose()

  const material = maybeMesh.material as
    | THREE.Material
    | THREE.Material[]
    | THREE.SpriteMaterial
    | undefined
  if (Array.isArray(material)) {
    material.forEach((m) => m?.dispose?.())
  } else {
    material?.dispose?.()
  }

  const maybeSpriteMaterial = (obj as THREE.Sprite).material as THREE.SpriteMaterial | undefined
  const map = maybeSpriteMaterial?.map
  if (map) map.dispose()
}

const clearElevationMarkers = () => {
  if (!world?.scene?.three || !elevationMarkersGroup) return
  world.scene.three.remove(elevationMarkersGroup)
  elevationMarkersGroup.traverse(disposeObject3D)
  elevationMarkersGroup.clear()
  elevationMarkersGroup = null
}

const getModelsBoundingBox = () => {
  if (!fragments) return null
  const models = Array.from(fragments.list.values())
  if (models.length === 0) return null
  const box = new THREE.Box3()
  for (const model of models) {
    box.expandByObject(model.object)
  }
  return box.isEmpty() ? null : box
}

const createLabelSprite = (text: string) => {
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

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  })
  const sprite = new THREE.Sprite(material)
  return sprite
}

const formatElevationMeters = (elevationMm: number) => {
  const m = elevationMm / 1000
  const abs = Math.abs(m)
  const text = abs.toFixed(3)
  return `${m >= 0 ? '+' : '-'}${text}m`
}

const fetchFloorsInfo = async () => {
  const response = await fetch(`${IFC_API_BASE}/floors-info`)
  if (!response.ok) throw new Error(await parseBackendError(response))
  const payload = (await response.json()) as { floors?: FloorInfo[] }
  const floors = Array.isArray(payload.floors) ? payload.floors : []
  return floors
    .filter((item) => typeof item?.elevation === 'number' && Number.isFinite(item.elevation))
    .sort((a, b) => Number(a.elevation) - Number(b.elevation))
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
    const activeLevelTokens = new Set(activeLevels.value.map((name) => normalizeLevelToken(String(name || ''))))
    const activeLevelNums = new Set<number>()
    for (const levelName of activeLevels.value) {
      const n = extractLevelNumber(String(levelName || ''))
      if (n !== null && Number.isFinite(n)) activeLevelNums.add(n)
    }
    floors = floors.filter((floor) => matchesActiveLevel(floor, activeLevelTokens, activeLevelNums))
  }

  if (floors.length === 0) return
  if (allFloors.length === 0) return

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
    color: 0x1f2937,
    transparent: true,
    opacity: 0.95,
    depthTest: true,
    depthWrite: false,
  })
  const tickMaterial = new THREE.LineBasicMaterial({
    color: 0x2f3b52,
    transparent: true,
    opacity: 0.95,
    depthTest: true,
    depthWrite: false,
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

    const levelLineGeometry = new THREE.BufferGeometry().setFromPoints([
      makePoint(lineStartX, v, depthCoord),
      makePoint(lineEndX, v, depthCoord),
    ])
    const levelLine = new THREE.Line(levelLineGeometry, tickMaterial.clone())
    group.add(levelLine)

    const xGuideDir = Math.sign(buildingMinX - stemX) || 1
    const zGuideDir = Math.sign(buildingMinZ - depthCoord) || 1
    const xGuideEndX = stemX + xGuideDir * xGuideLength
    const zGuideEndZ = depthCoord + zGuideDir * zGuideLength
    const xGuideGeometry = new THREE.BufferGeometry().setFromPoints([
      tickAnchor,
      makePoint(xGuideEndX, v, depthCoord),
    ])
    group.add(new THREE.Line(xGuideGeometry, tickMaterial.clone()))
    const yGuideGeometry = new THREE.BufferGeometry().setFromPoints([
      tickAnchor,
      makePoint(stemX, v, zGuideEndZ),
    ])
    group.add(new THREE.Line(yGuideGeometry, tickMaterial.clone()))

    const triGeometry = new THREE.BufferGeometry().setFromPoints([
      makePoint(lineStartX - triangleSize * 0.5, v, depthCoord),
      makePoint(lineStartX - triangleSize, v + triangleSize * 0.32, depthCoord),
      makePoint(lineStartX, v + triangleSize * 0.32, depthCoord),
      makePoint(lineStartX - triangleSize * 0.5, v, depthCoord),
    ])
    const tri = new THREE.Line(triGeometry, tickMaterial.clone())
    group.add(tri)

    const floorLabel = (floor.idx || floor.name || 'F').trim()
    const label = `${floorLabel}  ${formatElevationMeters(elevation)}`
    const sprite = createLabelSprite(label)
    if (sprite) {
      const spriteHeight = labelHeight
      const spriteWidth = spriteHeight * 3.8
      sprite.scale.set(spriteWidth, spriteHeight, 1)
      const labelPos = makePoint(
        lineStartX - triangleSize - textOffsetX - spriteWidth * 0.5,
        v,
        depthCoord
      )
      sprite.position.copy(labelPos)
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
      const currentElev = uniqueElevations[i] as number
      const nextElev = uniqueElevations[i + 1] as number
      if (!visibleElevationSet.has(currentElev)) continue
      const segGeometry = new THREE.BufferGeometry().setFromPoints([
        makePoint(stemX, toVerticalCoord(currentElev), depthCoord),
        makePoint(stemX, toVerticalCoord(nextElev), depthCoord),
      ])
      group.add(new THREE.Line(segGeometry, stemMaterial.clone()))
    }
  } else {
    const stemGeometry = new THREE.BufferGeometry().setFromPoints([
      makePoint(stemX, stemBottom, depthCoord),
      makePoint(stemX, stemTop, depthCoord),
    ])
    group.add(new THREE.Line(stemGeometry, stemMaterial.clone()))
  }

  console.log('elevation marker mapping', {
    verticalAxis: vertical.axis,
    mmToModel: vertical.mmToModel,
    floorRangeMm,
    verticalMin,
    verticalMax,
    verticalOffset,
    floors: floors.map((f) => ({ idx: f.idx || f.name, elevation: f.elevation })),
  })

  elevationMarkersGroup = group
  world.scene.three.add(group)
  fragments.core.update(true)
}

const ensureViewerReady = () => {
  if (viewerReady.value && ifcLoader && fragments && world) return true
  errorMessage.value = 'Viewer not initialized yet.'
  return false
}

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
  for (const model of models) {
    box.expandByObject(model.object)
  }

  if (box.isEmpty()) {
    updateCameraClipping(2000, false)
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
    Math.abs(box.min.x),
    Math.abs(box.min.y),
    Math.abs(box.min.z),
    Math.abs(box.max.x),
    Math.abs(box.max.y),
    Math.abs(box.max.z)
  )
  const isLargeCoords = maxAbsCoord > LARGE_COORD_THRESHOLD_MM
  const distance = Math.max(extent * (isLargeCoords ? 2.4 : 1.8), 2000)
  updateCameraClipping(distance, isLargeCoords)
  await world.camera.controls.setLookAt(
    center.x + distance,
    center.y + distance,
    center.z + distance,
    center.x,
    center.y,
    center.z,
    false
  )

  if (isLargeCoords) {
    updateCameraClipping(distance * 1.2, true)
    await world.camera.controls.setLookAt(
      center.x + distance * 1.05,
      center.y + distance * 1.05,
      center.z + distance * 1.05,
      center.x,
      center.y,
      center.z,
      false
    )
    console.warn('Large coordinate mode enabled', {
      threshold: LARGE_COORD_THRESHOLD_MM,
      maxAbsCoord,
    })
  }

  const camera = world.camera.three as THREE.PerspectiveCamera | THREE.OrthographicCamera
  console.log('viewer fit', {
    bboxMin: { x: box.min.x, y: box.min.y, z: box.min.z },
    bboxMax: { x: box.max.x, y: box.max.y, z: box.max.z },
    cameraNear: camera.near,
    cameraFar: camera.far,
    lookAtDistance: distance,
    modelCount: fragments.list.size,
    largeCoords: isLargeCoords,
  })
  fragments.core.update(true)
}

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
  console.log('IFC loaded:', {
    sourceName,
    bytes: buffer.byteLength,
    modelCount: fragments.list.size,
  })
}

const loadSystemMapping = async () => {
  modelSystemMap.clear()
  systemModelsMap.clear()
  mappedModelIdMap = null

  let systemsFromJson: string[] = []
  try {
    const systemsRes = await fetch(`${IFC_API_BASE}/json/systems`)
    if (systemsRes.ok) {
      const data = await systemsRes.json()
      systemsFromJson = data.systems || []
    }
  } catch (e) {
    console.warn('Failed to load systems:', e)
  }

  const uniqueSystems = new Set<string>()
  try {
    const res = await fetch(`${IFC_API_BASE}/ifc/mapping`)
    if (res.ok) {
      const mappings = await res.json()
      const mappedGuidsSet = new Set<string>()
      for (const item of mappings) {
        const ifc_id = typeof item.ifc_id === 'string' ? item.ifc_id.trim() : ''
        const system_name = String(item.source_name || item.system_name || item.system || '').trim()
        if (ifc_id) mappedGuidsSet.add(ifc_id)
        if (system_name) {
          modelSystemMap.set(ifc_id, system_name)
          if (!isCategoryOnlySystem(system_name)) {
            uniqueSystems.add(system_name)
          }
        }
      }
      const mappedGuids = Array.from(mappedGuidsSet)
      if (mappedGuids.length > 0 && fragments) {
        mappedModelIdMap = await fragments.guidsToModelIdMap(mappedGuids)
      }
    }
  } catch (e) {
    console.warn('Failed to load mapping:', e)
  }

  const mergedSystems = new Set<string>([
    ...systemsFromJson.filter((name: string) => !isCategoryOnlySystem(name)),
    ...Array.from(uniqueSystems),
  ])
  systemGroups.value = Array.from(mergedSystems).sort()
  activeSystems.value = [...systemGroups.value]
  await applyClassifierFilter()
  console.log('System mapping loaded:', { total: modelSystemMap.size, systems: systemGroups.value })
}

const initViewer = async () => {
  if (!container.value) return

  try {
    components = new OBC.Components()

    const worlds = components.get(OBC.Worlds)
    const createdWorld = worlds.create<
      OBC.SimpleScene,
      OBC.SimpleCamera,
      OBC.SimpleRenderer
    >()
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
      wasm: {
        path: '/',
        absolute: true,
      },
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

    stats = new Stats()
    stats.showPanel(0)
    stats.dom.style.position = 'absolute'
    stats.dom.style.left = '0px'
    stats.dom.style.top = '0px'
    stats.dom.style.zIndex = '100'
    container.value.appendChild(stats.dom)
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

const loadIFCFromUrl = async (url: string) => {
  if (!ensureViewerReady()) return
  loading.value = true
  loadingProgress.value = 0
  errorMessage.value = ''

  try {
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`Failed to fetch IFC: ${response.status} ${response.statusText}`)
    }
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
  if (!ensureViewerReady()) return

  loading.value = true
  loadingProgress.value = 0
  try {
    deleteAllModels()
    const res = await fetch(`${IFC_API_BASE}/ifc-file?ts=${Date.now()}`)
    if (!res.ok) {
      throw new Error(await parseBackendError(res))
    }
    const blob = await res.blob()
    await loadIFCBuffer(new Uint8Array(await blob.arrayBuffer()), 'test_3D.ifc')
  } catch (error) {
    console.error('IFC reload failed:', error)
    errorMessage.value = `Failed to reload IFC: ${(error as Error).message}`
  } finally {
    loading.value = false
  }
}

const resetClassifier = () => {
  if (!classifier) return
  if (classifier.list) {
    classifier.list.clear()
  }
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
  const categories = pickClassificationGroup('Categories')
  const levels = pickClassificationGroup('Levels')
  categoryGroups.value = categories ? Array.from(categories.keys()).sort() : []
  levelGroups.value = levels ? Array.from(levels.keys()).sort() : []
  activeCategories.value = [...categoryGroups.value]
  activeLevels.value = [...levelGroups.value]
  await applyClassifierFilter()
}

const toLocalIdSet = (ids: number[] | Set<number> | undefined) => {
  if (!ids) return new Set<number>()
  return ids instanceof Set ? new Set(ids) : new Set(ids)
}

const intersectModelIdMaps = (base: OBC.ModelIdMap, filter: OBC.ModelIdMap): OBC.ModelIdMap => {
  const result: OBC.ModelIdMap = {}

  for (const [modelId, baseIds] of Object.entries(base)) {
    const filterIds = toLocalIdSet(filter[modelId])
    if (filterIds.size === 0) continue

    const matchedIds: number[] = []
    for (const localId of toLocalIdSet(baseIds)) {
      if (filterIds.has(localId)) matchedIds.push(localId)
    }

    if (matchedIds.length > 0) {
      result[modelId] = new Set(matchedIds)
    }
  }

  return result
}

const isModelIdMapEmpty = (modelIdMap: OBC.ModelIdMap) => {
  return Object.values(modelIdMap).every((ids) => toLocalIdSet(ids).size === 0)
}

const cloneModelIdMap = (modelIdMap: OBC.ModelIdMap): OBC.ModelIdMap => {
  const cloned: OBC.ModelIdMap = {}
  for (const [modelId, ids] of Object.entries(modelIdMap)) {
    const idSet = toLocalIdSet(ids)
    if (idSet.size > 0) cloned[modelId] = new Set(idSet)
  }
  return cloned
}

const pickClassificationGroup = (preferredName: string): Map<string, unknown> | undefined => {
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
      fragments.core.update(true)
      return
    }
    await hider.set(true)
    fragments.core.update(true)
    return
  }

  const query: Record<string, string[]> = {}
  if (!allCategoriesSelected && activeCategories.value.length > 0) {
    query.Categories = activeCategories.value
  }
  if (!allLevelsSelected && activeLevels.value.length > 0) {
    query.Levels = activeLevels.value
  }

  let modelIdMap: OBC.ModelIdMap
  if (Object.keys(query).length === 0) {
    if (mappedModelIdMap && !isModelIdMapEmpty(mappedModelIdMap)) {
      modelIdMap = cloneModelIdMap(mappedModelIdMap)
    } else {
      modelIdMap = await classifier.find({})
    }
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
    } else {
      console.warn('No GUIDs matched selected systems, skip system filter', {
        activeSystems: activeSystems.value,
        mappedSystems: Array.from(new Set(Array.from(modelSystemMap.values()))),
      })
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

const highlightStyle: FRAGS.MaterialDefinition = {
  color: new THREE.Color(0x00d8ff),
  renderedFaces: FRAGS.RenderedFaces.TWO,
  opacity: 1,
  transparent: false,
  depthTest: false,
}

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
  await fragments.highlight(highlightStyle, modelIdMap)
  fragments.core.update(true)
}

const EXCLUDE_FIELDS = new Set([
  'json_path', 'ifc_id', 'ifc_type', 'ifc_name', 'source_name', 'aligned_json'
])

const extractInfoFromData = (data: BimSelectedData | null) => {
  if (!data) return undefined

  const type = data.source_name || data.ifc_type || ''
  const fields: Array<{ label: string; value: string }> = []

  const obj = data.data
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    for (const [key, value] of Object.entries(obj)) {
      if (key === 'idx' || key === '分支') continue
      if (EXCLUDE_FIELDS.has(key)) continue
      if (value === '' || value === null || value === undefined) continue
      let displayValue: string
      if (typeof value === 'object') {
        displayValue = JSON.stringify(value)
      } else {
        displayValue = String(value)
      }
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
  if (extracted) {
    infoCardData.value = extracted
  }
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
      const x = (vector.x * 0.5 + 0.5) * (container.value?.clientWidth || 0)
      const y = (-(vector.y * 0.5) + 0.5) * (container.value?.clientHeight || 0)
      infoCardPosition.value = { x: x + 20, y: y - 20 }
    }

    selectedLoading.value = true
    selectedError.value = ''

    try {
      const guids = await fragments.modelIdMapToGuids(modelIdMap)
      if (!guids.length) throw new Error('No GUID found for selected IFC item.')

      const res = await fetch(`${IFC_API_BASE}/ifc/select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ifc_id: guids[0] }),
      })

      if (!res.ok) {
        throw new Error(await parseBackendError(res))
      }

      selectedData.value = await res.json()

      if (hit.point) {
        updateInfoCard(hit.point, selectedData.value)
      }
    } catch (e) {
      selectedError.value = (e as Error).message
      selectedData.value = null
    } finally {
      selectedLoading.value = false
    }
  }
}

const escapeJsonPointer = (segment: string) => segment.replace(/~/g, '~0').replace(/\//g, '~1')
const toPointer = (path: string[]) => '/' + path.map(escapeJsonPointer).join('/')

const joinPointer = (base: string, extra: string[]) => {
  const baseClean = base.replace(/\/+$/, '')
  const extraPointer = toPointer(extra)
  return baseClean + extraPointer
}

const onJsonUpdate = async (path: string[], value: unknown) => {
  const basePath = selectedData.value?.json_path
  if (!basePath) return
  const ifcId = selectedData.value?.ifc_id
  if (!ifcId) return

  const relativePath = path[0] === 'data' ? path.slice(1) : path
  const field = relativePath[relativePath.length - 1]
  if (!field) return

  const absolutePointer = joinPointer(basePath, relativePath)
  const patchOp = { op: 'replace' as const, path: absolutePointer, value }

  pendingPatches.value.push(patchOp)
  pendingIfcChanges.value.push({ ifc_id: ifcId, field, value })
}

const onDeleteIfc = (ifcId: string) => {
  const basePath = selectedData.value?.json_path
  if (!basePath) return
  const patchOp: PatchOp = { op: 'remove', path: basePath }
  pendingPatches.value.push(patchOp)
  pendingIfcChanges.value.push({ ifc_id: ifcId, field: '__delete__', value: true })
}

const increasePositionByTenPercent = (value: unknown): unknown => {
  const scaleNumberText = (text: string) =>
    text.replace(/-?\d+(\.\d+)?/g, (match) => {
      const num = Number(match)
      if (Number.isNaN(num)) return match
      const dotIndex = match.indexOf('.')
      const decimals = dotIndex >= 0 ? match.length - dotIndex - 1 : 0
      const scaled = num * 1.1
      if (decimals > 0) return scaled.toFixed(decimals)
      return String(Math.round(scaled))
    })

  if (typeof value === 'number') return value * 1.1
  if (typeof value === 'string') return scaleNumberText(value)
  if (Array.isArray(value)) return value.map((item) => increasePositionByTenPercent(item))
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      result[key] = increasePositionByTenPercent(item)
    }
    return result
  }
  return value
}

const adjustPositionInData = (value: unknown): unknown => {
  if (!value || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => adjustPositionInData(item))
  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (key === '浣嶇疆') {
      result[key] = increasePositionByTenPercent(item)
    } else {
      result[key] = adjustPositionInData(item)
    }
  }
  return result
}

const onCreateIfc = () => {
  const basePath = selectedData.value?.json_path
  const ifcId = selectedData.value?.ifc_id
  const data = selectedData.value?.data
  if (!basePath || !ifcId || !data) return

  const lastSlash = basePath.lastIndexOf('/')
  if (lastSlash <= 0) return
  const parentPath = basePath.slice(0, lastSlash)
  const newData = adjustPositionInData(JSON.parse(JSON.stringify(data)))
  const patchOp: PatchOp = { op: 'add', path: `${parentPath}/-`, value: newData }

  pendingPatches.value.push(patchOp)
  pendingIfcChanges.value.push({ ifc_id: ifcId, field: '__create__', value: newData })
}

const mergePatches = (patches: PatchOp[]) => {
  const byPath = new Map<string, PatchOp>()
  const addOps: PatchOp[] = []
  for (const patch of patches) {
    if (patch.op === 'add') {
      addOps.push(patch)
    } else {
      byPath.set(patch.path, patch)
    }
  }
  return [...Array.from(byPath.values()), ...addOps]
}

const mergeIfcChanges = (changes: Array<{ ifc_id: string; field: string; value: unknown }>) => {
  const byKey = new Map<string, { ifc_id: string; field: string; value: unknown }>()
  for (const change of changes) {
    byKey.set(`${change.ifc_id}|${change.field}`, change)
  }
  return Array.from(byKey.values())
}

const applyPendingChanges = async () => {
  if (pendingPatches.value.length === 0 && pendingIfcChanges.value.length === 0) return

  const payload = {
    patch: mergePatches(pendingPatches.value),
    ifc_list: mergeIfcChanges(pendingIfcChanges.value),
  }

  const res = await fetch(`${IFC_API_BASE}/aligned-json/patch`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    console.error('Patch failed:', await parseBackendError(res))
    return
  }

  pendingPatches.value = []
  pendingIfcChanges.value = []
  await reloadIFC()
}

onMounted(() => {
  void initViewer()
})

// Automatically load IFC when viewer is ready and ifcUrl is provided
watchEffect(async () => {
  if (viewerReady.value && ifcLoader && fragments) {
    const url = props.ifcUrl
    if (url) {
      await loadIFCFromUrl(url)
    }
  }
})

onBeforeUnmount(() => {
  clearElevationMarkers()
  if (rendererCanvas) {
    rendererCanvas.removeEventListener('click', handleCanvasClick)
  }
  if (stats?.dom?.parentElement) {
    stats.dom.parentElement.removeChild(stats.dom)
  }
  components?.dispose()
})
</script>

<template>
  <div class="bim-page">
    <!-- Header -->
    <div class="bim-header">
      <div class="bim-header-left">
        <el-button text @click="emit('back')">
          <el-icon style="margin-right: 4px"><Back /></el-icon>
          返回
        </el-button>
        <span class="bim-title">BIM 模型查看</span>
      </div>
      <div class="bim-header-center">
        <div v-if="loading" class="loading-indicator">
          <span>加载中.. {{ loadingProgress }}%</span>
        </div>
        <div v-if="errorMessage" class="error-message">
          {{ errorMessage }}
        </div>
      </div>
      <div class="bim-header-right">
        <el-button type="primary" size="small" @click="applyPendingChanges">
          应用修改
        </el-button>
        <el-button size="small" @click="reloadIFC">
          重新加载
        </el-button>
      </div>
    </div>

    <!-- Body: left panel + 3D viewer + right panel -->
    <div class="bim-body">
      <!-- Left: Classifier panels -->
      <aside class="bim-left">
        <div class="panel-header">分类器</div>

        <div class="panel-section">
          <el-button size="small" type="default" @click="buildClassifier">
            构建分类
          </el-button>
          <el-button
            size="small"
            type="default"
            @click="toggleAllClasses"
            :disabled="categoryGroups.length === 0 && levelGroups.length === 0"
          >
            全选/取消
          </el-button>
        </div>

        <div class="panel-section">
          <div class="panel-label">类别</div>
          <div v-if="categoryGroups.length === 0" class="panel-empty">
            暂无类别
          </div>
          <label v-for="group in categoryGroups" :key="group" class="panel-item">
            <input v-model="activeCategories" type="checkbox" :value="group" />
            {{ group }}
          </label>
        </div>

        <div class="panel-section">
          <div class="panel-label">楼层</div>
          <div v-if="levelGroups.length === 0" class="panel-empty">
            暂无楼层
          </div>
          <label v-for="group in levelGroups" :key="group" class="panel-item">
            <input v-model="activeLevels" type="checkbox" :value="group" />
            {{ group }}
          </label>
        </div>

        <div class="panel-section">
          <div class="panel-label">系统</div>
          <div v-if="systemGroups.length === 0" class="panel-empty">
            暂无系统
          </div>
          <label v-for="group in systemGroups" :key="group" class="panel-item">
            <input v-model="activeSystems" type="checkbox" :value="group" />
            {{ group }}
          </label>
        </div>

        <!-- JSON Tree (shows selected item data) -->
        <div class="panel-header" style="margin-top: 16px;">构件详情</div>
        <div v-if="selectedLoading" class="panel-empty">加载中...</div>
        <div v-else-if="selectedError" class="panel-empty" style="color: #f56c6c;">
          {{ selectedError }}
        </div>
        <div v-else-if="selectedData" class="json-tree-container">
          <JsonTree
            :data="selectedData"
            editable-root="data"
            @update="onJsonUpdate"
            @delete="onDeleteIfc"
            @create="onCreateIfc"
          />
        </div>
        <div v-else class="panel-empty">
          点击构件查看详情
        </div>
      </aside>

      <!-- Center: 3D Viewer -->
      <div class="bim-main">
        <div
          ref="container"
          class="viewer-container"
        >
          <!-- Floating info card -->
          <div
            v-if="showInfoCard"
            class="info-card"
            :style="{ left: infoCardPosition.x + 'px', top: infoCardPosition.y + 'px' }"
          >
            <div class="info-card-header">
              <span class="info-card-dot"></span>
              <span class="info-card-type">{{ infoCardData.type || '构件信息' }}</span>
            </div>
            <div class="info-card-body">
              <div
                v-for="field in infoCardData.fields"
                :key="field.label"
                class="info-row"
              >
                <span class="label">{{ field.label }}：</span>
                <span class="value">{{ field.value }}</span>
              </div>
              <div v-if="!infoCardData.fields.length" class="info-row">
                <span class="value">暂无数据</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bim-page {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #111111;
}

.bim-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  background: #1a1a1a;
  border-bottom: 1px solid #333;
  gap: 12px;
  flex-shrink: 0;
}

.bim-header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.bim-header-center {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
  justify-content: center;
}

.bim-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.bim-title {
  font-size: 15px;
  font-weight: 600;
  color: #e0e0e0;
  white-space: nowrap;
}

.loading-indicator {
  padding: 4px 12px;
  background: #4a4a4a;
  color: #fff;
  border-radius: 4px;
  font-size: 13px;
}

.error-message {
  padding: 4px 12px;
  background: #d44;
  color: white;
  border-radius: 4px;
  font-size: 13px;
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bim-body {
  flex: 1;
  display: flex;
  min-height: 0;
  overflow: hidden;
}

.bim-left {
  width: 260px;
  min-width: 200px;
  height: 100%;
  overflow-y: auto;
  border-right: 1px solid #333;
  background: #1a1a1a;
  color: #ccc;
  padding: 12px;
  flex-shrink: 0;
}

.panel-header {
  font-weight: 600;
  font-size: 13px;
  margin-bottom: 8px;
  color: #e0e0e0;
}

.panel-section {
  margin-bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.panel-label {
  font-size: 11px;
  color: #8b949e;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.panel-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  cursor: pointer;
}

.panel-item:hover {
  color: #00d8ff;
}

.panel-empty {
  color: #6e7681;
  font-size: 12px;
  padding: 4px 0;
}

.json-tree-container {
  max-height: 400px;
  overflow-y: auto;
  background: #111;
  border-radius: 6px;
  padding: 8px;
}

.bim-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.viewer-container {
  flex: 1;
  position: relative;
  width: 100%;
  overflow: hidden;
}

.info-card {
  position: absolute;
  background: #fff;
  border: 2px solid #f78166;
  border-radius: 12px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
  min-width: 200px;
  max-width: 280px;
  z-index: 1000;
  pointer-events: none;
  overflow: hidden;
}

.info-card-header {
  background: linear-gradient(135deg, #f78166 0%, #e5673d 100%);
  color: white;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 14px;
}

.info-card-dot {
  width: 14px;
  height: 14px;
  background: #ffffff;
  border-radius: 50%;
  display: inline-block;
  box-shadow: 0 0 4px rgba(255, 255, 255, 0.5);
}

.info-card-type {
  flex: 1;
}

.info-card-body {
  padding: 12px 14px;
}

.info-row {
  display: flex;
  align-items: baseline;
  margin-bottom: 8px;
  font-size: 13px;
}

.info-row:last-child {
  margin-bottom: 0;
}

.info-row .label {
  color: #666;
  min-width: 50px;
}

.info-row .value {
  color: #333;
  font-weight: 500;
}
</style>
