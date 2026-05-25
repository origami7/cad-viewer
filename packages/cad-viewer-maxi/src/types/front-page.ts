/**
 * Shared types for front-page components (shared between 工程算量 and 知识问答)
 */

export interface FeatureCard {
  /** Display title */
  title: string
  /** Description text */
  description: string
  /** Element Plus icon name or component, e.g. 'Connection' or markRaw(IconComponent) */
  iconName: string
  /** CSS color for the icon background, e.g. '#e6f4ff' */
  iconBgColor: string
  /** Icon foreground color, e.g. '#3761ff' */
  iconColor: string
}

export interface FrontPageInputSectionProps {
  modelValue: string
  placeholder?: string
  /** Optional tag displayed above the textarea (e.g. "消防工程专业") */
  tag?: string
  /** Whether to show the file tag (工程算量 mode) */
  showFileTag?: boolean
  fileName?: string
  /** Emit 'upload' when the left action button is clicked */
  onUpload?: () => void
  /** Emit 'remove-file' when the file remove button is clicked */
  onRemoveFile?: () => void
}
