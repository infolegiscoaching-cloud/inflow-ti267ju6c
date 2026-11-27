import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react'
import pb from '@/lib/pocketbase/client'
import type {
  UserRecord,
  SectorRecord,
  ChatMessageRecord,
  ChatNotificationItem,
  WhatsAppMessageRecord,
  WhatsAppAssignmentRecord,
} from '@/types'
import { sectorService, userService, whatsappService } from '@/services/dataService'
import { useRealtime } from '@/hooks/use-realtime'
import { soundNotifier } from '@/lib/soundNotifier'
import { useToast } from '@/hooks/use-toast'
import {
  getUserAvatarUrl,
  formatPhone,
  getSectorDisplayName,
  normalizeOperatorName,
  extractUserSectors,
  isSectorMatch,
} from '@/lib/formatters'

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
  // Contador estilo WhatsApp para mensagens de WhatsApp não lidas (por número::contato)
  waUnreadCounts: Record<string, number>
  markWhatsAppConversationAsRead: (numberId: string, contactNumber: string) => void
  totalWaUnreadCount: number
  onlineUserIds: Set<string>
  isUserOnline: (userId: string) => boolean
  // WhatsApp-style chat notifications
  chatNotifications: ChatNotificationItem[]
  dismissChatNotification: (id: string) => void
  openChatConversation: (target: string | ChatNotificationItem) => void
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
  const [waUnreadCounts, setWaUnreadCounts] = useState<Record<string, number>>({})
  // Última mensagem visualizada por conversa de WhatsApp (numberId::contact -> ISO date).
  // Serve para NÃO recontar mensagens antigas ao recarregar a página.
  const waLastReadRef = React.useRef<Record<string, string>>({})
  // Índice, por conversa (numberId::contact), do timestamp da última mensagem
  // recebida — atualizado em tempo real pelo listener de whatsapp_messages.
  const waLatestMessageRef = React.useRef<Record<string, string>>({})
  const [chatNotifications, setChatNotifications] = useState<ChatNotificationItem[]>([])

  // ---------------------------------------------------------------------------
  // Persistência por usuário dos contadores de não lidas (mesma abordagem do
  // chat interno: localStorage com chave por usuário, zerando só ao visualizar).
  // ---------------------------------------------------------------------------
  const readUnreadStorage = useCallback((key: string): Record<string, number> => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as Record<string, number>) : {}
    } catch {
      return {}
    }
  }, [])

  const writeUnreadStorage = useCallback((key: string, value: Record<string, number>) => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* storage indisponível — segue só em memória */
    }
  }, [])

  // (Re)carrega os contadores do usuário logado ao iniciar sessão / trocar de usuário
  useEffect(() => {
    if (!currentUser?.id) return
    setUnreadCounts(readUnreadStorage(`inflow_unread_chat_${currentUser.id}`))
    setWaUnreadCounts(readUnreadStorage(`inflow_unread_wa_${currentUser.id}`))
    try {
      waLastReadRef.current = JSON.parse(
        localStorage.getItem(`inflow_wa_lastread_${currentUser.id}`) || '{}',
      ) as Record<string, string>
    } catch {
      waLastReadRef.current = {}
    }
  }, [currentUser?.id, readUnreadStorage])

  // Persiste sempre que os contadores mudam
  useEffect(() => {
    if (!currentUser?.id) return
    writeUnreadStorage(`inflow_unread_chat_${currentUser.id}`, unreadCounts)
  }, [unreadCounts, currentUser?.id, writeUnreadStorage])

  useEffect(() => {
    if (!currentUser?.id) return
    writeUnreadStorage(`inflow_unread_wa_${currentUser.id}`, waUnreadCounts)
  }, [waUnreadCounts, currentUser?.id, writeUnreadStorage])

  const [isChatTabActive, setIsChatTabActive] = useState<boolean>(false)
  const chatNavHandlerRef = React.useRef<((convId: string) => void) | null>(null)
  const waNavHandlerRef = React.useRef<((numberId: string) => void) | null>(null)
  const taskNavHandlerRef = React.useRef<((taskId: string) => void) | null>(null)
  const processedMessageIdsRef = React.useRef<Set<string>>(new Set())
  const processedWaMessageIdsRef = React.useRef<Set<string>>(new Set())
  const { toast } = useToast()

  const refreshSectors = async () => {
    try {
      const list = await sectorService.getAll()
      setAllSectors(list)
    } catch (err) {
      console.error('Error fetching sectors:', err)
    }
  }

  // Single-flight: se já existe um GET users em andamento, novos pedidos são
  // coalescidos em vez de disparar outro GET em paralelo (evita rajadas 429).
  const usersInFlightRef = React.useRef(false)
  const usersPendingRef = React.useRef(false)
  const refreshUsers = async () => {
    if (usersInFlightRef.current) {
      usersPendingRef.current = true
      return
    }
    usersInFlightRef.current = true
    try {
      const usersList = await pb.collection('users').getFullList<UserRecord>({
        sort: 'name',
      })
      setAllUsers(usersList)
    } catch (err) {
      console.error('Error refreshing users:', err)
    } finally {
      usersInFlightRef.current = false
      if (usersPendingRef.current) {
        usersPendingRef.current = false
        // Repete UMA vez depois que o voo anterior terminou (coalescência)
        setTimeout(() => {
          refreshUsers()
        }, 0)
      }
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
    setWaUnreadCounts({})
    waLastReadRef.current = {}
    waLatestMessageRef.current = {}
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
    (target: string | ChatNotificationItem) => {
      if (typeof target === 'object' && target !== null) {
        // Objeto ChatNotificationItem completo clicado
        const notif = target
        setChatNotifications((prev) => prev.filter((item) => item.id !== notif.id))

        if (notif.sourceType === 'whatsapp') {
          const numId =
            notif.whatsappNumberId ||
            (notif.conversationId ? notif.conversationId.replace('wa-num-', '') : '')
          if (numId && waNavHandlerRef.current) {
            waNavHandlerRef.current(numId)
          }
          return
        }

        // Chat Interno
        const convId = notif.conversationId || ''
        if (convId) {
          setSelectedConversationId(convId)
          if (chatNavHandlerRef.current) {
            chatNavHandlerRef.current(convId)
          }
        }
        return
      }

      // String legada (conversationId)
      if (typeof target === 'string') {
        const conversationId = target
        setChatNotifications((prev) =>
          prev.filter((item) => item.conversationId !== conversationId),
        )
        if (conversationId.startsWith('wa-num-')) {
          const numId = conversationId.replace('wa-num-', '')
          if (waNavHandlerRef.current) {
            waNavHandlerRef.current(numId)
          }
          return
        }

        setSelectedConversationId(conversationId)
        if (chatNavHandlerRef.current) {
          chatNavHandlerRef.current(conversationId)
        }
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
    return extractUserSectors(user)
  }

  const canViewSector = (sector: string): boolean => {
    if (!currentUser) return true
    if (currentUser.role === 'gestor') return true
    if (!sector) return false
    const mySectors = getUserSectors(currentUser)
    return mySectors.some((s) => isSectorMatch(s, sector, allSectors))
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
    return mySectors.some((s) => otherSectors.some((os) => isSectorMatch(s, os, allSectors)))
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

  // Zera o contador de uma conversa de WhatsApp ao visualizá-la e registra a
  // última mensagem vista (para não recontar mensagens antigas ao recarregar).
  const markWhatsAppConversationAsRead = useCallback(
    (numberId: string, contactNumber: string) => {
      if (!numberId || !contactNumber) return
      const key = `${numberId}::${contactNumber}`
      setWaUnreadCounts((prev) => {
        if (!prev[key]) return prev
        const next = { ...prev }
        delete next[key]
        return next
      })
      const lastMsgTs = (waLatestMessageRef.current[key] || '').toString()
      if (lastMsgTs && currentUser?.id) {
        waLastReadRef.current[key] = lastMsgTs
        try {
          localStorage.setItem(
            `inflow_wa_lastread_${currentUser.id}`,
            JSON.stringify(waLastReadRef.current),
          )
        } catch {
          /* storage indisponível */
        }
      }
    },
    [currentUser?.id],
  )

  const totalWaUnreadCount = useMemo(() => {
    return Object.values(waUnreadCounts).reduce((acc, curr) => acc + curr, 0)
  }, [waUnreadCounts])

  // ---------------------------------------------------------------------------
  // Cache de vínculos ativos de WhatsApp (whatsapp_assignments).
  // Antes: cada mensagem recebida via realtime consultava getActiveAssignments
  // (GET full-list) — com o backfill inserindo mensagens em lote, cada navegador
  // aberto disparava dezenas de GETs por segundo (429 Too Many Requests).
  // Agora: uma única consulta ao entrar + realtime da própria coleção mantendo
  // o cache fresco. Zero GETs por mensagem recebida.
  // ---------------------------------------------------------------------------
  const [waActiveAssignments, setWaActiveAssignments] = useState<WhatsAppAssignmentRecord[]>([])
  const waAssignmentsInFlightRef = React.useRef(false)
  const refreshWaActiveAssignments = useCallback(async () => {
    if (waAssignmentsInFlightRef.current) return
    waAssignmentsInFlightRef.current = true
    try {
      const list = await whatsappService.getActiveAssignments()
      setWaActiveAssignments(list)
    } catch {
      /* falha silenciosa: mantém o cache anterior */
    } finally {
      waAssignmentsInFlightRef.current = false
    }
  }, [])

  useEffect(() => {
    if (currentUser?.id) {
      refreshWaActiveAssignments()
    }
  }, [currentUser?.id, refreshWaActiveAssignments])

  useRealtime<WhatsAppAssignmentRecord>(
    'whatsapp_assignments',
    () => {
      refreshWaActiveAssignments()
    },
    Boolean(currentUser),
  )

  // Global realtime listener for chat messages:
  // Individual notification ONLY if the message's conversation involves the logged-in user:
  // - Direct conversation where currentUser is in participants
  // - Channel conversation belonging to currentUser's sector or 'Geral'
  // - Gestor receives for all conversations
  // Deduplicação: cada mensagem só gera um popup
  useRealtime<ChatMessageRecord>(
    'chat_messages',
    async (e) => {
      if (e.action === 'create' && e.record) {
        const newMsg = e.record

        // Deduplicação estrita: uma notificação por mensagem
        if (newMsg.id && processedMessageIdsRef.current.has(newMsg.id)) {
          return
        }
        if (newMsg.id) {
          processedMessageIdsRef.current.add(newMsg.id)
          // Limitar tamanho do Set em memória
          if (processedMessageIdsRef.current.size > 200) {
            const first = processedMessageIdsRef.current.values().next().value
            if (first) processedMessageIdsRef.current.delete(first)
          }
        }

        // Nunca disparar popup pela própria mensagem do usuário
        if (currentUser && newMsg.sender !== currentUser.id) {
          const isDocFocused =
            typeof document !== 'undefined' && typeof document.hasFocus === 'function'
              ? document.hasFocus()
              : true

          // Apenas suprimir o popup e som se o usuário estiver EXATAMENTE na aba do Chat ('chat'),
          // com ESTA mesma conversa selecionada/aberta, e com o navegador em foco.
          const isViewingThisExactChatInFocus =
            isChatTabActive && selectedConversationId === newMsg.conversation && isDocFocused

          if (isViewingThisExactChatInFocus) {
            return
          }

          try {
            // Fetch conversation details to verify if currentUser has access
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
            let senderName = 'Colega de equipe'
            if (sender?.name) {
              senderName = normalizeOperatorName(sender.name)
            } else if (newMsg.expand?.sender?.name) {
              senderName = normalizeOperatorName(newMsg.expand.sender.name)
            }
            const senderAvatar = sender ? getUserAvatarUrl(sender) : null

            let conversationTitle = ''
            if (conv.type === 'channel') {
              conversationTitle = conv.title || conv.sector || 'Canal Geral'
            } else {
              conversationTitle = sender?.sector ? `Direto • ${sender.sector}` : 'Mensagem Direta'
            }

            const previewText = newMsg.text?.trim()
              ? newMsg.text
              : newMsg.attachments && newMsg.attachments.length > 0
                ? '📎 Enviou um anexo'
                : 'Nova mensagem'

            const notificationId = `chat-notif-${newMsg.id || Date.now()}`

            const notificationItem: ChatNotificationItem = {
              id: notificationId,
              sourceType: 'internal',
              title: 'Chat Interno',
              conversationId: newMsg.conversation,
              conversationType: conv.type === 'channel' ? 'channel' : 'direct',
              conversationTitle,
              senderId: newMsg.sender,
              senderName,
              avatarUrl: senderAvatar,
              sender,
              messageText: previewText,
              timestamp: new Date().toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              }),
            }

            // Push to WhatsApp-style popup stack (max 4 visible, latest first)
            setChatNotifications((prev) => [
              notificationItem,
              ...prev.filter((item) => item.id !== notificationId).slice(0, 3),
            ])

            // Auto-dismiss popup after ~6.5 seconds
            setTimeout(() => {
              setChatNotifications((prev) => prev.filter((item) => item.id !== notificationId))
            }, 6500)
          } catch (fetchErr) {
            console.warn('Erro ao processar notificação de mensagem:', fetchErr)
          }
        }
      }
    },
    Boolean(currentUser),
  )

  // Listener em tempo real para novas mensagens recebidas de clientes no WhatsApp por setor
  // Respeita permissões: gestores ou operadores do setor / ativos na linha
  // Deduplicação garantida por ID de mensagem
  useRealtime<WhatsAppMessageRecord>(
    'whatsapp_messages',
    async (e) => {
      if (e.action === 'create' && e.record) {
        const waMsg = e.record

        // Deduplicação estrita: uma notificação por mensagem
        if (waMsg.id && processedWaMessageIdsRef.current.has(waMsg.id)) {
          return
        }
        if (waMsg.id) {
          processedWaMessageIdsRef.current.add(waMsg.id)
          if (processedWaMessageIdsRef.current.size > 200) {
            const first = processedWaMessageIdsRef.current.values().next().value
            if (first) processedWaMessageIdsRef.current.delete(first)
          }
        }

        // Não disparar popup pela própria mensagem enviada pelo usuário no Inflow
        if (waMsg.direction === 'outbound' && waMsg.operator_user === currentUser?.id) {
          return
        }

        // Somente mensagens inbound (ou outbound vindas do celular do setor que a equipe precisa acompanhar)
        // Para clientes externos: sempre notificar quem tem acesso à linha
        if (waMsg.direction === 'inbound') {
          // Checar se o usuário atual é gestor ou tem acesso a esta linha / setor
          const isGestor = currentUser?.role === 'gestor'
          const mySectors = getUserSectors(currentUser)
          const resolvedSector = getSectorDisplayName(waMsg.sector, allSectors)
          const isMySector = mySectors.some(
            (s) =>
              s.toLowerCase() === (waMsg.sector || '').toLowerCase() ||
              s.toLowerCase() === resolvedSector.toLowerCase() ||
              (resolvedSector.toLowerCase() === 'financeiro' &&
                s.toLowerCase() === 'administrativo'),
          )

          // Checar se o colaborador está ativo neste número de WhatsApp via cache
          // local (zero GETs por mensagem — ver refreshWaActiveAssignments)
          const isAssigned = waActiveAssignments.some(
            (a) =>
              a.whatsapp_number === waMsg.whatsapp_number &&
              a.user === currentUser?.id &&
              a.is_active,
          )

          if (!isGestor && !isMySector && !isAssigned) {
            return
          }

          // Incrementar contador de não lidas estilo WhatsApp (por número::contato)
          const waKey = `${waMsg.whatsapp_number}::${waMsg.contact_number}`
          waLatestMessageRef.current[waKey] = waMsg.created || new Date().toISOString()
          // Mensagem já visualizada antes (lastRead >= timestamp): não reconta
          const lastReadTs = waLastReadRef.current[waKey]
          if (!lastReadTs || lastReadTs < waLatestMessageRef.current[waKey]) {
            setWaUnreadCounts((prev) => ({
              ...prev,
              [waKey]: (prev[waKey] || 0) + 1,
            }))
          }

          // Disparar som de notificação oficial do sistema
          soundNotifier.playChime()

          const notifId = `wa-notif-${waMsg.id || Date.now()}`
          const senderDisplayName = waMsg.contact_name?.trim()
            ? waMsg.contact_name.trim()
            : formatPhone(waMsg.contact_number) || waMsg.contact_number

          const sectorDisplay = resolvedSector || 'Geral'
          const previewText = waMsg.text?.trim()
            ? waMsg.text
            : waMsg.media_type
              ? `📎 [${waMsg.media_type}]`
              : 'Nova mensagem recebida no WhatsApp'

          const notifItem: ChatNotificationItem = {
            id: notifId,
            sourceType: 'whatsapp',
            title: `WhatsApp — Linha ${sectorDisplay}`,
            senderName: senderDisplayName,
            messageText: previewText,
            timestamp: new Date().toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
            avatarUrl: null,
            whatsappNumberId: waMsg.whatsapp_number,
            sector: waMsg.sector,
            sectorDisplayName: sectorDisplay,
            contactNumber: formatPhone(waMsg.contact_number),
            contactName: waMsg.contact_name,
            conversationId: `wa-num-${waMsg.whatsapp_number}`,
          }

          setChatNotifications((prev) => [
            notifItem,
            ...prev.filter((item) => item.id !== notifId).slice(0, 3),
          ])

          setTimeout(() => {
            setChatNotifications((prev) => prev.filter((item) => item.id !== notifId))
          }, 7000)
        }
      }
    },
    Boolean(currentUser),
  )

  // Realtime listener for sectors & users
  useRealtime<SectorRecord>('sectors', () => {
    refreshSectors()
  })

  // Realtime de users APENAS para mudanças de perfil/conta (create/delete).
  // O heartbeat grava last_seen a cada 45s por operador e dispara um evento
  // 'update' — sem filtro, TODOS os navegadores refaziam refreshUsers +
  // checkSetupStatus em cadeia a cada heartbeat (rajada de GETs por segundo).
  // IMPORTANTE: e.record do PocketBase traz o registro COMPLETO (não só os
  // campos alterados), então "campo in record" é sempre verdadeiro. O filtro
  // correto compara o registro recebido contra o cache local (allUsers).
  const allUsersRef = React.useRef<UserRecord[]>([])
  allUsersRef.current = allUsers
  const refreshUsersRef = React.useRef(refreshUsers)
  refreshUsersRef.current = refreshUsers
  useRealtime<UserRecord>(
    'users',
    (e) => {
      if (e.action !== 'update') {
        // create/delete: sempre recarrega
        refreshUsersRef.current()
        checkSetupStatus()
        return
      }
      const rec = (e.record || {}) as Partial<UserRecord>
      if (!rec?.id) return
      const known = allUsersRef.current.find((u) => u.id === rec.id)
      if (!known) {
        // Usuário novo ou lista ainda não carregada
        refreshUsersRef.current()
        checkSetupStatus()
        return
      }
      // Heartbeat (só last_seen mudou) NÃO passa por aqui
      const profileChanged =
        known.name !== rec.name ||
        known.role !== rec.role ||
        known.verified !== rec.verified ||
        known.avatar !== rec.avatar ||
        JSON.stringify(extractUserSectors(known)) !==
          JSON.stringify(extractUserSectors(rec as UserRecord))
      if (profileChanged) {
        refreshUsersRef.current()
        checkSetupStatus()
      }
    },
    Boolean(currentUser),
  )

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
        waUnreadCounts,
        markWhatsAppConversationAsRead,
        totalWaUnreadCount,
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
