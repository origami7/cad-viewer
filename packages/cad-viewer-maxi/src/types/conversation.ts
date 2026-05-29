/**
 * Shared types for knowledge Q&A conversation system
 */

export type MessageRole = 'user' | 'assistant'

export interface Source {
  id: number
  text: string
  score: number
  doc_name: string
}

export interface Message {
  id: string
  role: MessageRole
  content: string
  createdAt: Date
  sources?: Source[]
}

export interface Conversation {
  id: number
  title: string
  createdAt: Date
  updatedAt: Date
}
