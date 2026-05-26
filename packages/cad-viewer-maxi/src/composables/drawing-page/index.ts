/**
 * Drawing Page Composable 模块
 *
 * 包含用于 Drawingpage.vue 的所有 composable 功能
 */

// 定位点标注管理
export * from './useLocationMarkers'

// BBox 边界框标注管理
export * from './useBBoxAnnotations'

// Line 直线标注管理
export * from './useLineAnnotations'

// 后端驱动的动态表格
export * from './useDynamicTable'
