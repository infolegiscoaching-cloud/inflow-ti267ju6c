import React, { useState, useEffect, useRef } from 'react'
import {
  Headphones,
  Send,
  Plus,
  User,
  RotateCcw,
  CheckCircle2,
  Calendar,
  Layers,
  TrendingUp,
  Loader2,
  ChevronRight,
  MessageSquare,
  Zap,
  Mic,
  MicOff,
  Radio,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/context/AuthContext'
import { useSpeechToText } from '@/hooks/use-speech-to-text'
import { agentChatService, type AgentConversationItem } from '@/services/agentChatService'
import type { DisplayMessage, AgentCitation } from '@/lib/skipAi'
import { useToast } from '@/hooks/use-toast'
import { getMessageDayKey, formatChatDateDivider } from '@/lib/formatters'
import { FormattedAgentMessage } from '@/components/chat/FormattedAgentMessage'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface SuggestedPrompt {
  label: string
  prompt: string
  icon: React.ReactNode
}

export const AgentChatModule: React.FC = () => {
  const { currentUser } = useAuth()
  const { toast } = useToast()

  const [conversations, setConversations] = useState<AgentConversationItem[]>([])
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<DisplayMessage[]>([])
  const [inputText, setInputText] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [activeToolName, setActiveToolName] = useState<string | null>(null)
  const [streamingContent, setStreamingContent] = useState<string>('')
  const [loadingHistory, setLoadingHistory] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Auto-resize textarea to fit content comfortably up to max height
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    const newHeight = Math.min(Math.max(el.scrollHeight, 52), 180)
    el.style.height = `${newHeight}px`
  }, [inputText])

  // Speech to text integration
  const {
    isListening,
    isSupported: isSpeechSupported,
    interimTranscript,
    startListening,
    stopListening,
    toggleListening,
  } = useSpeechToText({
    lang: 'pt-BR',
    continuous: true,
    interimResults: true,
    onResult: (text, isFinal) => {
      if (isFinal) {
        setInputText((prev) => {
          if (!prev.trim()) return text
          const separator = prev.endsWith(' ') ? '' : ' '
          return `${prev}${separator}${text}`
        })
      }
    },
    onError: (err) => {
      toast({
        title: 'Reconhecimento de Voz',
        description: err,
        variant: 'destructive',
      })
    },
  })

  const handleVoiceToggle = () => {
    if (!isSpeechSupported) {
      toast({
        title: 'Comando de Voz Não Suportado',
        description:
          'Seu navegador não oferece suporte à API de reconhecimento de voz. Experimente usar o Google Chrome ou Microsoft Edge.',
        variant: 'destructive',
      })
      return
    }
    toggleListening()
  }

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, streamingContent, activeToolName])

  // Load conversations list on mount
  const loadConversations = async () => {
    try {
      const list = await agentChatService.listConversations(30)
      setConversations(list)
    } catch (err) {
      console.warn('Erro ao listar conversas:', err)
    }
  }

  useEffect(() => {
    loadConversations()
  }, [currentUser?.id])

  // When selected conversation changes, load messages
  const handleSelectConversation = async (convId: string) => {
    setSelectedConversationId(convId)
    setLoadingHistory(true)
    setStreamingContent('')
    try {
      const history = await agentChatService.loadConversationMessages(convId)
      setMessages(history)
    } catch (err: any) {
      toast({
        title: 'Aviso',
        description: 'Não foi possível resgatar o histórico da conversa.',
        variant: 'destructive',
      })
      setMessages([])
    } finally {
      setLoadingHistory(false)
    }
  }

  const handleStartNewConversation = () => {
    if (isLoading && abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    setSelectedConversationId(null)
    setMessages([])
    setStreamingContent('')
    setActiveToolName(null)
    setIsLoading(false)
  }

  const handleSendMessage = async (customText?: string) => {
    const textToSend = (customText !== undefined ? customText : inputText).trim()
    if (!textToSend || isLoading) return

    if (isListening) {
      stopListening()
    }

    setInputText('')
    setIsLoading(true)
    setActiveToolName(null)
    setStreamingContent('')

    // Append optimistic user message
    const tempUserMsg: DisplayMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: textToSend,
      created: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, tempUserMsg])

    const controller = new AbortController()
    abortControllerRef.current = controller

    try {
      let accumulatedAssistantText = ''
      let capturedCitations: AgentCitation[] | undefined = undefined

      const result = await agentChatService.sendMessage({
        message: textToSend,
        conversationId: selectedConversationId,
        signal: controller.signal,
        onChunk: (_delta, accumulated) => {
          accumulatedAssistantText = accumulated
          setStreamingContent(accumulated)
        },
        onToolCallStart: (info) => {
          setActiveToolName(info.name)
        },
        onToolCallDone: () => {
          setActiveToolName(null)
        },
        onCitations: (citations) => {
          capturedCitations = citations
        },
      })

      // Commit finalized message to messages list
      const finalAssistantMsg: DisplayMessage = {
        id: result.messageId || `asst-${Date.now()}`,
        role: 'assistant',
        content: result.content || accumulatedAssistantText,
        citations: capturedCitations,
        created: new Date().toISOString(),
      }

      setMessages((prev) => [...prev, finalAssistantMsg])
      setStreamingContent('')
      setActiveToolName(null)

      if (result.conversationId && result.conversationId !== selectedConversationId) {
        setSelectedConversationId(result.conversationId)
        loadConversations()
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return
      }
      toast({
        title: 'Erro no chat com a Íris',
        description: err?.message || 'A Íris encontrou um problema ao responder.',
        variant: 'destructive',
      })
    } finally {
      setIsLoading(false)
      setActiveToolName(null)
      abortControllerRef.current = null
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  // Exemplos rápidos e sugeridos
  const suggestedPrompts: SuggestedPrompt[] = [
    {
      label: 'Tarefas duplicadas e responsáveis',
      prompt:
        'Quais as tarefas duplicadas ou similares no sistema e me passe o nome do usuário responsável de cada uma?',
      icon: <Layers className="w-3.5 h-3.5 text-rose-500" />,
    },
    {
      label: 'Como identifica duplicidades?',
      prompt:
        'Como você identifica tarefas duplicadas ou similares no Inflow? Mostre exemplos reais do sistema.',
      icon: <Layers className="w-3.5 h-3.5 text-[#D4AF37]" />,
    },
    {
      label: 'Minhas tarefas cadastradas',
      prompt: 'Quantas tarefas eu tenho cadastradas e quais são elas?',
      icon: <Layers className="w-3.5 h-3.5 text-[#D4AF37]" />,
    },
    {
      label: 'Compromissos na agenda',
      prompt: 'O que tem na agenda de compromissos para os próximos dias?',
      icon: <Calendar className="w-3.5 h-3.5 text-amber-500" />,
    },
    {
      label: 'Checklists e rotinas do setor',
      prompt: 'Quais checklists e rotinas mensais estão cadastrados no sistema?',
      icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />,
    },
    {
      label: 'Alertas recentes do radar',
      prompt: 'Quais alertas de similaridade de tarefas foram detectados recentemente no radar?',
      icon: <TrendingUp className="w-3.5 h-3.5 text-[#D4AF37]" />,
    },
  ]

  const [showHistoryMobile, setShowHistoryMobile] = useState(false)

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100dvh-170px)] sm:h-[calc(100vh-140px)] min-h-[460px] sm:min-h-[580px] bg-[#161922] rounded-xl border border-white/10 shadow-sm overflow-hidden">
      {/* Sidebar: Histórico de Conversas (escondida no mobile se não solicitada) */}
      <aside
        className={`w-full lg:w-72 bg-[#0F111A] text-[#F8FAFC] flex-col border-b lg:border-b-0 lg:border-r border-white/10 shrink-0 ${
          showHistoryMobile ? 'flex max-h-[260px] lg:max-h-none' : 'hidden lg:flex'
        }`}
      >
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
              <Headphones className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white leading-tight">Íris</h3>
              <p className="text-[10px] text-[#D4AF37] font-medium">Assistente Executiva Nativa</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={handleStartNewConversation}
              className="text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1B1F2A] p-2 h-8 w-8 rounded-lg"
              title="Nova conversa"
            >
              <Plus className="w-4 h-4" />
            </Button>
            {/* Close history on mobile */}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowHistoryMobile(false)}
              className="lg:hidden text-[#64748B] hover:text-[#F8FAFC] p-2 h-8 w-8"
              title="Fechar histórico"
            >
              ✕
            </Button>
          </div>
        </div>

        {/* Informações de Perfil e Capacidades */}
        <div className="px-4 py-3 bg-[#0B0C11] border-b border-white/10 text-xs">
          <div className="flex items-center justify-between text-[#94A3B8] mb-1.5">
            <span className="text-[11px] font-semibold text-[#D4AF37] uppercase tracking-wider">
              Conexões Ativas
            </span>
            <span className="flex items-center gap-1 text-[10px] text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Online
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1 text-[11px] text-[#F8FAFC]">
            <span className="bg-[#1B1F2A] px-1.5 py-0.5 rounded text-center truncate">Tarefas</span>
            <span className="bg-[#1B1F2A] px-1.5 py-0.5 rounded text-center truncate">
              Checklist
            </span>
            <span className="bg-[#1B1F2A] px-1.5 py-0.5 rounded text-center truncate">Agenda</span>
          </div>{' '}
        </div>

        {/* Lista de Conversas Anteriores */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          <div className="px-2 py-1 text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider">
            Conversas Recentes
          </div>

          {conversations.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-[#64748B]">
              Nenhuma conversa salva ainda. Inicie um diálogo abaixo!
            </div>
          ) : (
            conversations.map((conv) => {
              const isSelected = selectedConversationId === conv.id
              return (
                <button
                  key={conv.id}
                  onClick={() => {
                    handleSelectConversation(conv.id)
                    setShowHistoryMobile(false)
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs text-left transition-all ${
                    isSelected
                      ? 'bg-[#D4AF37] text-[#0B0C11] font-medium shadow-sm'
                      : 'text-[#94A3B8] hover:bg-[#1B1F2A] hover:text-[#F8FAFC]'
                  }`}
                >
                  <MessageSquare
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-[#F8FAFC]' : 'text-[#64748B]'
                    }`}
                  />
                  <span className="truncate flex-1">{conv.title || 'Conversa sem título'}</span>
                  {isSelected && <ChevronRight className="w-3.5 h-3.5 shrink-0 text-white" />}
                </button>
              )
            })
          )}
        </div>

        {/* Botão Novo Chat */}
        <div className="p-3 border-t border-white/10 bg-[#0B0C11]">
          <Button
            onClick={() => {
              handleStartNewConversation()
              setShowHistoryMobile(false)
            }}
            className="w-full bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold text-xs py-2 h-9 rounded-xl flex items-center justify-center gap-2 shadow-sm shimmer-sheen"
          >
            <Plus className="w-4 h-4" />
            Nova Conversa
          </Button>
        </div>
      </aside>

      {/* Main Chat Area */}
      <section className="flex-1 flex flex-col bg-[#0B0C11] overflow-hidden min-w-0">
        {/* Chat Header */}
        <div className="px-3 sm:px-6 py-3 bg-[#161922] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0F111A] border border-white/10 flex items-center justify-center text-[#D4AF37] shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-sm font-bold text-[#F8FAFC] truncate">Íris</h2>
                <Badge
                  variant="secondary"
                  className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[9px] sm:text-[10px] py-0 shrink-0"
                >
                  Agente Ativo
                </Badge>
              </div>
              <p className="text-[11px] text-[#94A3B8] truncate hidden sm:block">
                Sua assistente executiva para consulta e criação em tempo real de tarefas,
                compromissos e leads
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Toggle History on Mobile */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowHistoryMobile((prev) => !prev)}
              className="lg:hidden text-xs h-8 px-2 text-[#94A3B8] border-white/10"
              title="Ver histórico de conversas"
            >
              <MessageSquare className="w-3.5 h-3.5 mr-1" />
              <span>Histórico</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleStartNewConversation}
              className="text-xs h-8 text-[#94A3B8] border-white/10 hover:bg-[#1B1F2A] gap-1.5 px-2.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reiniciar Conversa</span>
            </Button>
          </div>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {loadingHistory ? (
            <div className="flex flex-col items-center justify-center h-full text-[#94A3B8] gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#D4AF37]" />
              <span className="text-xs">Carregando histórico da conversa...</span>
            </div>
          ) : messages.length === 0 && !streamingContent ? (
            /* Empty State: Boas-vindas & Sugestões */
            <div className="max-w-2xl mx-auto py-8 text-center space-y-6">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-500 via-indigo-600 to-purple-600 text-white flex items-center justify-center mx-auto shadow-lg shadow-indigo-500/20">
                <Headphones className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold text-[#F8FAFC] tracking-tight">
                  Olá, {currentUser?.name || 'Operador'}! Como posso ajudar você hoje?
                </h3>
                <p className="text-sm text-[#94A3B8] leading-relaxed">
                  Sou a <strong>Íris</strong>, sua assistente executiva inteligente do Inflow. Estou
                  conectada em tempo real para consultar e criar <strong>tarefas</strong>,{' '}
                  <strong>compromissos</strong>, <strong>lembretes</strong> e <strong>leads</strong>
                  . Você também pode usar o <strong>comando de voz</strong> no microfone abaixo!
                </p>
              </div>

              {/* Exemplos em destaque */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left pt-2">
                {suggestedPrompts.map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSendMessage(item.prompt)}
                    className="p-3.5 rounded-xl border border-white/10 bg-[#0F111A] hover:border-[#D4AF37]/40 hover:shadow-md transition-all group flex items-start gap-3 text-left"
                  >
                    <div className="p-2 rounded-lg bg-[#1B1F2A] group-hover:bg-[#D4AF37]/10 transition-colors">
                      {item.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="block text-xs font-bold text-[#F8FAFC] group-hover:text-[#D4AF37] transition-colors">
                        {item.label}
                      </span>
                      <p className="text-[11px] text-[#94A3B8] line-clamp-2 mt-0.5">
                        "{item.prompt}"
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* Histórico de Mensagens */
            <>
              {messages.map((msg, index) => {
                const isUser = msg.role === 'user'

                // Date separator check
                const currentDayKey = getMessageDayKey(msg.created)
                const prevMsg = index > 0 ? messages[index - 1] : null
                const prevDayKey = prevMsg ? getMessageDayKey(prevMsg.created) : null
                const isNewDay = index === 0 || currentDayKey !== prevDayKey
                const dateDividerLabel = isNewDay ? formatChatDateDivider(msg.created) : null

                // Format timestamp
                let formattedTime = ''
                if (msg.created) {
                  try {
                    const parsedDate = parseISO(msg.created.replace(' ', 'T'))
                    formattedTime = format(parsedDate, 'HH:mm', { locale: ptBR })
                  } catch {
                    formattedTime = ''
                  }
                }

                return (
                  <React.Fragment key={msg.id || index}>
                    {isNewDay && dateDividerLabel && (
                      <div className="flex items-center justify-center my-3 select-none">
                        <div className="flex items-center gap-2 max-w-full px-2">
                          <div className="h-px w-8 sm:w-16 bg-gradient-to-r from-transparent to-slate-300" />
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#161922] backdrop-blur-xs border border-white/10 shadow-2xs text-[11px] font-semibold text-[#94A3B8] tracking-wide">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]" />
                            <span className="truncate">{dateDividerLabel}</span>
                          </div>
                          <div className="h-px w-8 sm:w-16 bg-gradient-to-l from-transparent to-slate-300" />
                        </div>
                      </div>
                    )}

                    <div
                      className={`flex gap-3 max-w-3xl ${
                        isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'
                      }`}
                    >
                      {/* Avatar */}
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-white text-xs font-bold ${
                          isUser
                            ? 'bg-[#D4AF37] text-[#0B0C11]'
                            : 'bg-gradient-to-tr from-[#0F111A] to-[#1B1F2A] border border-[#D4AF37]/20 shadow-sm'
                        }`}
                      >
                        {isUser ? (
                          <User className="w-4 h-4" />
                        ) : (
                          <Headphones className="w-4 h-4 text-[#D4AF37]" />
                        )}
                      </div>

                      {/* Mensagem */}
                      <div
                        className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                          isUser
                            ? 'bg-[#D4AF37]/20 text-[#F8FAFC] border border-[#D4AF37]/30 rounded-tr-sm'
                            : 'bg-[#1B1F2A] text-[#F8FAFC] border border-white/10 rounded-tl-sm'
                        }`}
                      >
                        {isUser ? (
                          <div className="whitespace-pre-wrap font-sans text-[13px]">
                            {msg.content}
                          </div>
                        ) : (
                          <FormattedAgentMessage
                            content={msg.content}
                            className="font-sans text-[13px]"
                          />
                        )}

                        {/* Exibição de Citações / Fontes se houver */}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="mt-2.5 pt-2 border-t border-white/10 text-[11px] text-[#94A3B8] space-y-1">
                            <span className="font-semibold text-[#94A3B8] block">
                              Fontes consultadas:
                            </span>
                            {msg.citations.map((c, i) => (
                              <div key={i} className="bg-[#0F111A] p-1.5 rounded text-[10px]">
                                [{c.n}] {c.excerpt}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Timestamp below message content */}
                        {formattedTime && (
                          <div
                            className={`flex items-center justify-end text-[9px] mt-1 ${
                              isUser ? 'text-[#D4AF37]' : 'text-[#64748B]'
                            }`}
                          >
                            <span>{formattedTime}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </React.Fragment>
                )
              })}

              {/* Streaming Assistant Message */}
              {(streamingContent || activeToolName) && (
                <div className="flex gap-3 max-w-3xl mr-auto">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#0F111A] to-[#1B1F2A] border border-[#D4AF37]/20 text-[#D4AF37] flex items-center justify-center shrink-0">
                    <Headphones className="w-4 h-4 animate-pulse" />
                  </div>
                  <div className="rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm bg-[#1B1F2A] text-[#F8FAFC] border border-white/10 rounded-tl-sm space-y-2">
                    {/* Indicador de ferramenta em execução */}
                    {activeToolName && (
                      <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#0F111A] text-[#D4AF37] text-[11px] font-medium border border-white/10 animate-pulse">
                        <Zap className="w-3 h-3 text-[#D4AF37]" />
                        <span>Consultando banco ({activeToolName})...</span>
                      </div>
                    )}
                    {streamingContent ? (
                      <FormattedAgentMessage
                        content={streamingContent}
                        isStreaming
                        className="font-sans text-[13px]"
                      />
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-[#64748B] py-1">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
                        <span>Processando sua solicitação...</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="p-3 sm:p-4 bg-[#161922] border-t border-white/10 shrink-0">
          {/* Live Voice Indicator when listening */}
          {isListening && (
            <div className="max-w-4xl mx-auto mb-2 px-3 py-1.5 sm:py-2 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800 animate-fade-in">
              <div className="flex items-center gap-2 min-w-0">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-600" />
                </span>
                <span className="font-semibold shrink-0">Ouvindo:</span>
                <span className="italic truncate text-rose-950">
                  {interimTranscript ? `"${interimTranscript}"` : 'Fale claramente...'}
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={stopListening}
                className="h-6 px-2 text-rose-700 hover:bg-rose-100 text-xs shrink-0 font-medium"
              >
                Concluir
              </Button>
            </div>
          )}

          <div
            className={`w-full flex items-end gap-1.5 sm:gap-2.5 bg-[#0B0C11] border rounded-2xl p-2 sm:p-2.5 transition-all shadow-inner ${
              isListening
                ? 'border-rose-400 ring-2 ring-rose-400/30 bg-rose-50/20'
                : 'border-white/10 focus-within:border-[#D4AF37]/60 focus-within:ring-2 focus-within:ring-[#D4AF37]/20'
            }`}
          >
            <div className="flex-1 min-w-0">
              <textarea
                ref={textareaRef}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isListening
                    ? 'Ouvindo... sua fala será transcrita aqui e ficará editável antes de enviar.'
                    : 'Fale pelo microfone ou digite: tarefas atrasadas, agendar compromisso...'
                }
                className="block w-full resize-none border-0 outline-none focus:outline-none focus:ring-0 shadow-none text-sm max-h-44 min-h-[50px] sm:min-h-[52px] bg-transparent py-2.5 px-3 text-[#F8FAFC] placeholder:text-[#64748B] overflow-y-auto leading-relaxed"
                rows={1}
              />
            </div>

            {/* Voice Input Button */}
            <Button
              type="button"
              variant="ghost"
              onClick={handleVoiceToggle}
              title={
                !isSpeechSupported
                  ? 'Reconhecimento de voz não suportado neste navegador'
                  : isListening
                    ? 'Parar gravação de voz'
                    : 'Falar comando por voz'
              }
              className={`h-[50px] w-10 sm:h-[52px] sm:w-11 p-0 rounded-xl shrink-0 transition-all pb-0.5 ${
                isListening
                  ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse shadow-md shadow-rose-600/40'
                  : isSpeechSupported
                    ? 'text-[#94A3B8] hover:text-[#D4AF37] hover:bg-[#1B1F2A]'
                    : 'text-[#475569] hover:text-[#64748B] cursor-not-allowed opacity-60'
              }`}
            >
              {isListening ? (
                <MicOff className="w-4 h-4 sm:w-5 sm:h-5" />
              ) : (
                <Mic className="w-4 h-4 sm:w-5 sm:h-5" />
              )}
            </Button>

            {/* Send Button */}
            <Button
              type="button"
              onClick={() => handleSendMessage()}
              disabled={isLoading || !inputText.trim()}
              title="Enviar mensagem para a Íris"
              className="bg-emerald-600 hover:bg-emerald-500 text-white h-[50px] px-3.5 sm:h-[52px] sm:px-5 rounded-xl shrink-0 font-semibold shadow-md shadow-emerald-600/30 transition-all disabled:opacity-40 flex items-center justify-center gap-1.5"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span className="hidden md:inline text-xs sm:text-sm font-semibold">Enviar</span>
                </>
              )}
            </Button>
          </div>
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-[#64748B] max-w-4xl mx-auto mt-1.5 sm:mt-2 px-1">
            <span>
              Pressione <strong>Enter</strong> para enviar ou use o <strong>microfone</strong>
            </span>
            <span className="hidden sm:inline">Íris conectada em tempo real</span>
          </div>
        </div>
      </section>
    </div>
  )
}
