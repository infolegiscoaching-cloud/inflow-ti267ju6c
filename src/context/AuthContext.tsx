import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react'
import pb from '@/lib/pocketbase/client'
import type {
  UserRecord,
  SectorRecord,
  ChatMessageRecord,
  ChatNotificationItem,
  WhatsAppMessageRecord,
} from '@/types'
import { sectorService, userService, whatsappService } from '@/services/dataService'
import { useRealtime } from '@/hooks/use-realtime'
import { soundNotifier } from '@/lib/soundNotifier'
import { useToast } from '@/hooks/use-toast'
import { getUserAvatarUrl } from '@/lib/formatters'

interface AuthContextType {
  currentUser: UserRecord | null
  isAuthenticated: boolean
  allUsers: UserRecord[]
  allSectors: SectorRecord[]
  isLoading: boolean
  systemHasUsers: boolean | null
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>
  logout: () => void
  checkSetupStatus: () => Promise<boolean>
  refreshUsers: () => Promise<void>
  updateCurrentUserAvatar: (file: File | null) => Promise<UserRecord>
  refreshSectors: () => Promise<void>
  getUserSectors: (user?: UserRecord | null) => string[]
  canViewSector: (sector: string) => boolean
  canViewAssignee: (assigneeId?: string) => boolean
  canViewItem: (item: { sector?: string; created_by?: string; assignee?: string }) => boolean
  // Chat state & unread notifications
  selectedConversationId: string | null
  setSelectedConversationId: (id: string | null) => void
  unreadCounts: Record<string, number>
  markConversationAsRead: (conversationId: string) => void
  totalUnreadCount: number
  onlineUserIds: Set<string>
  isUserOnline: (userId: string) => boolean
  // WhatsApp-style chat notifications
  chatNotifications: ChatNotificationItem[]
  dismissChatNotification: (id: string) => void
  openChatConversation: (conversationId: string) => void
  setChatNavigationHandler: (handler: ((conversationId: string) => void) | null) => void
  isChatTabActive: boolean
  setIsChatTabActive: (active: boolean) => void
  // WhatsApp Sector Navigation
  setWhatsAppNavigationHandler: (handler: ((numberId: string) => void) | null) => void
  // Global Task modal opener
  openTaskById: (taskId: string) => void
  setTaskNavigationHandler: (handler: ((taskId: string) => void) | null) => void
}
const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserRecord | null>(null)
  const [allUsers, setAllUsers] = useState<UserRecord[]>([])
  const [allSectors, setAllSectors] = useState<SectorRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [systemHasUsers, setSystemHasUsers] = useState<boolean | null>(null)
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null)
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({})
  const [chatNotifications, setChatNotifications] = useState<ChatNotificationItem[]>([])
  const [isChatTabActive, setIsChatTabActive] = useState<boolean>(false)
  const chatNavHandlerRef = React.useRef<((convId: string) => void) | null>(null)
  const waNavHandlerRef = React.useRef<((numberId: string) => void) | null>(null)
  const taskNavHandlerRef = React.useRef<((taskId: string) => void) | null>(null)
  const { toast } = useToast()

  const refreshSectors = async () => {
    try {
      const list = await sectorService.getAll()
      setAllSectors(list)
    } catch (err) {
      console.error('Error fetching sectors:', err)
    }
  }

  const refreshUsers = async () => {
    try {
      const usersList = await pb.collection('users').getFullList<UserRecord>({
        sort: 'name',
      })
      setAllUsers(usersList)
      return
    } catch (err) {
      console.error('Error refreshing users:', err)
    }
  }

  const checkSetupStatus = async (): Promise<boolean> => {
    try {
      const status = await userService.checkSystemSetupStatus()
      setSystemHasUsers(status.has_users)
      return status.has_users
    } catch {
      try {
        const count = await pb.collection('users').getList(1, 1)
        const has = count.totalItems > 0
        setSystemHasUsers(has)
        return has
      } catch {
        return false
      }
    }
  }

  // Initialize auth state from existing PocketBase authStore
  useEffect(() => {
    const initAuth = async () => {
      setIsLoading(true)
      try {
        const hasUsers = await checkSetupStatus()

        if (pb.authStore.isValid && pb.authStore.record) {
          const rawRecord = pb.authStore.record as any

          // Re-validate token with PocketBase users collection
          try {
            const authData = await pb.collection('users').authRefresh<UserRecord>()
            // Check verified status: unverified operators cannot access
            if (!authData.record.verified) {
              pb.authStore.clear()
              setCurrentUser(null)
              toast({
                title: 'Acesso pendente de ativação',
                description: 'Por favor, ative sua conta através do link recebido por e-mail.',
                variant: 'destructive',
              })
            } else {
              setCurrentUser(authData.record)
            }
          } catch {
            // If token expired, clear auth
            pb.authStore.clear()
            setCurrentUser(null)
          }
        } else {
          setCurrentUser(null)
        }

        await Promise.all([refreshSectors(), refreshUsers()])
      } catch (err) {
        console.error('Error initializing auth:', err)
      } finally {
        setIsLoading(false)
      }
    }

    initAuth()
  }, [])

  const login = async (
    email: string,
    password: string,
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const authData = await pb
        .collection('users')
        .authWithPassword<UserRecord>(email.trim().toLowerCase(), password)

      // Strict requirement: conta não validada não deve conseguir logar
      if (!authData.record.verified) {
        pb.authStore.clear()
        setCurrentUser(null)
        return {
          success: false,
          error:
            'Sua conta ainda não foi ativada. Verifique o link de confirmação enviado para seu e-mail para definir sua senha e liberar o acesso.',
        }
      }

      setCurrentUser(authData.record)
      await Promise.all([refreshUsers(), refreshSectors()])
      return { success: true }
    } catch (err: any) {
      console.error('Login error:', err)
      let msg = 'E-mail ou senha incorretos. Verifique suas credenciais.'
      if (err?.data?.message) {
        msg = err.data.message
      } else if (err?.message) {
        msg = err.message
      }
      return { success: false, error: msg }
    }
  }

  const logout = () => {
    pb.authStore.clear()
    setCurrentUser(null)
    setSelectedConversationId(null)
    setUnreadCounts({})
    setChatNotifications([])
  }

  const setChatNavigationHandler = useCallback((handler: ((convId: string) => void) | null) => {
    chatNavHandlerRef.current = handler
  }, [])

  const setWhatsAppNavigationHandler = useCallback((handler: ((numId: string) => void) | null) => {
    waNavHandlerRef.current = handler
  }, [])

  const setTaskNavigationHandler = useCallback((handler: ((taskId: string) => void) | null) => {
    taskNavHandlerRef.current = handler
  }, [])

  const openTaskById = useCallback((taskId: string) => {
    if (!taskId) return
    if (taskNavHandlerRef.current) {
      taskNavHandlerRef.current(taskId)
    }
  }, [])

  const dismissChatNotification = useCallback((id: string) => {
    setChatNotifications((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const openChatConversation = useCallback(
    (conversationId: string) => {
      // Dismiss any popups for this conversation
      setChatNotifications((prev) => prev.filter((item) => item.conversationId !== conversationId))
      if (conversationId.startsWith('wa-num-')) {
        const numId = conversationId.replace('wa-num-', '')
        if (waNavHandlerRef.current) {
          waNavHandlerRef.current(numId)
        }
        return
      }

      setSelectedConversationId(conversationId)
      // Call navigation handler if registered
      if (chatNavHandlerRef.current) {
        chatNavHandlerRef.current(conversationId)
      }
    },
    [setSelectedConversationId],
  )

  const updateCurrentUserAvatar = async (file: File | null): Promise<UserRecord> => {
    if (!currentUser) throw new Error('Usuário não autenticado.')
    let updated: UserRecord
    if (file) {
      updated = await userService.uploadAvatar(currentUser.id, file)
    } else {
      updated = await userService.removeAvatar(currentUser.id)
    }
    setCurrentUser(updated)
    await refreshUsers()
    return updated
  }

  // Visibility Rules:
  // 1. Gestores see everything
  // 2. Colaboradores see items belonging to ANY of their sectors, items created by them or assigned to them
  const getUserSectors = (user?: UserRecord | null): string[] => {
    if (!user) return []
    const list: string[] = []
    if (Array.isArray(user.setores)) {
      user.setores.forEach((s) => {
        const trimmed = (s || '').trim()
        if (trimmed && !list.includes(trimmed)) list.push(trimmed)
      })
    }
    if (user.sector && !list.includes(user.sector.trim())) {
      list.push(user.sector.trim())
    }
    return list
  }

  const canViewSector = (sector: string): boolean => {
    if (!currentUser) return true
    if (currentUser.role === 'gestor') return true
    if (!sector) return false
    const mySectors = getUserSectors(currentUser)
    return mySectors.some((s) => s.toLowerCase() === sector.toLowerCase())
  }

  const canViewAssignee = (assigneeId?: string): boolean => {
    if (!currentUser) return true
    if (currentUser.role === 'gestor') return true
    if (!assigneeId) return true
    if (assigneeId === currentUser.id) return true
    const assigneeUser = allUsers.find((u) => u.id === assigneeId)
    if (!assigneeUser) return true
    const mySectors = getUserSectors(currentUser)
    const otherSectors = getUserSectors(assigneeUser)
    return mySectors.some((s) => otherSectors.some((os) => os.toLowerCase() === s.toLowerCase()))
  }

  // Helper universal para verificar visibilidade de itens (compromissos, tarefas, etc)
  const canViewItem = (item: {
    sector?: string
    created_by?: string
    assignee?: string
  }): boolean => {
    if (!currentUser) return true
    if (currentUser.role === 'gestor') return true
    if (item.created_by && item.created_by === currentUser.id) return true
    if (item.assignee && item.assignee === currentUser.id) return true
    if (item.sector && canViewSector(item.sector)) return true
    return false
  }

  // Heartbeat loop for the currently logged in user
  useEffect(() => {
    if (!currentUser?.id) return

    // Send initial heartbeat immediately
    userService.sendHeartbeat()

    // Send heartbeat every 45 seconds while session is active
    const interval = setInterval(() => {
      if (pb.authStore.isValid && currentUser?.id) {
        userService.sendHeartbeat()
      }
    }, 45000)

    return () => clearInterval(interval)
  }, [currentUser?.id])

  // Active online presence: based on actual last_seen heartbeat within past 2.5 minutes
  const onlineUserIds = useMemo(() => {
    const ids = new Set<string>()
    if (currentUser?.id) {
      ids.add(currentUser.id)
    }
    const nowMs = Date.now()
    const thresholdMs = 2.5 * 60 * 1000 // 2.5 minutes threshold

    allUsers.forEach((u) => {
      if (u.id === currentUser?.id) {
        ids.add(u.id)
        return
      }
      if (u.last_seen) {
        // PocketBase autodate or custom date format
        const seenDate = new Date(u.last_seen.replace(' ', 'T')).getTime()
        if (!isNaN(seenDate) && nowMs - seenDate <= thresholdMs) {
          ids.add(u.id)
        }
      }
    })
    return ids
  }, [currentUser, allUsers])

  const isUserOnline = useCallback(
    (userId: string) => {
      if (!userId) return false
      if (userId === currentUser?.id) return true
      return onlineUserIds.has(userId)
    },
    [currentUser, onlineUserIds],
  )

  const markConversationAsRead = useCallback((conversationId: string) => {
    setUnreadCounts((prev) => {
      if (!prev[conversationId]) return prev
      const next = { ...prev }
      delete next[conversationId]
      return next
    })
  }, [])

  const totalUnreadCount = useMemo(() => {
    return Object.values(unreadCounts).reduce((acc, curr) => acc + curr, 0)
  }, [unreadCounts])

  // Global realtime listener for chat messages:
  // Individual notification ONLY if the message's conversation involves the logged-in user:
  // - Direct conversation where currentUser is in participants
  // - Channel conversation belonging to currentUser's sector or 'Geral'
  // - Gestor receives for all conversations
  // Condition to suppress popup:
  // - Message is from the logged-in user themselves
  // - User is currently in the chat module AND has this exact conversation open and document has focus
  useRealtime<ChatMessageRecord>(
    'chat_messages',
    async (e) => {
      if (e.action === 'create' && e.record) {
        const newMsg = e.record
        // Nunca notificar o próprio remetente
        if (currentUser && newMsg.sender !== currentUser.id) {
          const isDocFocused =
            typeof document !== 'undefined' && typeof document.hasFocus === 'function'
              ? document.hasFocus()
              : true

          // Regra precisa de supressão:
          // Apenas suprimir o popup e som se o usuário estiver EXATAMENTE na aba/módulo do Chat ('chat'),
          // com ESTA mesma conversa selecionada/aberta, e com o navegador/documento em foco.
          // Em qualquer outra aba ou módulo (Tarefas, Agenda, Checklists, Produtividade, Secretária, Regras de Setor),
          // o popup de alerta DEVE ser exibido, conforme requisito.
          const isViewingThisExactChatInFocus =
            isChatTabActive && selectedConversationId === newMsg.conversation && isDocFocused

          if (isViewingThisExactChatInFocus) {
            // Conversa já está aberta diante dos olhos do usuário no chat
            return
          }

          try {
            // Fetch conversation details to verify if currentUser is actually involved
            const conv = await pb.collection('chat_conversations').getOne(newMsg.conversation)
            let userIsInvolved = false

            if (currentUser.role === 'gestor') {
              // Gestores receive notifications of all chats
              userIsInvolved = true
            } else if (conv.type === 'direct') {
              // Conversa particular: apenas se o colaborador atual for um dos participantes
              const participants = (conv.participants || []) as string[]
              userIsInvolved = participants.includes(currentUser.id)
            } else if (conv.type === 'channel') {
              // Grupo por setor e conversa geral:
              // colaborador só participa do canal do seu setor e do canal geral
              const channelSector = (conv.sector || '').trim()
              const channelTitle = (conv.title || '').trim().toLowerCase()
              const isGeral =
                !channelSector ||
                channelSector.toLowerCase() === 'geral' ||
                channelTitle.includes('geral')
              const mySectors = getUserSectors(currentUser)
              const isMySector = mySectors.some(
                (s) => s.toLowerCase() === channelSector.toLowerCase(),
              )

              userIsInvolved = isGeral || isMySector
            }

            if (!userIsInvolved) {
              return
            }

            // User is involved: increment unread count
            setUnreadCounts((prev) => ({
              ...prev,
              [newMsg.conversation]: (prev[newMsg.conversation] || 0) + 1,
            }))

            // Play single sound notification
            soundNotifier.playChime()

            // Resolve sender details
            const sender = allUsers.find((u) => u.id === newMsg.sender)
            const senderName = sender ? sender.name : 'Colega de equipe'
            const senderAvatar = sender ? getUserAvatarUrl(sender) : null

            // Determine channel/conversation title
            let conversationTitle = ''
            if (conv.type === 'channel') {
              conversationTitle = conv.title || conv.sector || 'Canal Geral'
            } else {
              // For direct chat, show either sender's sector or 'Mensagem Direta'
              conversationTitle = sender?.sector ? `Direto • ${sender.sector}` : 'Mensagem Direta'
            }

            const previewText = newMsg.text?.trim()
              ? newMsg.text
              : newMsg.attachments && newMsg.attachments.length > 0
                ? '📎 Enviou um anexo'
                : 'Nova mensagem'

            const notificationId = `chat-notif-${newMsg.id || Date.now()}-${Math.random().toString(36).slice(2, 6)}`

            const notificationItem: ChatNotificationItem = {
              id: notificationId,
              conversationId: newMsg.conversation,
              conversationType: conv.type === 'channel' ? 'channel' : 'direct',
              conversationTitle,
              senderId: newMsg.sender,
              senderName,
              senderAvatarUrl: senderAvatar,
              sender,
              messageText: previewText,
              timestamp: new Date().toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              }),
            }

            // Push to WhatsApp-style popup stack (max 3 visible, latest first)
            setChatNotifications((prev) => [notificationItem, ...prev.slice(0, 4)])

            // Auto-dismiss popup after ~5.5 seconds
            setTimeout(() => {
              setChatNotifications((prev) => prev.filter((item) => item.id !== notificationId))
            }, 5500)
          } catch (fetchErr) {
            console.warn('Erro ao processar notificação de mensagem:', fetchErr)
          }
        }
      }
    },
    Boolean(currentUser),
  )

  // Listener em tempo real para novas mensagens recebidas de clientes no WhatsApp por setor
  useRealtime<WhatsAppMessageRecord>(
    'whatsapp_messages',
    async (e) => {
      if (e.action === 'create' && e.record) {
        const waMsg = e.record
        // Somente mensagens recebidas de contatos externos geram notificação para a equipe
        if (waMsg.direction === 'inbound') {
          // Checar se o usuário atual é gestor ou está vinculado a este setor / número
          const isGestor = currentUser?.role === 'gestor'
          const mySectors = getUserSectors(currentUser)
          const isMySector = mySectors.some(
            (s) => s.toLowerCase() === (waMsg.sector || '').toLowerCase(),
          )

          // Checar se o colaborador está ativo neste número
          let isAssigned = false
          try {
            const activeList = await whatsappService.getActiveAssignments(waMsg.whatsapp_number)
            isAssigned = activeList.some((a) => a.user === currentUser?.id)
          } catch {
            /* intentionally ignored */
          }

          if (!isGestor && !isMySector && !isAssigned) {
            return
          }

          // Disparar som de notificação oficial do sistema
          soundNotifier.playChime()

          const notifId = `wa-notif-${waMsg.id || Date.now()}-${Math.random().toString(36).slice(2, 6)}`
          const contactTitle = waMsg.contact_name
            ? `${waMsg.contact_name} (${waMsg.contact_number})`
            : waMsg.contact_number

          const notifItem: ChatNotificationItem = {
            id: notifId,
            conversationId: `wa-num-${waMsg.whatsapp_number}`,
            conversationType: 'channel',
            conversationTitle: `WhatsApp • Setor ${waMsg.sector}`,
            senderId: waMsg.contact_number,
            senderName: contactTitle,
            messageText: waMsg.text,
            timestamp: new Date().toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          }

          setChatNotifications((prev) => [notifItem, ...prev.slice(0, 4)])

          setTimeout(() => {
            setChatNotifications((prev) => prev.filter((item) => item.id !== notifId))
          }, 6000)
        }
      }
    },
    Boolean(currentUser),
  )

  // Realtime listener for sectors & users
  useRealtime<SectorRecord>('sectors', () => {
    refreshSectors()
  })

  useRealtime<UserRecord>('users', () => {
    refreshUsers()
    checkSetupStatus()
  })

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAuthenticated: Boolean(currentUser),
        allUsers,
        allSectors,
        isLoading,
        systemHasUsers,
        login,
        logout,
        checkSetupStatus,
        refreshUsers,
        refreshSectors,
        updateCurrentUserAvatar,
        getUserSectors,
        canViewSector,
        canViewAssignee,
        canViewItem,
        selectedConversationId,
        setSelectedConversationId,
        unreadCounts,
        markConversationAsRead,
        totalUnreadCount,
        onlineUserIds,
        isUserOnline,
        chatNotifications,
        dismissChatNotification,
        openChatConversation,
        setChatNavigationHandler,
        isChatTabActive,
        setIsChatTabActive,
        setWhatsAppNavigationHandler,
        openTaskById,
        setTaskNavigationHandler,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
