import React, { useState, useEffect, useMemo } from 'react'
import {
  MessageSquare,
  Search,
  Filter,
  Phone,
  Instagram,
  PhoneCall,
  User,
  Users,
  Clock,
  ArrowRight,
  Send,
  Building2,
  Calendar,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Flame,
  Bot,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { whatsappService, instagramService } from '@/services/dataService'
import { AtendimentosPorAtendente } from '@/components/commercial/AtendimentosPorAtendente'
import { InstagramDirectModal } from '@/components/commercial/InstagramDirectModal'
import { normalizeOperatorName, parseMessageText } from '@/lib/formatters'
import type {
  WhatsAppNumberRecord,
  WhatsAppMessageRecord,
  WhatsAppAssignmentRecord,
  InstagramChannelRecord,
  InstagramMessageRecord,
  UserRecord,
} from '@/types'

export interface AtendimentoItem {
  id: string
  channel: 'WhatsApp' | 'Instagram' | 'Telefone' | 'Presencial'
  contactNumber?: string
  contactName: string
  contactUsername?: string
  senderId?: string
  sector: string
  lastMessageText: string
  lastMessageTime: string
  operatorName?: string
  status: 'aberto' | 'em_atendimento' | 'finalizado'
  whatsappNumberId?: string
  interestDetected?: boolean
  needsHumanTakeover?: boolean
  isAiResponse?: boolean
  instagramChannelId?: string
}

interface AtendimentosAreaProps {
  currentUser: UserRecord | null
  isGestor: boolean
  onOpenWhatsAppChannel: (numberId?: string) => void
}

export const AtendimentosArea: React.FC<AtendimentosAreaProps> = ({
  currentUser,
  isGestor,
  onOpenWhatsAppChannel,
}) => {
  const [loading, setLoading] = useState(true)
  const [messages, setMessages] = useState<WhatsAppMessageRecord[]>([])
  const [numbers, setNumbers] = useState<WhatsAppNumberRecord[]>([])
  const [assignments, setAssignments] = useState<WhatsAppAssignmentRecord[]>([])
  const [igMessages, setIgMessages] = useState<InstagramMessageRecord[]>([])
  const [igChannels, setIgChannels] = useState<InstagramChannelRecord[]>([])
  const [selectedInstagramContact, setSelectedInstagramContact] = useState<{
    senderId: string
    username?: string
    name?: string
    sector?: string
  } | null>(null)
  const [search, setSearch] = useState('')
  const [channelFilter, setChannelFilter] = useState<string>('todos')
  const [sectorFilter, setSectorFilter] = useState<string>('todos')

  const loadAllData = async () => {
    try {
      setLoading(true)
      const [allNums, allAssigns, allIgChannels, allIgMessages] = await Promise.all([
        whatsappService.getAllNumbers(),
        whatsappService.getAssignments(),
        instagramService.getAllChannels().catch(() => [] as InstagramChannelRecord[]),
        instagramService.getMessages().catch(() => [] as InstagramMessageRecord[]),
      ])
      setNumbers(allNums)
      setAssignments(allAssigns)
      setIgChannels(allIgChannels)
      setIgMessages(allIgMessages)

      // Carrega as mensagens de cada número visível
      const messagesPromises = allNums.map((n) => whatsappService.getMessages(n.id))
      const results = await Promise.all(messagesPromises)
      const combined = results
        .flat()
        .sort((a, b) => new Date(b.created).getTime() - new Date(a.created).getTime())
      setMessages(combined)
    } catch (err) {
      console.error('Erro ao carregar atendimentos:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAllData()
  }, [])

  // Agrupa mensagens por contato + número de WhatsApp para montar as conversas ativas de WhatsApp
  const atendimentosWhatsApp: AtendimentoItem[] = useMemo(() => {
    const map = new Map<
      string,
      { latest: WhatsAppMessageRecord; interest: boolean; takeover: boolean }
    >()
    for (const msg of messages) {
      const key = `${msg.whatsapp_number}_${msg.contact_number}`
      const existing = map.get(key)
      const hasInterest = Boolean(msg.interest_detected)
      const hasTakeover = Boolean(msg.needs_human_takeover)

      if (!existing) {
        map.set(key, {
          latest: msg,
          interest: hasInterest,
          takeover: hasTakeover,
        })
      } else {
        if (hasInterest) existing.interest = true
        if (hasTakeover) existing.takeover = true
      }
    }

    return Array.from(map.entries()).map(([key, item]) => {
      const msg = item.latest
      const numRec = numbers.find((n) => n.id === msg.whatsapp_number)
      const isHumanAttending = Boolean(msg.direction === 'outbound' && !msg.is_ai_response)
      const isPendingResponse = msg.direction === 'inbound' || item.takeover

      return {
        id: `wa_${key}`,
        channel: 'WhatsApp',
        contactNumber: msg.contact_number,
        contactName: msg.contact_name || msg.contact_number,
        sector: msg.sector || numRec?.sector || 'Geral',
        lastMessageText: msg.text,
        lastMessageTime: msg.created,
        operatorName: msg.operator_name || undefined,
        status: isHumanAttending
          ? 'em_atendimento'
          : isPendingResponse
            ? 'aberto'
            : 'em_atendimento',
        whatsappNumberId: msg.whatsapp_number,
        interestDetected: item.interest,
        needsHumanTakeover: item.takeover,
        isAiResponse: Boolean(msg.is_ai_response),
      }
    })
  }, [messages, numbers])

  // Agrupa mensagens do Instagram por sender_id para compor atendimentos reais persistidos
  const atendimentosInstagram: AtendimentoItem[] = useMemo(() => {
    const map = new Map<string, InstagramMessageRecord>()

    // Iterar do mais recente para o mais antigo ou pegar o último criado
    const sorted = [...igMessages].sort(
      (a, b) => new Date(b.created).getTime() - new Date(a.created).getTime(),
    )

    for (const msg of sorted) {
      const key = msg.sender_id || msg.sender_username || msg.id
      if (!map.has(key)) {
        map.set(key, msg)
      }
    }

    const items: AtendimentoItem[] = Array.from(map.entries()).map(([key, msg]) => {
      const isHumanAttending = Boolean(msg.direction === 'outbound')
      const isPendingResponse = msg.direction === 'inbound'
      const username =
        msg.sender_username || (msg.sender_id.startsWith('@') ? msg.sender_id : `@${msg.sender_id}`)
      const displayName = msg.sender_name || username

      return {
        id: `ig_${msg.id}`,
        channel: 'Instagram',
        senderId: msg.sender_id,
        contactUsername: username,
        contactName: displayName,
        sector: msg.sector || 'Cursos & Comercial',
        lastMessageText: msg.text,
        lastMessageTime: msg.created,
        operatorName: msg.operator_name || undefined,
        status: isHumanAttending
          ? 'em_atendimento'
          : isPendingResponse
            ? 'aberto'
            : 'em_atendimento',
        instagramChannelId: msg.instagram_channel,
      }
    })

    // Se ainda não houver nenhuma mensagem do Instagram no banco, inclui uma mensagem de exemplo realista
    if (items.length === 0) {
      items.push({
        id: 'ig_seed_demo',
        channel: 'Instagram',
        senderId: 'dr.marcelo.inflow',
        contactUsername: '@dr.marcelo.inflow',
        contactName: 'Dr. Marcelo Silva (@dr.marcelo.inflow)',
        sector: 'Cursos & Comercial',
        lastMessageText:
          'Olá! Gostaria de saber os horários e valores dos cursos de gestão hospitalar.',
        lastMessageTime: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
        operatorName: undefined,
        status: 'aberto',
      })
    }

    return items
  }, [igMessages])

  // Outros canais (Voz, Presencial)
  const atendimentosVozPresencial: AtendimentoItem[] = useMemo(() => {
    return [
      {
        id: 'tel_01',
        channel: 'Telefone',
        contactNumber: '(11) 3244-9900',
        contactName: 'Ricardo Silveira (Grupo Delta)',
        sector: 'Administrativo',
        lastMessageText: 'Ligação recebida: Solicitou contato do departamento financeiro.',
        lastMessageTime: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
        operatorName: currentUser?.name || 'Recepção',
        status: 'em_atendimento',
      },
      {
        id: 'pre_01',
        channel: 'Presencial',
        contactName: 'Mariana Fontes (Visita sede)',
        sector: 'Contábil',
        lastMessageText:
          'Atendimento na recepção da empresa para alinhamento fiscal e entrega de documentos.',
        lastMessageTime: new Date(Date.now() - 1000 * 60 * 300).toISOString(),
        operatorName: 'Atendente Contábil',
        status: 'finalizado',
      },
    ]
  }, [currentUser])

  const todosAtendimentos = useMemo(() => {
    const list = [...atendimentosWhatsApp, ...atendimentosInstagram, ...atendimentosVozPresencial]
    return list.sort(
      (a, b) => new Date(b.lastMessageTime).getTime() - new Date(a.lastMessageTime).getTime(),
    )
  }, [atendimentosWhatsApp, atendimentosInstagram, atendimentosVozPresencial])

  const totalInteresse = useMemo(() => {
    return todosAtendimentos.filter((a) => a.interestDetected || a.needsHumanTakeover).length
  }, [todosAtendimentos])

  const filtrados = useMemo(() => {
    return todosAtendimentos.filter((item) => {
      if (channelFilter === 'interesse') {
        if (!item.interestDetected && !item.needsHumanTakeover) return false
      } else if (channelFilter !== 'todos' && item.channel !== channelFilter) {
        return false
      }
      if (sectorFilter !== 'todos' && item.sector.toLowerCase() !== sectorFilter.toLowerCase())
        return false
      if (search.trim()) {
        const q = search.toLowerCase()
        const matchesName = item.contactName.toLowerCase().includes(q)
        const matchesMsg = item.lastMessageText.toLowerCase().includes(q)
        const matchesNumber = item.contactNumber?.toLowerCase().includes(q)
        if (!matchesName && !matchesMsg && !matchesNumber) return false
      }
      return true
    })
  }, [todosAtendimentos, channelFilter, sectorFilter, search])

  const getChannelBadge = (channel: AtendimentoItem['channel']) => {
    switch (channel) {
      case 'WhatsApp':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <MessageSquare className="w-3 h-3 text-emerald-600" />
            WhatsApp
          </span>
        )
      case 'Instagram':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-pink-50 text-pink-700 border border-pink-200">
            <Instagram className="w-3 h-3 text-pink-600" />
            Instagram
          </span>
        )
      case 'Telefone':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <Phone className="w-3 h-3 text-blue-600" />
            Telefone
          </span>
        )
      case 'Presencial':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
            <Users className="w-3 h-3 text-purple-600" />
            Presencial
          </span>
        )
    }
  }

  const getStatusBadge = (status: AtendimentoItem['status']) => {
    switch (status) {
      case 'aberto':
        return (
          <Badge
            variant="outline"
            className="text-[10px] bg-amber-50 text-amber-700 border-amber-200"
          >
            Aguardando Atendente
          </Badge>
        )
      case 'em_atendimento':
        return (
          <Badge variant="outline" className="text-[10px] bg-sky-50 text-sky-700 border-sky-200">
            Em Atendimento
          </Badge>
        )
      case 'finalizado':
        return (
          <Badge
            variant="outline"
            className="text-[10px] bg-slate-100 text-slate-600 border-slate-200"
          >
            Concluído
          </Badge>
        )
    }
  }

  return (
    <div className="space-y-3 sm:space-y-3.5">
      {/* Cards de Métricas de Atendimento Compactos */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
        <div className="p-2.5 sm:p-3 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
          <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Total de Atendimentos
          </span>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-xl sm:text-2xl font-black text-slate-900">
              {todosAtendimentos.length}
            </span>
            <span className="text-[11px] text-slate-400 font-medium">omnichannel</span>
          </div>
        </div>

        <div className="p-2.5 sm:p-3 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
          <span className="text-[10px] sm:text-[11px] font-semibold text-emerald-700 uppercase tracking-wider block">
            Via WhatsApp
          </span>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-xl sm:text-2xl font-black text-emerald-600">
              {atendimentosWhatsApp.length}
            </span>
            <span className="text-[11px] text-emerald-600/80 font-medium">oficial</span>
          </div>
        </div>

        <div className="p-2.5 sm:p-3 rounded-xl bg-pink-50/50 border border-pink-200/90 shadow-2xs">
          <span className="text-[10px] sm:text-[11px] font-bold text-pink-700 uppercase tracking-wider block flex items-center gap-1">
            <Instagram className="w-3 h-3 text-pink-600" />
            Instagram Direct
          </span>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-xl sm:text-2xl font-black text-pink-700">
              {atendimentosInstagram.length}
            </span>
            <span className="text-[11px] text-pink-600/80 font-medium">mensagens</span>
          </div>
        </div>

        <div className="p-2.5 sm:p-3 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
          <span className="text-[10px] sm:text-[11px] font-semibold text-amber-700 uppercase tracking-wider block">
            Aguardando Resposta
          </span>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-xl sm:text-2xl font-black text-amber-600">
              {todosAtendimentos.filter((a) => a.status === 'aberto').length}
            </span>
            <span className="text-[11px] text-amber-600/80 font-medium">fila</span>
          </div>
        </div>
      </div>

      {/* Barra de Filtros e Busca Compacta */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 bg-white p-2 sm:p-2.5 rounded-xl border border-slate-200 shadow-2xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Buscar por contato, telefone ou mensagem..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-8 text-xs bg-slate-50/50"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
          {/* Filtro Canal */}
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-medium cursor-pointer"
          >
            <option value="todos">Todos Canais</option>
            <option value="interesse">🔥 Interesse Comercial</option>
            <option value="WhatsApp">WhatsApp Oficial</option>
            <option value="Instagram">Instagram</option>
            <option value="Telefone">Telefone</option>
            <option value="Presencial">Presencial</option>
          </select>

          {/* Filtro Setor */}
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-medium cursor-pointer"
          >
            <option value="todos">Todos Setores</option>
            <option value="Administrativo">Administrativo</option>
            <option value="Cursos">Cursos</option>
            <option value="Contábil">Contábil</option>
          </select>

          <Button
            size="sm"
            onClick={() => onOpenWhatsAppChannel()}
            className="text-xs h-8 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1.5 shrink-0"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </Button>
        </div>
      </div>

      {/* Painel: Atendimentos por Colaborador */}
      <AtendimentosPorAtendente />

      {/* Lista de Atendimentos */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              Fila Central de Atendimento
            </h3>
            <p className="text-[11px] text-slate-500">
              Contatos recebidos por canais digitais, voz e recepção presencial
            </p>
          </div>
          <span className="text-[11px] text-slate-500 font-medium">
            {filtrados.length} {filtrados.length === 1 ? 'conversa' : 'conversas'}
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">Carregando atendimentos...</div>
        ) : filtrados.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 space-y-2">
            <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="font-semibold text-slate-700">Nenhum atendimento encontrado</p>
            <p className="text-slate-400 max-w-sm mx-auto">
              Quando novos clientes entrarem em contato pelo WhatsApp dos setores, Instagram ou
              telefone, eles serão listados aqui.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtrados.map((item) => (
              <div
                key={item.id}
                className="p-3 sm:px-3.5 sm:py-2.5 hover:bg-slate-50/80 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                    {item.channel === 'WhatsApp' ? (
                      <MessageSquare className="w-5 h-5 text-emerald-600" />
                    ) : item.channel === 'Instagram' ? (
                      <Instagram className="w-5 h-5 text-pink-600" />
                    ) : item.channel === 'Telefone' ? (
                      <Phone className="w-5 h-5 text-blue-600" />
                    ) : (
                      <Users className="w-5 h-5 text-purple-600" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-bold text-sm text-slate-900">{item.contactName}</span>
                      {getChannelBadge(item.channel)}
                      <Badge
                        variant="outline"
                        className="text-[10px] text-slate-600 border-slate-200"
                      >
                        Setor {item.sector}
                      </Badge>
                      {item.interestDetected && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-700 border border-rose-300 animate-pulse">
                          <Flame className="w-3 h-3 text-rose-600" />
                          Interesse Detectado (IA)
                        </span>
                      )}
                      {getStatusBadge(item.status)}
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {(() => {
                        const parsed = parseMessageText(
                          item.lastMessageText,
                          item.operatorName,
                          item.isAiResponse,
                        )
                        if (parsed.hasOperatorPrefix && parsed.operatorName) {
                          return (
                            <>
                              <strong className="font-bold text-slate-900">
                                {parsed.operatorName}:{' '}
                              </strong>
                              <span>{parsed.bodyText}</span>
                            </>
                          )
                        }
                        return <span>{parsed.bodyText}</span>
                      })()}
                    </p>

                    <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-2">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(item.lastMessageTime).toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {item.operatorName || item.isAiResponse ? (
                        <span
                          className={`flex items-center gap-1 font-medium ${
                            item.isAiResponse || normalizeOperatorName(item.operatorName) === 'Íris'
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {item.isAiResponse ||
                          normalizeOperatorName(item.operatorName) === 'Íris' ? (
                            <>
                              <Bot className="w-3 h-3 text-emerald-600" />
                              Íris • Atendente Virtual
                            </>
                          ) : (
                            <>
                              <User className="w-3 h-3 text-indigo-500" />
                              Atendido por: {normalizeOperatorName(item.operatorName)}
                            </>
                          )}
                        </span>
                      ) : null}
                      {item.contactNumber && (
                        <span className="font-mono text-slate-500">{item.contactNumber}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                  {item.channel === 'WhatsApp' ? (
                    <Button
                      size="sm"
                      onClick={() => onOpenWhatsAppChannel(item.whatsappNumberId)}
                      className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                    >
                      <span>Abrir no WhatsApp</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  ) : item.channel === 'Instagram' ? (
                    <Button
                      size="sm"
                      onClick={() =>
                        setSelectedInstagramContact({
                          senderId: item.senderId || item.contactUsername || item.contactName,
                          username: item.contactUsername,
                          name: item.contactName,
                          sector: item.sector,
                        })
                      }
                      className="text-xs h-8 bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-700 hover:to-rose-700 text-white gap-1.5 font-medium shadow-xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Responder Direct</span>
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs h-8 border-slate-300 text-slate-700 gap-1.5"
                      onClick={() =>
                        alert(
                          `Atendimento via ${item.channel}: ${item.contactName}\nOrigem registrada na central comercial.`,
                        )
                      }
                    >
                      <span>Ver Detalhes</span>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal de Chat & Resposta do Instagram Direct */}
      {selectedInstagramContact && (
        <InstagramDirectModal
          isOpen={Boolean(selectedInstagramContact)}
          onClose={() => setSelectedInstagramContact(null)}
          recipientId={selectedInstagramContact.senderId}
          recipientUsername={selectedInstagramContact.username}
          recipientName={selectedInstagramContact.name}
          sector={selectedInstagramContact.sector}
          allMessages={igMessages}
          currentUser={currentUser}
          activeChannel={igChannels[0] || null}
          onMessageSent={loadAllData}
        />
      )}
    </div>
  )
}
