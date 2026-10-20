import React, { useState, useEffect, useMemo } from 'react'
import {
  MessageSquare,
  Search,
  Filter,
  Phone,
  Instagram,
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
  Layers,
  HelpCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { whatsappService, instagramService } from '@/services/dataService'
import { AtendimentosPorAtendente } from '@/components/commercial/AtendimentosPorAtendente'
import { InstagramDirectModal } from '@/components/commercial/InstagramDirectModal'
import { OutboundSenderBadge } from '@/components/commercial/OutboundSenderBadge'
import {
  normalizeOperatorName,
  parseMessageText,
  formatMessageSummary,
  getSectorDisplayName,
} from '@/lib/formatters'
import { useAuth } from '@/context/AuthContext'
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
  contactUsername?: string
  senderId?: string
  contactName: string
  sector: string
  lastMessageText: string
  lastMessageTime: string
  operatorName?: string
  status: 'aberto' | 'em_atendimento' | 'finalizado'
  whatsappNumberId?: string
  instagramChannelId?: string
  interestDetected?: boolean
  needsHumanTakeover?: boolean
  isAiResponse?: boolean
  mediaType?: string
  mediaFilename?: string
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
  const { allSectors } = useAuth()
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

  // Agrupa mensagens por contato + número de WhatsApp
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
      const isOutboundMsg = msg.direction === 'outbound' || msg.direction === 'out'
      const isHumanAttending = Boolean(isOutboundMsg && !msg.is_ai_response)
      const isPendingResponse = !isOutboundMsg || item.takeover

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
        mediaType: msg.media_type,
        mediaFilename: msg.media_filename,
      }
    })
  }, [messages, numbers])

  // Agrupa mensagens do Instagram por sender_id
  const atendimentosInstagram: AtendimentoItem[] = useMemo(() => {
    const map = new Map<string, InstagramMessageRecord>()
    const sorted = [...igMessages].sort(
      (a, b) => new Date(b.created).getTime() - new Date(a.created).getTime(),
    )

    for (const msg of sorted) {
      const key = msg.sender_id || msg.sender_username || msg.id
      if (!map.has(key)) {
        map.set(key, msg)
      }
    }

    return Array.from(map.entries()).map(([key, msg]) => {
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
        mediaType: msg.media_type,
        mediaFilename: msg.media_filename,
      }
    })
  }, [igMessages])

  const todosAtendimentos = useMemo(() => {
    const list = [...atendimentosWhatsApp, ...atendimentosInstagram]
    return list.sort(
      (a, b) => new Date(b.lastMessageTime).getTime() - new Date(a.lastMessageTime).getTime(),
    )
  }, [atendimentosWhatsApp, atendimentosInstagram])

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
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
            <MessageSquare className="w-3 h-3 text-[#10B981]" />
            WhatsApp
          </span>
        )
      case 'Instagram':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#EC4899]/15 text-[#EC4899] border border-[#EC4899]/30">
            <Instagram className="w-3 h-3 text-[#EC4899]" />
            Instagram
          </span>
        )
      case 'Telefone':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
            <Phone className="w-3 h-3 text-[#3B82F6]" />
            Telefone
          </span>
        )
      case 'Presencial':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30">
            <Users className="w-3 h-3 text-[#D4AF37]" />
            Presencial
          </span>
        )
    }
  }

  const getStatusBadge = (status: AtendimentoItem['status']) => {
    switch (status) {
      case 'aberto':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
            <Clock className="w-3 h-3" />
            Aguardando atendente
          </span>
        )
      case 'em_atendimento':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
            <Bot className="w-3 h-3" />
            Em atendimento
          </span>
        )
      case 'finalizado':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
            <CheckCircle2 className="w-3 h-3" />
            Concluído
          </span>
        )
    }
  }

  return (
    <div className="space-y-4">
      {/* 4 CARDS DE INDICADORES (CONFORME A IMAGEM DE REFERÊNCIA DO INFLOW) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: Total de atendimentos */}
        <div className="p-4 rounded-lg bg-[#161922] border border-white/10 flex flex-col justify-between min-h-[92px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#94A3B8]">Total de atendimentos</span>
            <Layers className="w-4 h-4 text-[#94A3B8]/70" />
          </div>
          <div className="text-2xl sm:text-[28px] font-black text-[#F8FAFC] leading-none mt-2">
            {todosAtendimentos.length}
          </div>
        </div>

        {/* Card 2: Via WhatsApp */}
        <div className="p-4 rounded-lg bg-[#161922] border border-white/10 flex flex-col justify-between min-h-[92px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#94A3B8]">Via WhatsApp</span>
            <MessageSquare className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="text-2xl sm:text-[28px] font-black text-[#F8FAFC] leading-none mt-2">
            {atendimentosWhatsApp.length}
          </div>
        </div>

        {/* Card 3: Instagram Direct */}
        <div className="p-4 rounded-lg bg-[#161922] border border-white/10 flex flex-col justify-between min-h-[92px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#94A3B8]">Instagram Direct</span>
            <Instagram className="w-4 h-4 text-[#EC4899]" />
          </div>
          <div className="text-2xl sm:text-[28px] font-black text-[#F8FAFC] leading-none mt-2">
            {atendimentosInstagram.length}
          </div>
        </div>

        {/* Card 4: Aguardando resposta */}
        <div className="p-4 rounded-lg bg-[#161922] border border-white/10 flex flex-col justify-between min-h-[92px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#94A3B8]">Aguardando resposta</span>
            <Layers className="w-4 h-4 text-[#F59E0B]" />
          </div>
          <div className="text-2xl sm:text-[28px] font-black text-[#F8FAFC] leading-none mt-2">
            {todosAtendimentos.filter((a) => a.status === 'aberto').length}
          </div>
        </div>
      </div>

      {/* BARRA DE BUSCA E FILTROS */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            placeholder="Buscar contato ou mensagem"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#161922] border border-white/10 text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#D4AF37]/50 transition-colors"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Filtro por Canal */}
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="h-9 px-3 rounded-lg bg-[#161922] border border-white/10 text-xs text-[#F8FAFC] font-medium cursor-pointer focus:border-[#D4AF37]/50 transition-colors"
          >
            <option value="todos" className="bg-[#161922] text-[#F8FAFC]">
              Todos os canais
            </option>
            <option value="interesse" className="bg-[#161922] text-[#F8FAFC]">
              🔥 Interesse Comercial
            </option>
            <option value="WhatsApp" className="bg-[#161922] text-[#F8FAFC]">
              WhatsApp
            </option>
            <option value="Instagram" className="bg-[#161922] text-[#F8FAFC]">
              Instagram
            </option>
            <option value="Telefone" className="bg-[#161922] text-[#F8FAFC]">
              Telefone
            </option>
            <option value="Presencial" className="bg-[#161922] text-[#F8FAFC]">
              Presencial
            </option>
          </select>

          {/* Filtro por Setor */}
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="h-9 px-3 rounded-lg bg-[#161922] border border-white/10 text-xs text-[#F8FAFC] font-medium cursor-pointer focus:border-[#D4AF37]/50 transition-colors"
          >
            <option value="todos" className="bg-[#161922] text-[#F8FAFC]">
              Todos os setores
            </option>
            <option value="Administrativo" className="bg-[#161922] text-[#F8FAFC]">
              {getSectorDisplayName('Administrativo', allSectors)}
            </option>
            <option value="Cursos" className="bg-[#161922] text-[#F8FAFC]">
              {getSectorDisplayName('Cursos', allSectors)}
            </option>
            <option value="Contábil" className="bg-[#161922] text-[#F8FAFC]">
              {getSectorDisplayName('Contábil', allSectors)}
            </option>
          </select>

          {/* Ação WhatsApp em Verde Oficial #10B981 */}
          <button
            type="button"
            onClick={() => onOpenWhatsAppChannel()}
            className="h-9 px-3.5 rounded-lg bg-[#10B981] hover:bg-[#0ea372] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <MessageSquare className="w-3.5 h-3.5 text-white" />
            <span>WhatsApp</span>
          </button>
        </div>
      </div>

      {/* PAINEL: ATENDIMENTOS POR COLABORADOR */}
      <AtendimentosPorAtendente />

      {/* FILA CENTRAL DE ATENDIMENTO (Conforme imagem de referência do Inflow) */}
      <div className="rounded-lg bg-[#161922] border border-white/10 overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#F8FAFC]">Fila central de atendimento</h2>
          <span className="text-xs text-[#94A3B8]">
            {filtrados.length} {filtrados.length === 1 ? 'conversa' : 'conversas'}
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-[#94A3B8]">
            Carregando fila central de atendimento...
          </div>
        ) : filtrados.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#94A3B8] space-y-2">
            <MessageSquare className="w-8 h-8 text-[#94A3B8]/40 mx-auto" />
            <p className="font-semibold text-[#F8FAFC]">Nenhum atendimento na fila</p>
            <p className="text-[#94A3B8]/80 max-w-sm mx-auto">
              Contatos recebidos pelos canais oficiais serão listados aqui em tempo real.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {filtrados.map((item) => (
              <div
                key={item.id}
                className="p-3.5 sm:px-4 sm:py-3 hover:bg-[#1B1F2A]/60 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                {/* Linha do contato / resumo */}
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {/* Ícone do canal */}
                  <div className="w-8 h-8 rounded-lg bg-[#1B1F2A] border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                    {item.channel === 'WhatsApp' ? (
                      <MessageSquare className="w-4 h-4 text-[#10B981]" />
                    ) : item.channel === 'Instagram' ? (
                      <Instagram className="w-4 h-4 text-[#EC4899]" />
                    ) : item.channel === 'Telefone' ? (
                      <Phone className="w-4 h-4 text-[#3B82F6]" />
                    ) : (
                      <Users className="w-4 h-4 text-[#D4AF37]" />
                    )}
                  </div>

                  {/* Informações centrais */}
                  <div className="min-w-0 flex-1">
                    {/* Cabeçalho da linha: Nome, Canal, Setor e Status */}
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-bold text-xs sm:text-sm text-[#F8FAFC]">
                        {item.contactName}
                      </span>
                      {getChannelBadge(item.channel)}
                      <span className="text-[10px] text-[#94A3B8] px-1.5 py-0.2 rounded bg-[#1B1F2A] border border-white/10">
                        {getSectorDisplayName(item.sector, allSectors)}
                      </span>
                      {item.interestDetected && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-bold bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30 animate-pulse">
                          <Flame className="w-3 h-3" />
                          Interesse
                        </span>
                      )}
                      {getStatusBadge(item.status)}
                    </div>

                    {/* Resumo da mensagem (negrito no remetente sem colchetes ou indicação de mídia) */}
                    <p className="text-xs text-[#94A3B8] line-clamp-2 leading-relaxed">
                      {(() => {
                        if (item.mediaType) {
                          const mediaSummary = formatMessageSummary({
                            text: item.lastMessageText,
                            media_type: item.mediaType,
                            media_filename: item.mediaFilename,
                          })
                          if (item.operatorName) {
                            return (
                              <>
                                <OutboundSenderBadge
                                  operatorName={item.operatorName}
                                  isAi={item.isAiResponse}
                                />
                                <span className="text-amber-400/90 font-medium">
                                  {mediaSummary}
                                </span>
                              </>
                            )
                          }
                          return (
                            <span className="text-amber-400/90 font-medium">{mediaSummary}</span>
                          )
                        }

                        const parsed = parseMessageText(
                          item.lastMessageText,
                          item.operatorName,
                          item.isAiResponse,
                        )
                        if (parsed.hasOperatorPrefix && parsed.operatorName) {
                          return (
                            <>
                              <OutboundSenderBadge
                                operatorName={parsed.operatorName}
                                isAi={item.isAiResponse}
                              />
                              <span>{parsed.bodyText}</span>
                            </>
                          )
                        }
                        return <span>{parsed.bodyText}</span>
                      })()}
                    </p>

                    {/* Metadados: Data/hora, Operador e Telefone */}
                    <div className="flex items-center gap-3 text-[11px] text-[#94A3B8]/70 mt-1.5 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#94A3B8]/60" />
                        {new Date(item.lastMessageTime).toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>

                      {item.operatorName || item.isAiResponse ? (
                        <span className="flex items-center gap-1">
                          {item.isAiResponse ||
                          normalizeOperatorName(item.operatorName) === 'Íris' ? (
                            <span className="inline-flex items-center gap-1 text-[#D4AF37] font-medium">
                              <Bot className="w-3 h-3 text-[#D4AF37]" />
                              <strong className="font-bold text-[#D4AF37]">Íris</strong>
                              <span className="font-normal text-xs text-[#D4AF37]/80">
                                (Atendente Virtual)
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#94A3B8]">
                              <User className="w-3 h-3 text-[#94A3B8]/60" />
                              <strong className="font-bold text-[#F8FAFC]">
                                {normalizeOperatorName(item.operatorName)}
                              </strong>
                            </span>
                          )}
                        </span>
                      ) : null}
                      {item.contactNumber && (
                        <span className="font-mono text-[#94A3B8]/60">{item.contactNumber}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Ações correspondentes: Destaque visual suave */}
                <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                  {item.channel === 'WhatsApp' ? (
                    <button
                      type="button"
                      onClick={() => onOpenWhatsAppChannel(item.whatsappNumberId)}
                      className="px-3 py-1.5 rounded-lg border border-white/10 hover:border-[#10B981]/50 bg-[#1B1F2A] hover:bg-[#10B981]/10 text-xs font-semibold text-[#F8FAFC] hover:text-[#10B981] inline-flex items-center gap-1.5 transition-colors cursor-pointer min-h-[36px]"
                    >
                      <span>Abrir no WhatsApp</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : item.channel === 'Instagram' ? (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedInstagramContact({
                          senderId: item.senderId || item.contactUsername || item.contactName,
                          username: item.contactUsername,
                          name: item.contactName,
                          sector: item.sector,
                        })
                      }
                      className="px-3.5 py-1.5 rounded-lg border border-[#D4AF37]/50 bg-[#1B1F2A] hover:bg-[#D4AF37]/15 text-xs font-semibold text-[#D4AF37] inline-flex items-center gap-1.5 transition-colors cursor-pointer min-h-[36px]"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Responder Direct</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-lg border border-white/10 hover:border-[#D4AF37]/40 bg-[#1B1F2A] hover:bg-[#161922] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] inline-flex items-center gap-1.5 transition-colors cursor-pointer min-h-[36px]"
                      onClick={() =>
                        alert(
                          `Atendimento via ${item.channel}: ${item.contactName}\nOrigem registrada na central comercial.`,
                        )
                      }
                    >
                      <span>Ver detalhes</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Botão de suporte discreto sem encobrir ações ou linhas */}
      <div className="flex items-center justify-end pt-1">
        <a
          href="https://wa.me/5561999999999"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8] hover:text-[#D4AF37] transition-colors p-1.5"
          title="Ajuda e Suporte Infolegis"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Suporte ao Operador</span>
        </a>
      </div>

      {/* Modal de Chat do Instagram Direct */}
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
