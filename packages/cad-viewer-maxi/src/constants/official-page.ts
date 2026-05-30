import { h } from 'vue'

/** 导航栏菜单项 */
export const navItems = [
  { label: '模型概述', id: 'overview' },
  { label: '核心能力', id: 'capabilities' },
  { label: '产品演示', id: 'product' },
  { label: 'API集成', id: 'api' },
]

/** 用户中心下拉菜单 */
export const userCenterItems = [
  { label: '用户反馈', id: 'feedback' },
  { label: '系统设置', id: 'settings' },
  { label: '实名认证', id: 'certification', blue: true },
]

/** 在线体验弹窗注意事项 */
export const notices = [
  '本服务仅限已通过实名认证的用户使用，请您先完成实名认证',
  '在使用模型服务时，请确保输入的图纸和数据不涉及商业秘密或隐私信息',
  '模型输出的算量结果仅供参考，最终数据以相关标准为准',
  '请遵守相关法律法规，不得使用本服务从事违法违规活动',
  '如遇问题，请通过"用户反馈"功能联系我们',
]

/** Hero 区域标题字符数组（由 'MAXI大模型' 拆分而来） */
export const titleChars = 'MAXI大模型'.split('')

/** 特性标签列表 */
export const featureTags = ['矢量图形解析', '工程图纸识别', '构件自动切分', '工程量智能计算', '算量清单输出', 'BIM自动建模']

/** 数据统计项 */
export const stats = [
  { value: 70, suffix: 'B+', label: '模型参数规模' },
  { value: 3, suffix: '模态', label: '多源数据融合输入' },
  { value: 95, suffix: '%+', label: '构件识别准确率' },
  { value: 10, suffix: 'x', label: '算量效率提升' },
]

/** Icon 组件定义 */
export const VectorIcon = () => h('svg', { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, [
  h('path', { d: 'M12 2L2 7l10 5 10-5-10-5z' }),
  h('path', { d: 'M2 17l10 5 10-5' }),
  h('path', { d: 'M2 12l10 5 10-5' }),
])

export const ImageIcon = () => h('svg', { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, [
  h('rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }),
  h('circle', { cx: 8.5, cy: 8.5, r: 1.5 }),
  h('path', { d: 'M21 15l-5-5L5 21' }),
])

export const TextIcon = () => h('svg', { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, [
  h('path', { d: 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z' }),
  h('path', { d: 'M14 2v6h6' }),
  h('path', { d: 'M16 13H8' }),
  h('path', { d: 'M16 17H8' }),
  h('path', { d: 'M10 9H8' }),
])

export const SplitIcon = () => h('svg', { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, [
  h('path', { d: 'M16 3h5v5' }),
  h('path', { d: 'M8 21H3v-5' }),
  h('path', { d: 'M21 3l-7 7' }),
  h('path', { d: 'M3 21l7-7' }),
])

export const CalcIcon = () => h('svg', { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, [
  h('rect', { x: 4, y: 2, width: 16, height: 20, rx: 2 }),
  h('line', { x1: 8, y1: 6, x2: 16, y2: 6 }),
  h('line', { x1: 8, y1: 10, x2: 10, y2: 10 }),
  h('line', { x1: 14, y1: 10, x2: 16, y2: 10 }),
  h('line', { x1: 8, y1: 14, x2: 16, y2: 14 }),
  h('line', { x1: 8, y1: 18, x2: 16, y2: 18 }),
])

export const OutputIcon = () => h('svg', { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, [
  h('path', { d: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4' }),
  h('path', { d: 'M17 8l-5-5-5 5' }),
  h('path', { d: 'M12 3v12' }),
])

/** 核心能力卡片数据 */
export const capabilities = [
  { Icon: VectorIcon, iconComponent: VectorIcon, title: 'CAD图元智能解析', desc: '精准解析 CAD 矢量图形中的几何元素与拓扑关系，自动识别工程量要素信息。' },
  { Icon: ImageIcon, iconComponent: ImageIcon, title: '工程图纸深度识别', desc: '对建筑、结构、机电等工程图纸进行深度解析，自动提取图例、标注、标高等关键信息，实现图纸到数据的智能转化。' },
  { Icon: TextIcon, iconComponent: TextIcon, title: '建筑规范语义理解', desc: 'AI 吃透工程量清单、定额规范、合同条款等造价文本，自动匹配定额条目，提取计算规则与计量单位。' },
  { Icon: SplitIcon, iconComponent: SplitIcon, title: '建筑构件智能切分', desc: '基于三模态融合分析，自动将复杂建筑模型切分为标准化构件单元，支持按楼层、区域、系统等多维度组织。' },
  { Icon: CalcIcon, iconComponent: CalcIcon, title: '工程量智能计算', desc: '基于AI自动识别CAD图纸并完成智能算量，计算成果精准输出，真正实现从原始图纸到工程量清单的端到端全流程自动化' },
  { Icon: OutputIcon, iconComponent: OutputIcon, title: 'BIM 模型自动交付', desc: 'AI识图后无需人工翻模，直接交付IFC、Revit双格式全专业模型，并同步完成合规算量，打通从图纸到模型及清单的全链路自动化输出。' },
]

/** 产品演示步骤 */
export const productSteps = [
  {
    num: '01',
    title: '智能对话交互',
    desc: '通过 MOMO 助手，使用自然语言下达算量指令。支持"请为我计算该项目的消防工程量"等口语化输入，系统自动理解意图并执行。',
    image: '/screenshot-main.png',
    tag: 'AI 对话',
  },
  {
    num: '02',
    title: '图纸智能解析',
    desc: '自动识别安装、结构、机电等多专业 CAD 图纸，提取图层信息、标注尺寸与构件属性，完成从图纸到结构化数据的智能转化。',
    image: '/screenshot-parse.png',
    tag: '图纸识别',
  },
  {
    num: '03',
    title: '算量清单生成',
    desc: '根据识别结果自动匹配造价规范，逐项计算工程量。输出完整的构件名称、计量单位、工程量与超高量数据清单。',
    image: '/screenshot-quantity.png',
    tag: '算量清单',
  },
  {
    num: '04',
    title: 'BIM 自动化建模',
    desc: '基于算量结果自动生成三维 BIM 模型，支持 IFC 格式导出。可在浏览器中实时浏览 3D 模型系统，实现图模联动复核。',
    image: '/screenshot-bim.png',
    tag: 'BIM 模型',
  },
]

/** API 区域支持的语言标签 */
export const languages = ['Python', 'JavaScript', 'Java', 'C#', 'Go']

/** API 代码示例 */
export const codeSnippet = `from openai import OpenAI

client = OpenAI(
    api_key="your-api-key",
    base_url="https://api.mingxin.ai/v1"
)

# 上传 CAD 图纸并进行工程量计算
response = client.chat.completions.create(
    model="MAXI-32B",
    messages=[
        {"role": "system", "content": "你是一位专业建设工程算量工程师。"},
        {"role": "user", "content": "请分析上传的建筑平面图，计算墙体工程量和砌体用量。"},
    ],
    extra_body={
        "files": ["uploaded_cad_plan.dwg"],
        "output_format": "quantity_list"
    },
    temperature=0.3,
    max_tokens=4096,
)

print(response.choices[0].message.content)`
