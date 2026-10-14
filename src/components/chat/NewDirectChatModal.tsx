import React, { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Search, MessageSquare, UserPlus, Building2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { UserAvatar } from '@/components/UserAvatar'
import { getSectorColor } from '@/lib/formatters'
import type { UserRecord, ChatConversationRecord } from '@/types'
import { chatService } from '@/services/dataService'
import { useToast } from '@/hooks/use-toast'

interface NewDirectChatModalProps {
  isOpen: boolean
  onClose: () => void
  onSelectConversation: (conversation: ChatConversationRecord) => void
}

export const NewDirectChatModal: React.FC<NewDirectChatModalProps> = ({
  isOpen,
  onClose,
  onSelectConversation,
}) => {
  const { currentUser, allUsers, isUserOnline } = useAuth()
  const { toast } = useToast()
  const [searchTerm, setSearchTerm] = useState('')
  const [isStarting, setIsStarting] = useState(false)

  // Filter available users for direct conversation:
  // - Exclude current user
  // - Colaboradores podem conversar entre si (todos os colaboradores ativos da empresa) e com os gestores
  // - Gestores podem iniciar conversa com qualquer colaborador
  const availableUsers = allUsers.filter((u) => {
    if (!currentUser || u.id === currentUser.id) return false
    return true
  })

  const filteredUsers = availableUsers.filter((u) => {
    if (!searchTerm.trim()) return true
    const term = searchTerm.toLowerCase()
    return (
      u.name.toLowerCase().includes(term) ||
      (u.sector && u.sector.toLowerCase().includes(term)) ||
      (u.email && u.email.toLowerCase().includes(term))
    )
  })

  const handleStartChat = async (targetUser: UserRecord) => {
    if (!currentUser) return
    try {
      setIsStarting(true)
      const conv = await chatService.getOrCreateDirectConversation(currentUser.id, targetUser.id)
      onSelectConversation(conv)
      onClose()
    } catch (err) {
      console.error('Error starting conversation:', err)
      toast({
        title: 'Erro ao iniciar conversa',
        description: 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setIsStarting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md bg-[#161922] border border-white/10 shadow-2xl rounded-2xl p-0 overflow-hidden">
        <div className="p-5 border-b border-white/10">
          <DialogHeader className="space-y-1">
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 flex items-center justify-center text-[#D4AF37] mb-1">
              <UserPlus className="w-5 h-5" />
            </div>
            <DialogTitle className="text-lg font-bold text-[#F8FAFC]">
              Nova Mensagem Direta
            </DialogTitle>
            <p className="text-xs text-[#94A3B8]">
              Selecione um colega de equipe para iniciar uma conversa privada.
            </p>
          </DialogHeader>

          <div className="relative mt-4">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-2.5" />
            <Input
              placeholder="Buscar por nome ou setor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 text-xs bg-[#0B0C11] border-white/10 text-[#F8FAFC] focus:bg-[#0F111A]"
              autoFocus
            />
          </div>
        </div>

        <div className="max-h-80 overflow-y-auto p-3 space-y-1 divide-y divide-white/10">
          {filteredUsers.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#94A3B8]">
              Nenhum colega encontrado para os critérios de busca.
            </div>
          ) : (
            filteredUsers.map((user) => {
              const online = isUserOnline(user.id)
              return (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => handleStartChat(user)}
                  disabled={isStarting}
                  className="w-full pt-2 first:pt-0 flex items-center gap-3 p-2.5 rounded-xl hover:bg-[#1B1F2A] text-left transition-colors group"
                >
                  <div className="relative shrink-0">
                    <UserAvatar
                      user={user}
                      name={user.name}
                      className="w-10 h-10 ring-1 ring-white/10 group-hover:ring-[#D4AF37]/40"
                      fallbackClassName="text-xs font-bold"
                    />
                    <span
                      className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#161922] ${
                        online ? 'bg-emerald-500' : 'bg-[#475569]'
                      }`}
                      title={online ? 'Online' : 'Offline'}
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-xs font-bold text-[#F8FAFC] truncate group-hover:text-[#D4AF37]">
                        {user.name}
                      </h4>
                      <Badge
                        variant="outline"
                        className={`text-[9px] px-1.5 py-0 h-4 rounded uppercase font-semibold ${
                          user.role === 'gestor'
                            ? 'bg-amber-500/10 text-amber-400 border-amber-500/25'
                            : 'bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/25'
                        }`}
                      >
                        {user.role}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-[#94A3B8] mt-0.5">
                      <span className="flex items-center gap-1">
                        <Building2 className="w-3 h-3 text-[#64748B]" />
                        {user.sector || 'Geral'}
                      </span>
                      <span>•</span>
                      <span className={online ? 'text-emerald-400 font-medium' : 'text-[#64748B]'}>
                        {online ? 'Online agora' : 'Offline'}
                      </span>
                    </div>
                  </div>

                  <MessageSquare className="w-4 h-4 text-[#475569] group-hover:text-[#D4AF37] group-hover:translate-x-0.5 transition-all" />
                </button>
              )
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
