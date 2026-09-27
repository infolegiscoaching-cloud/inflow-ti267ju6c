import React, { useState, useRef, useEffect } from 'react'
import { Headphones, X, Send, Loader2, ArrowUpRight, Mic, MicOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { agentChatService } from '@/services/agentChatService'
import { useSpeechToText } from '@/hooks/use-speech-to-text'
import type { DisplayMessage } from '@/lib/skipAi'
import { useToast } from '@/hooks/use-toast'
import { getMessageDayKey, formatChatDateDivider } from '@/lib/formatters'
import { FormattedAgentMessage } from '@/components/chat/FormattedAgentMessage'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface FloatingAIAssistantProps {
  onOpenFullModule?: () => void
}

export const FloatingAIAssistant: React.FC<FloatingAIAssistantProps> = ({ onOpenFullModule }) => {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<DisplayMessage[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [streaming, setStreaming] = useState('')
  const [conversationId, setConversationId] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const { toast } = useToast()

  // Auto-resize textarea to fit content comfortably up to max height
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    const newHeight = Math.min(Math.max(el.scrollHeight, 40), 120)
    el.style.height = `${newHeight}px`
  }, [input])

  // Voice recognition via Web Speech API
  const {
    isListening,
    isSupported: isSpeechSupported,
    interimTranscript,
    stopListening,
    toggleListening,
  } = useSpeechToText({
    lang: 'pt-BR',
    continuous: true,
    interimResults: true,
    onResult: (text, isFinal) => {
      if (isFinal) {
        setInput((prev) => {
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

  const handleSend = async () => {
    const text = input.trim()
    if (!text || isLoading) return

    if (isListening) {
      stopListening()
    }

    setInput('')
    setIsLoading(true)
    setStreaming('')

    const userMsg: DisplayMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      created: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, userMsg])

    try {
      let accum = ''
      const result = await agentChatService.sendMessage({
        message: text,
        conversationId: conversationId,
        onChunk: (_delta, full) => {
          accum = full
          setStreaming(full)
        },
      })

      const asstMsg: DisplayMessage = {
        id: result.messageId || `a-${Date.now()}`,
        role: 'assistant',
        content: result.content || accum,
        citations: result.citations,
        created: new Date().toISOString(),
      }

      setMessages((prev) => [...prev, asstMsg])
      setStreaming('')
      if (result.conversationId) {
        setConversationId(result.conversationId)
      }
    } catch (err: any) {
      toast({
        title: 'Secretária Infolegis',
        description: err?.message || 'Erro ao comunicar com a secretária.',
        variant: 'destructive',
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="fixed bottom-20 md:bottom-6 right-3 sm:right-6 z-40">
      {!isOpen ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              aria-label="Secretária Infolegis"
              className="group relative flex items-center justify-center w-13 h-13 sm:w-14 sm:h-14 bg-gradient-to-tr from-purple-600 via-indigo-600 to-indigo-700 hover:from-purple-500 hover:to-indigo-600 text-white rounded-full shadow-xl shadow-indigo-600/35 hover:shadow-indigo-600/55 hover:scale-105 active:scale-95 transition-all duration-300 border border-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <Headphones className="w-6 h-6 text-white group-hover:scale-110 transition-transform" />
              <span className="absolute top-1 right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-400 border-2 border-indigo-700" />
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent
            side="left"
            sideOffset={10}
            className="bg-slate-900 text-white border-slate-700 text-xs font-semibold px-3 py-1.5 shadow-lg"
          >
            Secretária Infolegis
          </TooltipContent>
        </Tooltip>
      ) : (
        <div className="fixed inset-x-2 bottom-18 top-16 sm:static sm:inset-auto w-auto sm:w-[420px] max-w-[calc(100vw-16px)] h-auto sm:h-[540px] max-h-[calc(100dvh-90px)] bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-fade-in z-50">
          {/* Header */}
          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-purple-500 to-indigo-500 flex items-center justify-center text-white shadow-sm">
                <Headphones className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold leading-tight">Secretária Infolegis</h4>
                <p className="text-[10px] text-indigo-300">Assistente Executiva Nativa</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {onOpenFullModule && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false)
                    onOpenFullModule()
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                  title="Abrir em tela cheia"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                title="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Info */}
          <div className="bg-indigo-50/70 px-3 py-1.5 border-b border-indigo-100 text-[11px] text-indigo-800 flex items-center justify-between shrink-0">
            <span>Conectada a tarefas, checklists, agenda e leads</span>
            <span className="font-semibold text-emerald-600">● Ativo</span>
          </div>
          {/* Messages Body */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-slate-50 text-xs min-h-0">
            {messages.length === 0 && !streaming ? (
              <div className="text-center py-6 text-slate-500 space-y-2">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                  <Headphones className="w-5 h-5" />
                </div>
                <p className="font-semibold text-slate-700">Olá! Sou a Secretária Infolegis</p>
                <p className="text-[11px] px-4 text-slate-500">
                  Fale pelo microfone ou digite: "Quantas tarefas tenho?", "O que tem na agenda?",
                  "Como funciona o quadro de tarefas?" ou "Quais checklists temos?".
                </p>{' '}
              </div>
            ) : (
              <>
                {messages.map((m, idx) => {
                  const isUser = m.role === 'user'
                  const currentDayKey = getMessageDayKey(m.created)
                  const prevMsg = idx > 0 ? messages[idx - 1] : null
                  const prevDayKey = prevMsg ? getMessageDayKey(prevMsg.created) : null
                  const isNewDay = idx === 0 || currentDayKey !== prevDayKey
                  const dateDividerLabel = isNewDay ? formatChatDateDivider(m.created) : null

                  let timeStr = ''
                  if (m.created) {
                    try {
                      timeStr = format(parseISO(m.created.replace(' ', 'T')), 'HH:mm', {
                        locale: ptBR,
                      })
                    } catch {
                      timeStr = ''
                    }
                  }

                  return (
                    <React.Fragment key={m.id || idx}>
                      {isNewDay && dateDividerLabel && (
                        <div className="flex items-center justify-center my-2 select-none">
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-200/80 text-[10px] font-semibold text-slate-600">
                            {dateDividerLabel}
                          </span>
                        </div>
                      )}
                      <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                            isUser
                              ? 'bg-indigo-600 text-white rounded-tr-xs'
                              : 'bg-white border border-slate-200 text-slate-800 rounded-tl-xs shadow-xs'
                          }`}
                        >
                          {isUser ? (
                            <div className="whitespace-pre-wrap">{m.content}</div>
                          ) : (
                            <FormattedAgentMessage content={m.content} className="text-xs" />
                          )}
                          {timeStr && (
                            <div
                              className={`flex items-center justify-end text-[9px] mt-0.5 ${
                                isUser ? 'text-indigo-200' : 'text-slate-400'
                              }`}
                            >
                              <span>{timeStr}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </React.Fragment>
                  )
                })}

                {streaming && (
                  <div className="flex justify-start">
                    <div className="max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed bg-white border border-slate-200 text-slate-800 rounded-tl-xs shadow-xs">
                      <FormattedAgentMessage content={streaming} isStreaming className="text-xs" />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Input Footer */}
          <div className="p-2.5 bg-white border-t border-slate-200 shrink-0">
            {/* Live voice feedback in floating panel */}
            {isListening && (
              <div className="mb-2 px-2.5 py-1.5 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between text-[11px] text-rose-800 animate-fade-in">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-600" />
                  </span>
                  <span className="italic truncate">
                    {interimTranscript ? `"${interimTranscript}"` : 'Gravando voz...'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={stopListening}
                  className="text-[10px] font-bold text-rose-700 hover:underline shrink-0 ml-1"
                >
                  Parar
                </button>
              </div>
            )}

            <div
              className={`flex items-end gap-1.5 bg-slate-50 rounded-xl px-2.5 py-1.5 border transition-all ${
                isListening
                  ? 'border-rose-400 ring-2 ring-rose-400/30 bg-rose-50/20'
                  : 'border-slate-200 focus-within:border-indigo-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-500/20'
              }`}
            >
              <div className="flex-1 min-w-0">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      handleSend()
                    }
                  }}
                  placeholder={
                    isListening
                      ? 'Ouvindo... edite o texto antes de enviar'
                      : 'Fale pelo microfone ou digite...'
                  }
                  className="block w-full bg-transparent border-0 outline-none text-base sm:text-xs text-slate-800 placeholder:text-slate-400 px-1 py-1 resize-none min-h-[40px] max-h-28 overflow-y-auto leading-relaxed"
                />
              </div>

              {/* Voice button */}
              <button
                type="button"
                onClick={handleVoiceToggle}
                title={
                  !isSpeechSupported
                    ? 'Reconhecimento de voz não suportado neste navegador'
                    : isListening
                      ? 'Parar gravação de voz'
                      : 'Falar comando por voz'
                }
                className={`h-9 w-9 rounded-lg flex items-center justify-center transition-all shrink-0 mb-0.5 ${
                  isListening
                    ? 'bg-rose-600 text-white animate-pulse shadow-sm'
                    : isSpeechSupported
                      ? 'text-slate-500 hover:text-indigo-600 hover:bg-white'
                      : 'text-slate-300 cursor-not-allowed opacity-60'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              {/* Send button */}
              <Button
                size="sm"
                onClick={handleSend}
                disabled={isLoading || !input.trim()}
                title="Enviar mensagem"
                className="h-9 w-9 p-0 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shrink-0 shadow-sm mb-0.5 transition-all disabled:opacity-50"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
