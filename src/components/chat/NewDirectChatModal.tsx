import React, { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Search, MessageSquare, UserPlus, Building2, CheckCircle2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { getAvatarUrl, getInitials, getSectorColor } from '@/lib/formatters'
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

  // Filter available users:
  // - exclude current user
  // - Gestor can chat with anyone
  // - Colaborador sees colleagues in the same sector (and gestor)
  const availableUsers = allUsers.filter((u) => {
    if (!currentUser || u.id === currentUser.id) return false
    if (currentUser.role === 'gestor') return true
    // Colaborador can see users from same sector OR gestor
    return u.sector === currentUser.sector || u.role === 'gestor'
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
      <DialogContent className="sm:max-w-md bg-white border border-slate-200 shadow-2xl rounded-2xl p-0 overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <DialogHeader className="space-y-1">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mb-1">
              <UserPlus className="w-5 h-5" />
            </div>
            <DialogTitle className="text-lg font-bold text-slate-900">
              Nova Mensagem Direta
            </DialogTitle>
            <p className="text-xs text-slate-500">
              Selecione um colega de equipe para iniciar uma conversa privada.
            </p>
          </DialogHeader>

          <div className="relative mt-4">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <Input
              placeholder="Buscar por nome ou setor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 text-xs bg-slate-50 border-slate-200 focus:bg-white"
              autoFocus
            />
          </div>
        </div>

        <div className="max-h-80 overflow-y-auto p-3 space-y-1 divide-y divide-slate-100">
          {filteredUsers.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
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
                  className="w-full pt-2 first:pt-0 flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 text-left transition-colors group"
                >
                  <div className="relative shrink-0">
                    <Avatar className="w-10 h-10 ring-1 ring-slate-200 group-hover:ring-indigo-300">
                      <AvatarImage src={getAvatarUrl(user.name, user.name)} />
                      <AvatarFallback className="text-xs font-bold bg-indigo-100 text-indigo-700">
                        {getInitials(user.name)}
                      </AvatarFallback>
                    </Avatar>
                    <span
                      className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${
                        online ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                      title={online ? 'Online' : 'Offline'}
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-xs font-bold text-slate-900 truncate group-hover:text-indigo-600">
                        {user.name}
                      </h4>
                      <Badge
                        variant="outline"
                        className={`text-[9px] px-1.5 py-0 h-4 rounded uppercase font-semibold ${
                          user.role === 'gestor'
                            ? 'bg-amber-500/10 text-amber-700 border-amber-300'
                            : 'bg-indigo-500/10 text-indigo-700 border-indigo-200'
                        }`}
                      >
                        {user.role}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                      <span className="flex items-center gap-1">
                        <Building2 className="w-3 h-3 text-slate-400" />
                        {user.sector || 'Geral'}
                      </span>
                      <span>•</span>
                      <span className={online ? 'text-emerald-600 font-medium' : 'text-slate-400'}>
                        {online ? 'Online agora' : 'Offline'}
                      </span>
                    </div>
                  </div>

                  <MessageSquare className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all" />
                </button>
              )
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
