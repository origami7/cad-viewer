/**
 * Shared types for knowledge Q&A conversation system
 */

export type MessageRole = 'user' | 'assistant'

export interface Message {
  id: string
  role: MessageRole
  content: string
  createdAt: Date
}

export interface Conversation {
  id: string
  title: string
  starred: boolean
  createdAt: Date
  updatedAt: Date
}
