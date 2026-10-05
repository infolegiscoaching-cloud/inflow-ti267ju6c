import React, { useState, useEffect, useRef } from 'react'
import {
  Sparkles,
  Send,
  X,
  Bot,
  User,
  ExternalLink,
  Paperclip,
  CheckCircle2,
  BookOpen,
  ArrowRight,
  Loader2,
  HelpCircle,
  Lightbulb,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/context/AuthContext'
import { agentChatService } from '@/services/agentChatService'
import { knowledgeBaseService } from '@/services/dataService'
import { FormattedAgentMessage } from '@/components/chat/FormattedAgentMessage'
import type { AgentCitation } from '@/lib/skipAi'
import type { KnowledgeBaseRecord } from '@/types'

export interface InfolegisHelpModalProps {
  isOpen: boolean
  onClose: () => void
  activityTitle: string
  activityDescription?: string
  activitySector?: string
  routineId?: string
  routineTitle?: string
}

interface ChatMessage {
  id: string
  sender: 'user' | 'agent'
  text: string
  citations?: AgentCitation[]
  createdAt: Date
  isError?: boolean
}

export const InfolegisHelpModal: React.FC<InfolegisHelpModalProps> = ({
  isOpen,
  onClose,
  activityTitle,
  activityDescription,
  activitySector,
  routineId,
  routineTitle,
}) => {
  const { currentUser } = useAuth()
  const userName = currentUser?.name || 'Colaborador'

  const [question, setQuestion] = useState('')
  const [lastQuestion, setLastQuestion] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [relatedKb, setRelatedKb] = useState<KnowledgeBaseRecord[]>([])
  const [loadingKb, setLoadingKb] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, loading])

  // Resetar ou carregar contexto quando abrir
  useEffect(() => {
    if (isOpen) {
      setMessages([])
      setQuestion('')
      setLastQuestion('')
      setConversationId(null)

      // Carregar prévia de itens da Base de Conhecimento associados
      const loadKb = async () => {
        try {
          setLoadingKb(true)
          const items = await knowledgeBaseService.getBySectorOrRoutine({
            sector: activitySector,
            routineId: routineId,
          })
          setRelatedKb(items)
        } catch (_) {
          setRelatedKb([])
        } finally {
          setLoadingKb(false)
        }
      }
      loadKb()

      setTimeout(() => {
        inputRef.current?.focus()
      }, 200)
    }
  }, [isOpen, activityTitle, activitySector, routineId])

  const handleSend = async (customPrompt?: string) => {
    const textToSend = (customPrompt || question).trim()
    if (!textToSend || loading) return

    setLastQuestion(textToSend)

    const userMsgId = `user_${Date.now()}`
    const agentMsgId = `agent_${Date.now()}`

    // Se a última mensagem era um balão de erro não respondido, limpamos esse balão anterior para não duplicar
    const cleanedMessages = messages.filter((m) => !(m.sender === 'agent' && m.isError))

    const newMessages: ChatMessage[] = [
      ...cleanedMessages,
      {
        id: userMsgId,
        sender: 'user',
        text: textToSend,
        createdAt: new Date(),
      },
    ]

    setMessages(newMessages)
    setQuestion('')
    setLoading(true)

    try {
      let currentAgentText = ''
      let currentCitations: AgentCitation[] = []

      const result = await agentChatService.askChecklistHelp({
        question: textToSend,
        userName,
        activityTitle,
        activityDescription,
        activitySector,
        routineId,
        routineTitle,
        conversationId,
        onChunk: (_delta, accumulated) => {
          currentAgentText = accumulated
          setMessages((prev) => {
            const hasAgentMsg = prev.some((msg) => msg.id === agentMsgId)
            if (!hasAgentMsg) {
              return [
                ...prev,
                {
                  id: agentMsgId,
                  sender: 'agent',
                  text: accumulated,
                  citations: currentCitations,
                  createdAt: new Date(),
                },
              ]
            }
            return prev.map((msg) => (msg.id === agentMsgId ? { ...msg, text: accumulated } : msg))
          })
        },
        onCitations: (citations) => {
          currentCitations = citations
          setMessages((prev) =>
            prev.map((msg) => (msg.id === agentMsgId ? { ...msg, citations } : msg)),
          )
        },
      })

      if (result.conversationId) {
        setConversationId(result.conversationId)
      }

      const finalContent = result.content || currentAgentText

      if (!finalContent) {
        throw new Error('A resposta do agente veio vazia.')
      }

      setMessages((prev) => {
        const hasAgentMsg = prev.some((msg) => msg.id === agentMsgId)
        if (!hasAgentMsg) {
          return [
            ...prev,
            {
              id: agentMsgId,
              sender: 'agent',
              text: finalContent,
              citations: result.citations || currentCitations,
              createdAt: new Date(),
              isError: false,
            },
          ]
        }
        return prev.map((msg) =>
          msg.id === agentMsgId
            ? {
                ...msg,
                text: finalContent,
                citations: result.citations || msg.citations,
                isError: false,
              }
            : msg,
        )
      })
    } catch (err: any) {
      // Em caso de falha real e final, adicionamos/atualizamos a mensagem como erro definitivo
      setMessages((prev) => {
        const hasAgentMsg = prev.some((msg) => msg.id === agentMsgId)
        if (!hasAgentMsg) {
          return [
            ...prev,
            {
              id: agentMsgId,
              sender: 'agent',
              text: '',
              createdAt: new Date(),
              isError: true,
            },
          ]
        }
        return prev.map((msg) =>
          msg.id === agentMsgId
            ? {
                ...msg,
                text: '',
                isError: true,
              }
            : msg,
        )
      })
    } finally {
      setLoading(false)
    }
  }

  const handleRetry = (questionToRetry?: string) => {
    const targetQuestion = questionToRetry || lastQuestion || question
    if (targetQuestion) {
      handleSend(targetQuestion)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        hideDefaultClose
        className="w-[96vw] max-w-[1400px] h-[94vh] max-h-[960px] p-0 flex flex-col overflow-hidden bg-slate-900 text-slate-100 border-slate-800 sm:rounded-2xl shadow-2xl"
      >
        {/* Header estilo Infolegis com gradiente e identificação visual */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 border-b border-indigo-900/40 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-400 flex items-center justify-center text-white shrink-0 shadow-md shadow-indigo-600/30 border border-indigo-300/30">
                <Sparkles className="w-5 h-5 text-indigo-100 animate-pulse" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-extrabold text-white tracking-tight flex items-center gap-1.5">
                    Infolegis Ajuda
                  </h3>
                  <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-400/30 text-[10px] uppercase font-bold">
                    Assistente Nativo
                  </Badge>
                  {activitySector && (
                    <Badge
                      variant="outline"
                      className="bg-slate-800/80 text-slate-300 border-slate-700 text-[10px]"
                    >
                      Setor {activitySector}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-indigo-200 mt-0.5 truncate max-w-xl font-medium">
                  Atividade: <span className="text-white font-semibold">"{activityTitle}"</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Banner de itens relacionados encontrados na Base de Conhecimento */}
        {relatedKb.length > 0 && (
          <div className="px-4 py-2.5 bg-indigo-950/40 border-b border-indigo-900/30 flex items-center gap-2.5 overflow-x-auto text-xs shrink-0">
            <span className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider flex items-center gap-1 shrink-0">
              <BookOpen className="w-3.5 h-3.5" />
              Base de Conhecimento vinculada:
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {relatedKb.slice(0, 3).map((kb) => (
                <a
                  key={kb.id}
                  href={
                    kb.type === 'link'
                      ? kb.url
                      : kb.file
                        ? knowledgeBaseService.getFileUrl(kb)
                        : '#'
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-200 border border-indigo-400/20 text-[11px] font-medium transition-colors"
                  title={kb.description || kb.title}
                >
                  <span className="truncate max-w-[150px]">{kb.title}</span>
                  {kb.type === 'link' ? (
                    <ExternalLink className="w-3 h-3 shrink-0 text-indigo-400" />
                  ) : (
                    <Paperclip className="w-3 h-3 shrink-0 text-indigo-400" />
                  )}
                </a>
              ))}
              {relatedKb.length > 3 && (
                <span className="text-[10px] text-indigo-400">+{relatedKb.length - 3} itens</span>
              )}
            </div>
          </div>
        )}

        {/* Área central com histórico de mensagens / boas-vindas */}
        <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-4 bg-slate-950/70">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto py-8 space-y-4 animate-fade-in">
              <div className="w-14 h-14 rounded-2xl bg-indigo-950/80 border border-indigo-700/50 flex items-center justify-center text-indigo-400 shadow-inner">
                <Bot className="w-7 h-7 text-indigo-300" />
              </div>
              <div className="space-y-1.5">
                <h4 className="text-base font-bold text-white">
                  {userName}, o que você precisa aprender hoje?
                </h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Digite sua dúvida sobre como executar{' '}
                  <strong className="text-indigo-200">"{activityTitle}"</strong>. Consultarei a Base
                  de Conhecimento oficial da empresa para lhe apresentar um passo a passo detalhado
                  e links/documentos de apoio.
                </p>
              </div>

              {/* Botões de sugestão rápida */}
              <div className="flex flex-col sm:flex-row gap-2 w-full pt-2">
                <button
                  type="button"
                  onClick={() =>
                    handleSend(
                      `Qual é o passo a passo completo para executar a atividade "${activityTitle}"?`,
                    )
                  }
                  className="flex-1 p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-indigo-500/40 text-left text-xs text-slate-300 transition-all flex items-center justify-between group"
                >
                  <span className="line-clamp-2">
                    📋 Como executar o passo a passo desta atividade?
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all shrink-0 ml-1" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSend(
                      `Existe algum link de sistema, modelo ou documento oficial cadastrado para "${activityTitle}"?`,
                    )
                  }
                  className="flex-1 p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-indigo-500/40 text-left text-xs text-slate-300 transition-all flex items-center justify-between group"
                >
                  <span className="line-clamp-2">
                    🔗 Onde acessar o sistema ou documento necessário?
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all shrink-0 ml-1" />
                </button>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.sender === 'user'
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                >
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 text-xs font-bold ${
                      isUser
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-gradient-to-tr from-purple-600 to-indigo-600 text-white shadow-xs'
                    }`}
                  >
                    {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                  </div>

                  <div
                    className={`max-w-[85%] rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed ${
                      isUser
                        ? 'bg-indigo-600 text-white rounded-tr-none'
                        : 'bg-slate-900 text-slate-100 border border-slate-800 rounded-tl-none shadow-xs'
                    }`}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    ) : (
                      <FormattedAgentMessage
                        content={msg.text}
                        isError={msg.isError}
                        onRetry={() => {
                          // Localizar a pergunta do usuário anterior a esta resposta do agente
                          const msgIndex = messages.findIndex((m) => m.id === msg.id)
                          let userQuestion = lastQuestion
                          if (msgIndex > 0 && messages[msgIndex - 1]?.sender === 'user') {
                            userQuestion = messages[msgIndex - 1].text
                          }
                          handleRetry(userQuestion)
                        }}
                        isRetrying={loading}
                      />
                    )}

                    {/* Exibir citações da base se houver */}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-800 space-y-1">
                        <span className="text-[10px] uppercase tracking-wider font-bold text-indigo-400 block">
                          Fontes consultadas:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.citations.map((c, i) => (
                            <Badge
                              key={i}
                              variant="outline"
                              className="text-[10px] bg-indigo-950/60 text-indigo-300 border-indigo-800/60"
                              title={c.excerpt || undefined}
                            >
                              {c.source_id ? `Base: ${c.source_id}` : `Fonte ${i + 1}`}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    <span
                      className={`block text-[10px] mt-1.5 ${
                        isUser ? 'text-indigo-200 text-right' : 'text-slate-500'
                      }`}
                    >
                      {msg.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              )
            })
          )}

          {loading && (
            <div className="flex items-center gap-2.5 text-xs text-indigo-300 p-3 bg-slate-900/60 rounded-xl border border-indigo-900/30 max-w-sm">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
              <span>Consultando Base de Conhecimento e redigindo orientação...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Rodapé: Input da pergunta */}
        <div className="p-3 sm:p-4 bg-slate-950 border-t border-slate-800 shrink-0">
          <div className="flex items-end gap-2">
            <div className="flex-1 relative">
              <Textarea
                ref={inputRef}
                rows={2}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={`${userName}, o que você precisa aprender hoje?`}
                disabled={loading}
                className="resize-none text-xs sm:text-sm bg-slate-900 border-slate-800 text-slate-100 placeholder:text-slate-500 focus-visible:ring-indigo-500 pr-10"
              />
              <span className="absolute bottom-2 right-2 text-[10px] text-slate-500 hidden sm:inline">
                Enter para enviar
              </span>
            </div>

            <Button
              type="button"
              disabled={loading || !question.trim()}
              onClick={() => handleSend()}
              className="h-14 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shrink-0 gap-1.5 shadow-md shadow-indigo-600/30"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Perguntar</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
export default InfolegisHelpModal
