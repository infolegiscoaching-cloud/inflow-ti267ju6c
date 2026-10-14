import React, { useState } from 'react'
import {
  Search,
  MessageSquare,
  Hash,
  User,
  Calendar,
  Clock,
  ArrowRight,
  Sparkles,
  Building2,
  X,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'
import { getSectorColor } from '@/lib/formatters'
import { UserAvatar } from '@/components/UserAvatar'
import type { ChatMessageRecord, ChatConversationRecord } from '@/types'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface GlobalChatSearchProps {
  searchResults: ChatMessageRecord[]
  isSearching: boolean
  searchTerm: string
  setSearchTerm: (term: string) => void
  onSelectResult: (message: ChatMessageRecord) => void
  onClose: () => void
}

export const GlobalChatSearch: React.FC<GlobalChatSearchProps> = ({
  searchResults,
  isSearching,
  searchTerm,
  setSearchTerm,
  onSelectResult,
  onClose,
}) => {
  const { currentUser, allUsers } = useAuth()

  const formatTimestamp = (dateStr: string) => {
    try {
      const date = parseISO(dateStr.replace(' ', 'T'))
      return format(date, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
    } catch {
      return dateStr
    }
  }

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#161922] border-r border-white/10 overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-white/10 space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#D4AF37]/10 border border-[#D4AF37]/25 flex items-center justify-center text-[#D4AF37]">
              <Search className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#F8FAFC]">Busca no Histórico</h3>
              <p className="text-[11px] text-[#94A3B8]">
                Pesquise palavras, prazos e conversas passadas
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-7 w-7 text-[#64748B] hover:text-[#F8FAFC]"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-2.5" />
          <Input
            placeholder="Digite uma palavra ou trecho..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 text-xs bg-[#0B0C11] border-white/10 text-[#F8FAFC] focus:bg-[#0F111A] rounded-xl h-9"
            autoFocus
          />
        </div>
      </div>

      {/* Results */}
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/10 custom-scrollbar">
        {isSearching ? (
          <div className="py-12 text-center text-xs text-[#94A3B8] flex items-center justify-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#D4AF37] animate-ping" />
            Buscando mensagens...
          </div>
        ) : !searchTerm.trim() ? (
          <div className="py-12 px-6 text-center text-[#94A3B8] space-y-2">
            <p className="text-xs font-medium text-[#F8FAFC]">Pesquisa global no chat</p>
            <p className="text-[11px]">
              Digite um termo acima para procurar em todas as mensagens às quais você tem acesso.
            </p>
          </div>
        ) : searchResults.length === 0 ? (
          <div className="py-12 px-6 text-center text-[#94A3B8]">
            <p className="text-xs font-medium text-[#F8FAFC]">Nenhum resultado encontrado</p>
            <p className="text-[11px] mt-1">
              Não encontramos nenhuma mensagem correspondente a "{searchTerm}".
            </p>
          </div>
        ) : (
          searchResults.map((msg) => {
            const senderUser = msg.expand?.sender || allUsers.find((u) => u.id === msg.sender)
            const isMe = msg.sender === currentUser?.id
            const senderName = isMe ? 'Você' : senderUser?.name || 'Colega'

            return (
              <button
                key={msg.id}
                type="button"
                onClick={() => onSelectResult(msg)}
                className="w-full p-3.5 text-left hover:bg-[#1B1F2A] transition-colors space-y-1.5 group"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserAvatar
                      user={senderUser}
                      name={senderName}
                      className="w-6 h-6 ring-1 ring-white/10"
                      fallbackClassName="text-[9px] font-bold"
                    />
                    <span className="text-xs font-bold text-[#F8FAFC] truncate">{senderName}</span>
                    {senderUser?.role === 'gestor' && (
                      <Badge
                        variant="outline"
                        className="text-[8px] px-1 py-0 h-3.5 bg-amber-500/10 text-amber-400 border-amber-500/25 font-semibold uppercase"
                      >
                        Gestor
                      </Badge>
                    )}
                  </div>

                  <span className="text-[10px] text-[#64748B] shrink-0">
                    {formatTimestamp(msg.created)}
                  </span>
                </div>

                <p className="text-xs text-[#94A3B8] line-clamp-2 leading-relaxed bg-[#0F111A] p-2 rounded-lg border border-white/10">
                  {msg.text || '[Anexo enviado]'}
                </p>

                <div className="flex items-center justify-between text-[10px] text-[#D4AF37] font-medium pt-0.5">
                  <span>Ir para a conversa</span>
                  <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                </div>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
