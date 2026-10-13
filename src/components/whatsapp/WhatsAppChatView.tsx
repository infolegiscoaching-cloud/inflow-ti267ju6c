import React, { useState, useEffect, useRef } from 'react'
import {
  Send,
  Phone,
  User,
  ShieldAlert,
  Search,
  MessageSquare,
  Clock,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Sparkles,
  RefreshCw,
  PhoneCall,
  UserCheck,
  Bot,
  Flame,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { UserAvatar } from '@/components/UserAvatar'
import { useToast } from '@/hooks/use-toast'
import { whatsappService } from '@/services/dataService'
import { normalizeOperatorName, parseMessageText } from '@/lib/formatters'
import type {
  WhatsAppNumberRecord,
  WhatsAppAssignmentRecord,
  WhatsAppMessageRecord,
  UserRecord,
} from '@/types'

interface WhatsAppChatViewProps {
  selectedNumber: WhatsAppNumberRecord
  activeAssignments: WhatsAppAssignmentRecord[]
  currentUser: UserRecord | null
  isGestor: boolean
  onOpenConfig: () => void
  onOpenAssign: () => void
}

export const WhatsAppChatView: React.FC<WhatsAppChatViewProps> = ({
  selectedNumber,
  activeAssignments,
  currentUser,
  isGestor,
  onOpenConfig,
  onOpenAssign,
}) => {
  const { toast } = useToast()
  const [messages, setMessages] = useState<WhatsAppMessageRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedContact, setSelectedContact] = useState<string | null>(null)
  const [newContactNumber, setNewContactNumber] = useState('')
  const [newContactName, setNewContactName] = useState('')
  const [messageInput, setMessageInput] = useState('')
  const [sending, setSending] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [isTestModeSending, setIsTestModeSending] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const hasCredentials = Boolean(
    (selectedNumber.evolution_server_url && selectedNumber.evolution_api_key) ||
    (selectedNumber.access_token && selectedNumber.phone_number_id),
  )

  // Identificar se o usuário atual está alocado neste número
  const myAssignment = activeAssignments.find((a) => a.user === currentUser?.id)
  const currentOperatorName = normalizeOperatorName(
    myAssignment?.operator_name || currentUser?.name || 'Operador',
  )
  const isAuthorizedToSendMessage = isGestor || Boolean(myAssignment)

  const loadMessages = async () => {
    try {
      setLoading(true)
      const list = await whatsappService.getMessages(selectedNumber.id)
      setMessages(list)

      // Se ainda não selecionou contato, pega o último se existir
      if (!selectedContact && list.length > 0) {
        setSelectedContact(list[list.length - 1].contact_number)
      }
    } catch (err) {
      console.error('Erro ao carregar mensagens:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadMessages()
    // Polling suave a cada 10s caso webhook receba algo
    const interval = setInterval(loadMessages, 10000)
    return () => clearInterval(interval)
  }, [selectedNumber.id])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, selectedContact])

  // Agrupar mensagens por contato externo
  const contactsMap = React.useMemo(() => {
    const map = new Map<
      string,
      {
        contactNumber: string
        contactName?: string
        lastMessage: WhatsAppMessageRecord
        total: number
      }
    >()

    messages.forEach((msg) => {
      const key = msg.contact_number
      const existing = map.get(key)
      if (!existing || new Date(msg.created) > new Date(existing.lastMessage.created)) {
        map.set(key, {
          contactNumber: key,
          contactName: msg.contact_name || existing?.contactName,
          lastMessage: msg,
          total: (existing?.total || 0) + 1,
        })
      } else {
        existing.total += 1
      }
    })

    return Array.from(map.values()).sort(
      (a, b) =>
        new Date(b.lastMessage.created).getTime() - new Date(a.lastMessage.created).getTime(),
    )
  }, [messages])

  // Filtrar contatos
  const filteredContacts = contactsMap.filter((c) => {
    const q = searchTerm.toLowerCase()
    return (
      c.contactNumber.toLowerCase().includes(q) ||
      (c.contactName && c.contactName.toLowerCase().includes(q)) ||
      c.lastMessage.text.toLowerCase().includes(q)
    )
  })

  // Mensagens do contato selecionado
  const currentConversationMessages = selectedContact
    ? messages.filter((m) => m.contact_number === selectedContact)
    : []

  const handleStartNewConversation = (e: React.FormEvent) => {
    e.preventDefault()
    let clean = newContactNumber.replace(/\D/g, '')
    if (!clean) {
      toast({
        title: 'Número inválido',
        description: 'Digite o telefone do cliente com DDD.',
        variant: 'destructive',
      })
      return
    }
    if (clean.length === 10 || clean.length === 11) {
      clean = '55' + clean
    }

    setSelectedContact(clean)
    setNewContactNumber('')
    setNewContactName('')
  }

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!messageInput.trim() || !selectedContact) return

    if (!isAuthorizedToSendMessage) {
      toast({
        title: 'Não autorizado para envio',
        description: 'Você precisa estar vinculado a este número de WhatsApp para responder.',
        variant: 'destructive',
      })
      return
    }

    setSending(true)
    const textToSend = messageInput.trim()

    try {
      if (hasCredentials) {
        // Envio REAL via WhatsApp Cloud API Meta
        const res = await whatsappService.sendMessage({
          whatsappNumberId: selectedNumber.id,
          contactNumber: selectedContact,
          text: textToSend,
          operatorName: currentOperatorName,
        })

        if (!res.success) {
          throw new Error(res.error || 'Falha ao enviar mensagem.')
        }

        toast({
          title: 'Mensagem enviada com sucesso!',
          description: `Identificada como ${currentOperatorName} e disparada via Meta WhatsApp API.`,
        })
      } else {
        // Modo com credenciais pendentes: registra no histórico com aviso amigável
        await whatsappService.saveLocalMessage({
          whatsappNumberId: selectedNumber.id,
          sector: selectedNumber.sector,
          direction: 'outbound',
          contactNumber: selectedContact,
          contactName: contactsMap.find((c) => c.contactNumber === selectedContact)?.contactName,
          text: textToSend,
          operatorUserId: currentUser?.id,
          operatorName: currentOperatorName,
        })

        toast({
          title: 'Mensagem registrada no histórico!',
          description: `Identificada como ${currentOperatorName}. O envio real ocorrerá assim que o gestor cadastrar as credenciais da Meta.`,
        })
      }

      setMessageInput('')
      await loadMessages()
    } catch (err: any) {
      toast({
        title: 'Não foi possível enviar',
        description:
          err.message || 'Verifique as configurações da WhatsApp Cloud API ou sua conexão.',
        variant: 'destructive',
      })
    } finally {
      setSending(false)
    }
  }

  // Simular recebimento de mensagem externa para testes da equipe
  const handleSimulateInbound = async () => {
    if (!selectedContact) return
    setIsTestModeSending(true)
    try {
      await whatsappService.saveLocalMessage({
        whatsappNumberId: selectedNumber.id,
        sector: selectedNumber.sector,
        direction: 'inbound',
        contactNumber: selectedContact,
        contactName:
          contactsMap.find((c) => c.contactNumber === selectedContact)?.contactName ||
          'Cliente Exemplo',
        text: 'Olá! Gostaria de tirar uma dúvida com a equipe da empresa.',
      })
      toast({
        title: 'Mensagem externa recebida!',
        description: 'Simulação de mensagem do cliente adicionada ao histórico.',
      })
      await loadMessages()
    } catch (e: any) {
      toast({
        title: 'Erro na simulação',
        description: e.message,
        variant: 'destructive',
      })
    } finally {
      setIsTestModeSending(false)
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-210px)] min-h-[580px] bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Banner de status da integração (real vs aguardando credenciais) */}
      {!hasCredentials && (
        <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border-b border-amber-200/80 px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-900 min-w-0">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            <div className="truncate">
              <strong className="font-semibold">Aguardando Credenciais da Evolution API:</strong>{' '}
              <span>
                Insira a URL e API Key do seu servidor da Evolution API. O histórico, Agente de IA e
                identificação de atendentes já estão ativos no sistema.
              </span>
            </div>
          </div>
          {isGestor && (
            <Button
              size="sm"
              variant="outline"
              onClick={onOpenConfig}
              className="text-xs h-7 border-amber-300 text-amber-900 bg-white hover:bg-amber-50 shrink-0"
            >
              Configurar Evolution API
            </Button>
          )}
        </div>
      )}

      {/* Grid Principal: Lista de Contatos à Esquerda + Janela de Atendimento à Direita */}
      <div className="flex-1 flex overflow-hidden">
        {/* Coluna de Contatos */}
        <div className="w-72 sm:w-80 border-r border-slate-200 flex flex-col bg-slate-50/70">
          {/* Header da lista de conversas */}
          <div className="p-3 border-b border-slate-200 bg-white space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Conversas do Setor
              </span>
              <button
                type="button"
                onClick={loadMessages}
                title="Recarregar mensagens"
                className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-100 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <Input
                placeholder="Buscar conversa ou telefone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="text-xs pl-8 h-8 bg-slate-50"
              />
            </div>
          </div>

          {/* Iniciar nova conversa com cliente */}
          <div className="p-3 border-b border-slate-200 bg-white/60">
            <details className="group">
              <summary className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer list-none flex items-center justify-between">
                <span>+ Iniciar conversa com número</span>
                <span className="group-open:rotate-180 transition-transform">▾</span>
              </summary>
              <form onSubmit={handleStartNewConversation} className="mt-2.5 space-y-2">
                <Input
                  placeholder="WhatsApp do cliente (DDD + Número)"
                  value={newContactNumber}
                  onChange={(e) => setNewContactNumber(e.target.value)}
                  className="text-xs h-7.5 bg-white"
                />
                <Button
                  type="submit"
                  size="sm"
                  className="w-full text-xs h-7 bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  Abrir Atendimento
                </Button>
              </form>
            </details>
          </div>

          {/* Lista de Contatos */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredContacts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                <MessageSquare className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                <p>Nenhuma conversa registrada neste número ainda.</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Inicie um atendimento acima ou aguarde mensagens externas.
                </p>
              </div>
            ) : (
              filteredContacts.map((contact) => {
                const isSelected = selectedContact === contact.contactNumber
                const lastMsg = contact.lastMessage
                const isOutbound = lastMsg.direction === 'outbound'
                const isHot = Boolean(lastMsg.interest_detected || lastMsg.needs_human_takeover)

                return (
                  <button
                    key={contact.contactNumber}
                    type="button"
                    onClick={() => setSelectedContact(contact.contactNumber)}
                    className={`w-full text-left p-3 flex items-start gap-2.5 transition-colors ${
                      isSelected
                        ? 'bg-indigo-50/80 border-r-4 border-indigo-600'
                        : isHot
                          ? 'bg-amber-50/50 hover:bg-amber-100/60'
                          : 'hover:bg-slate-100/70'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 font-bold text-xs ring-1 ${
                        isHot
                          ? 'bg-rose-100 text-rose-700 ring-rose-300'
                          : 'bg-emerald-100 text-emerald-700 ring-emerald-200'
                      }`}
                    >
                      {contact.contactName ? (
                        contact.contactName.charAt(0).toUpperCase()
                      ) : (
                        <Phone className="w-4 h-4" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="font-semibold text-xs text-slate-800 truncate">
                            {contact.contactName || contact.contactNumber}
                          </span>
                          {isHot && (
                            <span
                              className="text-[9px] bg-rose-500 text-white font-extrabold px-1 rounded flex items-center gap-0.5"
                              title="Interesse de contratação detectado"
                            >
                              <Flame className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {new Date(lastMsg.created).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate leading-snug">
                        {(() => {
                          const parsed = parseMessageText(
                            lastMsg.text,
                            lastMsg.operator_name,
                            lastMsg.is_ai_response,
                          )
                          if (isOutbound) {
                            const opName =
                              parsed.operatorName || (lastMsg.is_ai_response ? 'Íris' : 'Você')
                            return (
                              <>
                                <strong className="font-bold text-indigo-700">{opName}: </strong>
                                <span>{parsed.bodyText}</span>
                              </>
                            )
                          }
                          return <span>{parsed.bodyText}</span>
                        })()}
                      </p>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Janela de Atendimento / Histórico de Mensagens */}
        <div className="flex-1 flex flex-col bg-slate-50/40">
          {selectedContact ? (
            <>
              {/* Header da Conversa Ativa */}
              <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-sm ring-1 ring-emerald-200">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 leading-tight">
                      {contactsMap.find((c) => c.contactNumber === selectedContact)?.contactName ||
                        selectedContact}
                    </h3>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span>{selectedContact}</span>
                      <span>•</span>
                      <span className="text-indigo-600 font-medium">
                        Linha: {selectedNumber.sector}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Identificação de quem está atendendo no momento */}
                <div className="flex items-center gap-2">
                  <div className="text-right hidden sm:block">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      Atendente Atual
                    </span>
                    <span className="text-xs font-bold text-indigo-700">{currentOperatorName}</span>
                  </div>
                  {isAuthorizedToSendMessage ? (
                    <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">
                      Autorizado
                    </Badge>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={onOpenAssign}
                      className="text-xs h-7 text-indigo-600 border-indigo-200"
                    >
                      Assumir Linha
                    </Button>
                  )}
                </div>
              </div>

              {/* Mensagens do Histórico com Identificação de Atendente */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:16px_16px]">
                {currentConversationMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
                    <PhoneCall className="w-10 h-10 text-emerald-500 mb-2 opacity-60" />
                    <p className="text-xs font-medium text-slate-700">
                      Atendimento iniciado com {selectedContact}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1 max-w-sm">
                      Escreva a primeira mensagem abaixo. O nome do colaborador (
                      <strong>{currentOperatorName}</strong>) será incluído automaticamente no
                      histórico.
                    </p>
                  </div>
                ) : (
                  currentConversationMessages.map((msg) => {
                    const isOutbound = msg.direction === 'outbound'
                    const dateFormatted = new Date(msg.created).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isOutbound ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] sm:max-w-md rounded-2xl px-4 py-2.5 shadow-xs relative text-xs ${
                            isOutbound
                              ? 'bg-emerald-600 text-white rounded-tr-xs'
                              : 'bg-white text-slate-800 border border-slate-200/90 rounded-tl-xs'
                          }`}
                        >
                          {/* Identificação de quem falou */}
                          <div
                            className={`flex items-center justify-between gap-3 text-[10px] font-bold mb-1 pb-1 border-b ${
                              isOutbound
                                ? 'text-emerald-100 border-emerald-500/50'
                                : 'text-slate-500 border-slate-100'
                            }`}
                          >
                            <span className="flex items-center gap-1">
                              {isOutbound ? (
                                msg.is_ai_response ? (
                                  <>
                                    <Bot className="w-3 h-3 text-emerald-200" />
                                    <span>Atendente Virtual — Íris</span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="w-3 h-3 text-emerald-200" />
                                    <span>
                                      {normalizeOperatorName(msg.operator_name) ||
                                        'Atendente da Empresa'}
                                    </span>
                                  </>
                                )
                              ) : (
                                <>
                                  <User className="w-3 h-3 text-slate-400" />
                                  <span>{msg.contact_name || msg.contact_number}</span>
                                  {msg.interest_detected && (
                                    <span className="bg-rose-100 text-rose-700 text-[9px] font-bold px-1.5 py-0.2 rounded ml-1 flex items-center gap-0.5">
                                      <Flame className="w-2.5 h-2.5 text-rose-600" />
                                      Interesse Detectado
                                    </span>
                                  )}
                                </>
                              )}
                            </span>
                            <span className="opacity-80 font-normal">{dateFormatted}</span>
                          </div>

                          {/* Conteúdo da Mensagem com remetente em negrito e sem colchetes */}
                          {(() => {
                            const parsed = parseMessageText(
                              msg.text,
                              msg.operator_name,
                              msg.is_ai_response,
                            )
                            return (
                              <p className="whitespace-pre-wrap leading-relaxed break-words text-xs">
                                {isOutbound && (parsed.hasOperatorPrefix || parsed.operatorName) ? (
                                  <>
                                    <strong
                                      className={`font-bold ${
                                        isOutbound ? 'text-white' : 'text-slate-900'
                                      }`}
                                    >
                                      {parsed.operatorName ||
                                        (msg.is_ai_response ? 'Íris' : 'Atendente')}
                                      :{' '}
                                    </strong>
                                    <span>{parsed.bodyText}</span>
                                  </>
                                ) : (
                                  <span>{parsed.bodyText}</span>
                                )}
                              </p>
                            )
                          })()}

                          {/* Status de Entrega (para outbound) */}
                          {isOutbound && (
                            <div className="flex items-center justify-end gap-1 mt-1 text-[9px] text-emerald-100 opacity-90">
                              {msg.delivery_status === 'failed' ? (
                                <span className="text-rose-200 flex items-center gap-0.5">
                                  <AlertCircle className="w-2.5 h-2.5" /> Falha no envio
                                </span>
                              ) : msg.delivery_status === 'delivered' ||
                                msg.delivery_status === 'read' ? (
                                <span className="flex items-center gap-0.5">
                                  <CheckCircle2 className="w-2.5 h-2.5" /> Entregue
                                </span>
                              ) : (
                                <span>Enviada</span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Subtexto discreto de auditoria para equipe */}
                        {isOutbound && (msg.operator_name || msg.is_ai_response) && (
                          <span className="text-[10px] text-slate-400 mt-0.5 mr-1">
                            Atendido por:{' '}
                            {normalizeOperatorName(msg.operator_name, msg.is_ai_response)}
                          </span>
                        )}
                      </div>
                    )
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Caixa de Composição e Envio */}
              <div className="p-3 bg-white border-t border-slate-200">
                {isAuthorizedToSendMessage ? (
                  <form onSubmit={handleSendMessage} className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                      <span>
                        Enviando como:{' '}
                        <strong className="text-indigo-600 font-bold">
                          {currentOperatorName}:
                        </strong>{' '}
                        pelo número oficial do setor {selectedNumber.sector}
                      </span>
                      {!hasCredentials && (
                        <button
                          type="button"
                          onClick={handleSimulateInbound}
                          disabled={isTestModeSending}
                          className="text-[10px] text-indigo-600 hover:underline"
                        >
                          + Simular resposta do cliente
                        </button>
                      )}
                    </div>
                    <div className="flex items-end gap-2">
                      <Textarea
                        rows={2}
                        placeholder={`Digite sua mensagem como ${currentOperatorName}...`}
                        value={messageInput}
                        onChange={(e) => setMessageInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault()
                            handleSendMessage(e)
                          }
                        }}
                        className="text-xs resize-none bg-slate-50 focus:bg-white"
                      />
                      <Button
                        type="submit"
                        disabled={sending || !messageInput.trim()}
                        className="h-14 px-4 bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                      >
                        <Send className="w-4 h-4" />
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="p-3 bg-slate-100 rounded-xl text-xs text-slate-600 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-slate-800">
                        Você não está vinculado a este número
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Cadastre seu nome nesta linha para responder as mensagens em nome da
                        empresa.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={onOpenAssign}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs"
                    >
                      Assumir Atendimento
                    </Button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-400">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3 shadow-xs">
                <Phone className="w-8 h-8" />
              </div>
              <h4 className="text-base font-bold text-slate-800">
                Atendimento WhatsApp • Setor {selectedNumber.sector}
              </h4>
              <p className="text-xs text-slate-500 max-w-md mt-1">
                Selecione uma conversa ao lado para visualizar o histórico de mensagens e responder,
                ou cadastre novos colaboradores na equipe deste número.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
