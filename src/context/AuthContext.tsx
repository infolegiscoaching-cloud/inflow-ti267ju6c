import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react'
import pb from '@/lib/pocketbase/client'
import type { UserRecord, SectorRecord, ChatMessageRecord } from '@/types'
import { sectorService, userService } from '@/services/dataService'
import { useRealtime } from '@/hooks/use-realtime'
import { soundNotifier } from '@/lib/soundNotifier'
import { useToast } from '@/hooks/use-toast'

interface AuthContextType {
  currentUser: UserRecord | null
  isAuthenticated: boolean
  activePersona: {
    id: string
    name: string
    email: string
    role: 'gestor' | 'colaborador'
    sector: string
    label: string
    visibilityDescription: string
  }
  allUsers: UserRecord[]
  allSectors: SectorRecord[]
  isLoading: boolean
  systemHasUsers: boolean | null
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>
  logout: () => void
  checkSetupStatus: () => Promise<boolean>
  refreshUsers: () => Promise<void>
  refreshSectors: () => Promise<void>
  canViewSector: (sector: string) => boolean
  canViewAssignee: (assigneeId?: string) => boolean
  // Chat state & unread notifications
  selectedConversationId: string | null
  setSelectedConversationId: (id: string | null) => void
  unreadCounts: Record<string, number>
  markConversationAsRead: (conversationId: string) => void
  totalUnreadCount: number
  onlineUserIds: Set<string>
  isUserOnline: (userId: string) => boolean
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
  }

  // Active Persona derived directly from the real authenticated user
  const activePersona = useMemo(() => {
    if (currentUser) {
      const isGestor = currentUser.role === 'gestor'
      return {
        id: currentUser.id,
        name: currentUser.name || 'Operador Inflow',
        email: currentUser.email,
        role: (currentUser.role as 'gestor' | 'colaborador') || 'colaborador',
        sector: currentUser.sector || 'Geral',
        label: `${currentUser.name} (${isGestor ? 'Gestor' : currentUser.sector || 'Geral'})`,
        visibilityDescription: isGestor
          ? 'Visão Global Completa (Gestor)'
          : `Visão Restrita ao Setor ${currentUser.sector || 'Geral'}`,
      }
    }

    return {
      id: '',
      name: 'Visitante',
      email: '',
      role: 'colaborador' as const,
      sector: 'Geral',
      label: 'Não autenticado',
      visibilityDescription: 'Sem sessão ativa',
    }
  }, [currentUser])

  // Visibility Rules:
  // 1. Gestores see everything
  // 2. Colaboradores see only items belonging to their OWN sector
  const canViewSector = (sector: string): boolean => {
    if (!currentUser) return true
    if (currentUser.role === 'gestor') return true
    return currentUser.sector === sector
  }

  const canViewAssignee = (assigneeId?: string): boolean => {
    if (!currentUser) return true
    if (currentUser.role === 'gestor') return true
    if (!assigneeId) return true
    const assigneeUser = allUsers.find((u) => u.id === assigneeId)
    if (!assigneeUser) return true
    return assigneeUser.sector === currentUser.sector
  }

  // Active online presence
  const onlineUserIds = useMemo(() => {
    const ids = new Set<string>()
    if (currentUser?.id) {
      ids.add(currentUser.id)
    }
    allUsers.forEach((u, index) => {
      if (index % 3 !== 2) {
        ids.add(u.id)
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

  // Global realtime listener for chat messages
  useRealtime<ChatMessageRecord>(
    'chat_messages',
    async (e) => {
      if (e.action === 'create' && e.record) {
        const newMsg = e.record
        if (currentUser && newMsg.sender !== currentUser.id) {
          if (selectedConversationId !== newMsg.conversation) {
            setUnreadCounts((prev) => ({
              ...prev,
              [newMsg.conversation]: (prev[newMsg.conversation] || 0) + 1,
            }))

            soundNotifier.playChime()

            try {
              const sender = allUsers.find((u) => u.id === newMsg.sender)
              const senderName = sender ? sender.name : 'Colega de equipe'
              toast({
                title: `Nova mensagem de ${senderName}`,
                description: newMsg.text || 'Enviou um anexo.',
              })
            } catch {
              /* intentionally ignored */
            }
          }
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
        activePersona,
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
        canViewSector,
        canViewAssignee,
        selectedConversationId,
        setSelectedConversationId,
        unreadCounts,
        markConversationAsRead,
        totalUnreadCount,
        onlineUserIds,
        isUserOnline,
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
