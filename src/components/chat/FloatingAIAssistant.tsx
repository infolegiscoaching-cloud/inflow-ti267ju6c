import React, { useState } from 'react'
import { Sparkles, MessageSquare, X, Send, Bot, Loader2, ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { agentChatService } from '@/services/agentChatService'
import type { DisplayMessage } from '@/lib/skipAi'
import { useToast } from '@/hooks/use-toast'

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
  const { toast } = useToast()

  const handleSend = async () => {
    const text = input.trim()
    if (!text || isLoading) return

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
        title: 'Assistente IA',
        description: err?.message || 'Erro ao comunicar com o assistente.',
        variant: 'destructive',
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="fixed bottom-20 md:bottom-6 right-6 z-40">
      {!isOpen ? (
        <button
          onClick={() => setIsOpen(true)}
          className="group flex items-center gap-2.5 px-4 py-3 bg-gradient-to-r from-purple-600 via-indigo-600 to-indigo-700 hover:from-purple-500 hover:to-indigo-600 text-white rounded-full shadow-xl shadow-indigo-600/30 hover:shadow-indigo-600/50 hover:scale-105 active:scale-95 transition-all duration-300 font-semibold text-xs tracking-wide border border-white/20"
        >
          <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center">
            <Sparkles className="w-3.5 h-3.5 text-white animate-pulse" />
          </div>
          <span>Assistente IA</span>
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
        </button>
      ) : (
        <div className="w-[360px] sm:w-[420px] h-[520px] bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-fade-in">
          {/* Header */}
          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-purple-500 to-indigo-500 flex items-center justify-center text-white">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold leading-tight">Assistente Inflow</h4>
                <p className="text-[10px] text-indigo-300">Agente Nativo de IA</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {onOpenFullModule && (
                <button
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
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                title="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Info */}
          <div className="bg-indigo-50/70 px-3 py-1.5 border-b border-indigo-100 text-[11px] text-indigo-800 flex items-center justify-between">
            <span>Conectado a tarefas, agenda e leads</span>
            <span className="font-semibold text-emerald-600">● Ativo</span>
          </div>

          {/* Messages Body */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-slate-50 text-xs">
            {messages.length === 0 && !streaming ? (
              <div className="text-center py-8 text-slate-500 space-y-2">
                <Bot className="w-8 h-8 text-indigo-500 mx-auto opacity-70" />
                <p className="font-semibold text-slate-700">Como posso ajudar?</p>
                <p className="text-[11px] px-4">
                  "Quais tarefas estão atrasadas?", "Quantos leads temos?", ou "Agende um
                  compromisso amanhã às 9h".
                </p>
              </div>
            ) : (
              <>
                {messages.map((m, idx) => (
                  <div
                    key={m.id || idx}
                    className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-indigo-600 text-white rounded-tr-xs'
                          : 'bg-white border border-slate-200 text-slate-800 rounded-tl-xs shadow-xs'
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{m.content}</div>
                    </div>
                  </div>
                ))}

                {streaming && (
                  <div className="flex justify-start">
                    <div className="max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed bg-white border border-slate-200 text-slate-800 rounded-tl-xs shadow-xs">
                      <div className="whitespace-pre-wrap">{streaming}</div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Input Footer */}
          <div className="p-2.5 bg-white border-t border-slate-200">
            <div className="flex items-center gap-1.5 bg-slate-100 rounded-xl px-2.5 py-1.5 border border-slate-200 focus-within:border-indigo-500">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleSend()
                  }
                }}
                placeholder="Pergunte ao assistente..."
                className="flex-1 bg-transparent border-0 outline-none text-xs text-slate-800 placeholder:text-slate-400"
              />
              <Button
                size="sm"
                onClick={handleSend}
                disabled={isLoading || !input.trim()}
                className="h-7 w-7 p-0 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shrink-0"
              >
                {isLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3 h-3" />
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
