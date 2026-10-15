import React, { useState } from 'react'
import {
  Search,
  Hash,
  User,
  MessageSquarePlus,
  MessageSquare,
  Sparkles,
  Users,
  Shield,
  Building2,
  Lock,
  ArrowRight,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/context/AuthContext'
import { getSectorColor } from '@/lib/formatters'
import { UserAvatar } from '@/components/UserAvatar'
import type { ChatConversationRecord, UserRecord } from '@/types'
import { format, parseISO, isToday, isYesterday } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface ConversationListProps {
  conversations: ChatConversationRecord[]
  selectedConversationId: string | null
  onSelectConversation: (conv: ChatConversationRecord) => void
  onOpenNewDirect: () => void
  onOpenCreateChannel: () => void
  searchQuery: string
  setSearchQuery: (query: string) => void
  activeFilter: 'all' | 'channels' | 'direct'
  setActiveFilter: (filter: 'all' | 'channels' | 'direct') => void
}

export const ConversationList: React.FC<ConversationListProps> = ({
  conversations,
  selectedConversationId,
  onSelectConversation,
  onOpenNewDirect,
  onOpenCreateChannel,
  searchQuery,
  setSearchQuery,
  activeFilter,
  setActiveFilter,
}) => {
  const { currentUser, allUsers, unreadCounts, isUserOnline } = useAuth()

  // Format relative timestamp
  const formatTime = (timeStr?: string) => {
    if (!timeStr) return ''
    try {
      const isoString = timeStr.includes('T')
        ? timeStr
        : timeStr.replace(' ', 'T') + (timeStr.endsWith('Z') ? '' : 'Z')
      const date = parseISO(isoString)
      if (isToday(date)) {
        return format(date, 'HH:mm', { locale: ptBR })
      }
      if (isYesterday(date)) {
        return 'Ontem'
      }
      return format(date, 'dd/MM', { locale: ptBR })
    } catch {
      return ''
    }
  }

  // Helper to get direct chat partner or both participants for managers viewing others
  const getDirectChatPartner = (conv: ChatConversationRecord): UserRecord | null => {
    if (conv.type !== 'direct' || !conv.participants) return null
    // If current user is in participants, find the other one
    const otherId = conv.participants.find((p) => p !== currentUser?.id)
    if (otherId) {
      const user = allUsers.find((u) => u.id === otherId)
      if (user) return user
    }
    // If manager is viewing a chat between other two users, return the first one or expand
    if (conv.expand?.participants && conv.expand.participants.length > 0) {
      return (
        conv.expand.participants.find((p) => p.id !== currentUser?.id) ||
        conv.expand.participants[0]
      )
    }
    if (conv.participants.length > 0) {
      const firstId = conv.participants[0]
      return allUsers.find((u) => u.id === firstId) || null
    }
    return null
  }

  // Helper to get both names for a direct conversation (especially useful for gestor viewing 2 colleagues)
  const getDirectChatTitle = (conv: ChatConversationRecord): string => {
    if (conv.type !== 'direct' || !conv.participants) return 'Conversa Direta'

    const isCurrentParticipant = conv.participants.includes(currentUser?.id || '')
    if (isCurrentParticipant) {
      const otherUser = getDirectChatPartner(conv)
      return otherUser?.name || 'Colega de Equipe'
    }

    // Gestor acompanhando conversa entre dois colaboradores: mostrar ambos os nomes
    const userNames = conv.participants.map((pid) => {
      const u = allUsers.find((user) => user.id === pid)
      return u?.name || 'Colaborador'
    })
    return userNames.join(' ↔ ')
  }

  // Filter conversations
  const filteredConversations = conversations.filter((conv) => {
    if (activeFilter === 'channels' && conv.type !== 'channel') return false
    if (activeFilter === 'direct' && conv.type !== 'direct') return false

    if (!searchQuery.trim()) return true
    const term = searchQuery.toLowerCase()

    if (conv.type === 'channel') {
      return (
        conv.title?.toLowerCase().includes(term) ||
        conv.sector?.toLowerCase().includes(term) ||
        conv.description?.toLowerCase().includes(term) ||
        conv.last_message_text?.toLowerCase().includes(term)
      )
    } else {
      const partner = getDirectChatPartner(conv)
      const title = getDirectChatTitle(conv).toLowerCase()
      return (
        title.includes(term) ||
        partner?.name.toLowerCase().includes(term) ||
        partner?.sector?.toLowerCase().includes(term) ||
        conv.last_message_text?.toLowerCase().includes(term)
      )
    }
  })

  // Separate channels and directs for counts
  const channelCount = conversations.filter((c) => c.type === 'channel').length
  const directCount = conversations.filter((c) => c.type === 'direct').length

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#161922] border-r border-white/10 overflow-hidden">
      {/* Header & Action Buttons */}
      <div className="p-3 sm:p-4 border-b border-white/10 space-y-3 shrink-0">
        <div className="flex flex-col gap-2.5">
          {/* Linha superior: Título e identificação do setor/gestor */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#D4AF37] flex items-center justify-center text-[#0B0C11] shadow-sm shadow-[#D4AF37]/30 shrink-0">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-[#F8FAFC] leading-tight truncate">
                  Comunicação
                </h2>
                <p className="text-[11px] text-[#94A3B8] truncate">
                  {currentUser?.role === 'gestor'
                    ? 'Visão do Gestor (Todos os canais & chats)'
                    : `Setor: ${currentUser?.sector || 'Geral'}`}
                </p>
              </div>
            </div>
          </div>

          {/* Linha inferior de ações: botões acomodados com folga sem aperto ou corte */}
          <div className="flex items-center gap-2 w-full">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenCreateChannel}
              className="flex-1 min-w-fit h-8 px-3 text-xs text-[#94A3B8] hover:text-[#D4AF37] border-white/10 hover:border-[#D4AF37]/40 hover:bg-[#1B1F2A] gap-1.5 rounded-lg shrink-0 justify-center whitespace-nowrap transition-colors"
              title="Criar novo canal de setor (# Canal)"
            >
              <Hash className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span className="shrink-0 whitespace-nowrap font-medium"># Canal</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onOpenNewDirect}
              className="flex-1 min-w-fit h-8 px-3 text-xs bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-bold gap-1.5 rounded-lg shadow-sm shimmer-sheen shrink-0 justify-center whitespace-nowrap transition-colors"
              title="Iniciar nova conversa direta (+ Conversas)"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 shrink-0 text-[#0B0C11]" />
              <span className="shrink-0 whitespace-nowrap font-bold">+ Conversas</span>
            </Button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-2.5" />
          <Input
            placeholder="Buscar canal, colega ou assunto..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 text-xs bg-[#0B0C11] border-white/10 text-[#F8FAFC] focus:bg-[#0F111A] rounded-xl h-9"
          />
        </div>

        {/* Filter Tabs */}
        <div className="flex bg-[#0F111A] p-1 rounded-xl overflow-x-auto no-scrollbar border border-white/10">
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`flex-1 min-w-[70px] py-1 px-2 text-xs font-semibold rounded-lg transition-all shrink-0 ${
              activeFilter === 'all'
                ? 'bg-[#1B1F2A] text-[#F8FAFC] shadow-sm'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Todos ({conversations.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('channels')}
            className={`flex-1 min-w-[80px] py-1 px-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1 shrink-0 ${
              activeFilter === 'channels'
                ? 'bg-[#1B1F2A] text-[#F8FAFC] shadow-sm'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <Hash className="w-3 h-3 text-[#D4AF37]" />
            Canais ({channelCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('direct')}
            className={`flex-1 min-w-[80px] py-1 px-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1 shrink-0 ${
              activeFilter === 'direct'
                ? 'bg-[#1B1F2A] text-[#F8FAFC] shadow-sm'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <User className="w-3 h-3 text-[#D4AF37]" />
            Diretos ({directCount})
          </button>
        </div>
      </div>

      {/* Conversations List */}
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100/80 custom-scrollbar">
        {filteredConversations.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#0F111A] border border-white/10 flex items-center justify-center mx-auto text-[#D4AF37]">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#F8FAFC]">Nenhuma conversa iniciada</p>
              <p className="text-[11px] text-[#94A3B8] max-w-xs mx-auto mt-0.5">
                Crie um canal de comunicação para seu setor ou inicie uma mensagem direta com outro
                operador.
              </p>
            </div>
            <div className="flex flex-col gap-1.5 pt-1 px-4">
              <button
                type="button"
                onClick={onOpenNewDirect}
                className="w-full py-1.5 px-3 bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs font-semibold rounded-lg shadow-xs transition-colors shimmer-sheen"
              >
                Nova Mensagem Direta
              </button>
              {currentUser?.role === 'gestor' && (
                <button
                  type="button"
                  onClick={onOpenCreateChannel}
                  className="w-full py-1.5 px-3 bg-[#0F111A] hover:bg-[#1B1F2A] border border-white/10 text-[#F8FAFC] text-xs font-semibold rounded-lg transition-colors"
                >
                  Criar Canal de Setor
                </button>
              )}
            </div>
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const isSelected = selectedConversationId === conv.id
            const unread = unreadCounts[conv.id] || 0
            const isChannel = conv.type === 'channel'
            const partner = !isChannel ? getDirectChatPartner(conv) : null
            const isOnline = partner ? isUserOnline(partner.id) : false

            // Manager observing chat between others:
            const isObserver =
              currentUser?.role === 'gestor' &&
              !isChannel &&
              conv.participants &&
              !conv.participants.includes(currentUser.id)

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelectConversation(conv)}
                className={`w-full p-3 flex items-start gap-3 text-left transition-all relative ${
                  isSelected
                    ? 'bg-[#1B1F2A] border-l-4 border-[#D4AF37] pl-2.5'
                    : 'hover:bg-[#1B1F2A] border-l-4 border-transparent'
                }`}
              >
                {/* Avatar or Channel Icon */}
                <div className="relative shrink-0 mt-0.5">
                  {isChannel ? (
                    <div className="w-10 h-10 rounded-xl bg-[#0F111A] text-[#D4AF37] flex items-center justify-center font-bold text-sm shadow-sm ring-1 ring-white/10">
                      <Hash className="w-5 h-5 text-[#D4AF37]/70" />
                    </div>
                  ) : (
                    <>
                      <UserAvatar
                        user={partner}
                        name={partner?.name}
                        className="w-10 h-10 ring-1 ring-white/10"
                        fallbackClassName="text-xs font-bold"
                      />
                      <span
                        className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white shadow-xs ${
                          isOnline ? 'bg-emerald-500' : 'bg-[#475569]'
                        }`}
                        title={isOnline ? 'Online agora' : 'Offline'}
                      />
                    </>
                  )}
                </div>

                {/* Conversation Details */}
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  {/* Linha 1: Título/Nome (com truncamento) e Horário fixo à direita */}
                  <div className="flex items-baseline justify-between gap-2 min-w-0">
                    <h3
                      className={`text-xs font-bold truncate min-w-0 text-[#F8FAFC] ${
                        unread > 0 ? 'font-extrabold text-[#F8FAFC]' : ''
                      }`}
                      title={
                        isChannel
                          ? conv.title || `Canal ${conv.sector || ''}`
                          : getDirectChatTitle(conv)
                      }
                    >
                      {isChannel
                        ? conv.title || `Canal ${conv.sector || ''}`
                        : getDirectChatTitle(conv)}
                    </h3>

                    <span className="text-[10px] text-[#64748B] shrink-0 font-medium tabular-nums text-right">
                      {formatTime(conv.last_message_time || conv.updated || conv.created)}
                    </span>
                  </div>

                  {/* Linha 2: Badges (perfil, setor, acompanhamento) com wrap limpo sem colidir com horário */}
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                    {isChannel && conv.sector && (
                      <Badge
                        variant="outline"
                        className={`text-[9px] px-1.5 py-0 h-4 rounded font-semibold shrink-0 ${getSectorColor(
                          conv.sector,
                        )}`}
                      >
                        {conv.sector}
                      </Badge>
                    )}

                    {!isChannel && partner?.role && (
                      <Badge
                        variant="outline"
                        className={`text-[9px] px-1.5 py-0 h-4 rounded uppercase font-semibold shrink-0 ${
                          partner.role === 'gestor'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                            : 'bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/25'
                        }`}
                      >
                        {partner.role}
                      </Badge>
                    )}

                    {!isChannel && partner?.sector && (
                      <Badge
                        variant="outline"
                        className={`text-[9px] px-1.5 py-0 h-4 rounded font-semibold shrink-0 ${getSectorColor(
                          partner.sector,
                        )}`}
                        title={`Setor: ${partner.sector}`}
                      >
                        {partner.sector}
                      </Badge>
                    )}

                    {isObserver && (
                      <Badge
                        variant="outline"
                        className="text-[9px] px-1.5 py-0 h-4 bg-[#0F111A] text-[#94A3B8] border-white/10 shrink-0"
                        title="Como gestor, você tem visibilidade deste chat"
                      >
                        Acompanhamento Gestão
                      </Badge>
                    )}
                  </div>

                  {/* Linha 3: Prévia da última mensagem e contador de não lidas */}
                  <div className="flex items-center justify-between gap-2 min-w-0 mt-0.5">
                    <p
                      className={`text-xs truncate min-w-0 ${
                        unread > 0 ? 'text-[#F8FAFC] font-semibold' : 'text-[#94A3B8] font-normal'
                      }`}
                      title={
                        conv.last_message_text ||
                        (isChannel
                          ? conv.description || 'Canal de comunicação do setor'
                          : 'Nenhuma mensagem ainda')
                      }
                    >
                      {conv.last_message_text ||
                        (isChannel
                          ? conv.description || 'Canal de comunicação do setor'
                          : 'Nenhuma mensagem ainda')}
                    </p>

                    {/* Unread badge */}
                    {unread > 0 && (
                      <span className="shrink-0 min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#D4AF37] text-[#0B0C11] text-[10px] font-bold flex items-center justify-center animate-pulse">
                        {unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            )
          })
        )}
      </div>

      {/* Online Status Legend */}
      <div className="p-3 bg-[#0F111A] border-t border-white/10 text-[11px] text-[#94A3B8] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          <span>Colegas online</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#475569]" />
          <span>Offline</span>
        </div>
      </div>
    </div>
  )
}
