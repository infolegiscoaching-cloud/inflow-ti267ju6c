import pb from '@/lib/pocketbase/client'
import {
  streamAgentChat,
  displayableMessages,
  type AgentMessage,
  type DisplayMessage,
  type AgentCitation,
} from '@/lib/skipAi'

export interface AgentConversationItem {
  id: string
  title?: string
  created?: string
  updated?: string
}

export const agentChatService = {
  /**
   * Envia mensagem para o agente nativo com streaming e persistência da sessão
   */
  async sendMessage(params: {
    message: string
    conversationId?: string | null
    signal?: AbortSignal
    onChunk?: (delta: string, accumulated: string) => void
    onCitations?: (citations: AgentCitation[]) => void
    onToolCallStart?: (info: { id: string; name: string }) => void
    onToolCallDone?: (info: { id: string; ok: boolean }) => void
  }): Promise<{
    conversationId: string
    messageId: string
    content: string
    citations?: AgentCitation[]
  }> {
    const baseUrl = import.meta.env.VITE_POCKETBASE_URL || ''
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }
    if (pb.authStore.token) {
      headers['Authorization'] = pb.authStore.token
    }

    const res = await fetch(`${baseUrl}/backend/v1/agent-chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: params.message,
        conversation_id: params.conversationId || null,
      }),
      signal: params.signal,
    })

    const result = await streamAgentChat(res, {
      onChunk: params.onChunk,
      onCitations: params.onCitations,
      onToolCallStart: params.onToolCallStart,
      onToolCallDone: params.onToolCallDone,
      signal: params.signal,
    })

    const headerConvId = res.headers.get('X-Conversation-Id')
    const finalConvId = headerConvId || result.conversation_id

    return {
      conversationId: finalConvId,
      messageId: result.message_id,
      content: result.content,
      citations: result.citations,
    }
  },

  /**
   * Lista as conversas anteriores do usuário com o agente nativo
   */
  /**
   * Envia pergunta sobre atividade do checklist para o agente nativo de ajuda
   */
  async askChecklistHelp(params: {
    question: string
    userName?: string
    activityTitle: string
    activityDescription?: string
    activitySector?: string
    routineId?: string
    routineTitle?: string
    conversationId?: string | null
    signal?: AbortSignal
    onChunk?: (delta: string, accumulated: string) => void
    onCitations?: (citations: AgentCitation[]) => void
  }): Promise<{
    conversationId: string
    messageId: string
    content: string
    citations?: AgentCitation[]
  }> {
    const baseUrl = import.meta.env.VITE_POCKETBASE_URL || ''
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }
    if (pb.authStore.token) {
      headers['Authorization'] = pb.authStore.token
    }

    const res = await fetch(`${baseUrl}/backend/v1/checklist-help`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        question: params.question,
        user_name: params.userName,
        activity_title: params.activityTitle,
        activity_description: params.activityDescription,
        activity_sector: params.activitySector,
        routine_id: params.routineId,
        routine_title: params.routineTitle,
        conversation_id: params.conversationId || null,
      }),
      signal: params.signal,
    })

    const result = await streamAgentChat(res, {
      onChunk: params.onChunk,
      onCitations: params.onCitations,
      signal: params.signal,
    })

    const headerConvId = res.headers.get('X-Conversation-Id')
    const finalConvId = headerConvId || result.conversation_id

    return {
      conversationId: finalConvId,
      messageId: result.message_id,
      content: result.content,
      citations: result.citations,
    }
  },

  async listConversations(limit: number = 20): Promise<AgentConversationItem[]> {
    const baseUrl = import.meta.env.VITE_POCKETBASE_URL || ''
    const headers: Record<string, string> = {}
    if (pb.authStore.token) {
      headers['Authorization'] = pb.authStore.token
    }

    const res = await fetch(`${baseUrl}/backend/v1/agent-conversations?limit=${limit}`, {
      headers,
    })

    if (!res.ok) {
      console.warn('Erro ao carregar conversas do agente:', res.status)
      return []
    }

    const data = await res.json()
    if (Array.isArray(data)) {
      return data
    }
    if (data && Array.isArray(data.items)) {
      return data.items
    }
    return []
  },

  /**
   * Carrega o histórico de mensagens de uma conversa com o agente
   */
  async loadConversationMessages(conversationId: string): Promise<DisplayMessage[]> {
    const baseUrl = import.meta.env.VITE_POCKETBASE_URL || ''
    const headers: Record<string, string> = {}
    if (pb.authStore.token) {
      headers['Authorization'] = pb.authStore.token
    }

    const res = await fetch(
      `${baseUrl}/backend/v1/agent-conversations/${conversationId}/messages`,
      {
        headers,
      },
    )

    if (!res.ok) {
      throw new Error('Falha ao carregar histórico da conversa.')
    }

    const payload = await res.json()
    const rawMessages: AgentMessage[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.messages)
        ? payload.messages
        : []

    return displayableMessages(rawMessages)
  },
}
