import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react'
import pb from '@/lib/pocketbase/client'
import type {
  UserRecord,
  DemoPersona,
  SectorRecord,
  ChatConversationRecord,
  ChatMessageRecord,
} from '@/types'
import { chatService, sectorService } from '@/services/dataService'
import { useRealtime } from '@/hooks/use-realtime'
import { soundNotifier } from '@/lib/soundNotifier'
import { useToast } from '@/hooks/use-toast'

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    id: 'persona-gestor',
    email: 'infolegis.coaching@gmail.com',
    name: 'Ricardo Gestor',
    role: 'gestor',
    sector: 'Gestão',
    avatarSeed: 'ricardo',
    label: 'Ricardo — Gestor Geral',
    visibilityDescription:
      'Visão global: Vê todos os setores (Fiscal, Contábil, RH, Mkt, TI) e painéis de indicadores',
  },
  {
    id: 'persona-fiscal-1',
    email: 'mariana.fiscal@example.com',
    name: 'Mariana Fiscal',
    role: 'colaborador',
    sector: 'Fiscal',
    avatarSeed: 'mariana',
    label: 'Mariana — Setor Fiscal',
    visibilityDescription:
      'Acessa rotinas e checklists do Setor Fiscal (marcação automática no perfil)',
  },
  {
    id: 'persona-fiscal-2',
    email: 'gabriel.fiscal@example.com',
    name: 'Gabriel Santos',
    role: 'colaborador',
    sector: 'Fiscal',
    avatarSeed: 'gabriel',
    label: 'Gabriel — Setor Fiscal',
    visibilityDescription:
      'Acessa rotinas e checklists do Setor Fiscal (marcação automática no perfil)',
  },
  {
    id: 'persona-contabil-1',
    email: 'fernando.contabil@example.com',
    name: 'Fernando Contábil',
    role: 'colaborador',
    sector: 'Contábil',
    avatarSeed: 'fernando',
    label: 'Fernando — Setor Contábil',
    visibilityDescription:
      'Acessa rotinas e checklists do Setor Contábil (marcação automática no perfil)',
  },
  {
    id: 'persona-contabil-2',
    email: 'juliana.contabil@example.com',
    name: 'Juliana Lima',
    role: 'colaborador',
    sector: 'Contábil',
    avatarSeed: 'juliana',
    label: 'Juliana — Setor Contábil',
    visibilityDescription:
      'Acessa rotinas e checklists do Setor Contábil (marcação automática no perfil)',
  },
  {
    id: 'persona-rh-1',
    email: 'patricia.rh@example.com',
    name: 'Patrícia RH',
    role: 'colaborador',
    sector: 'RH',
    avatarSeed: 'patricia',
    label: 'Patrícia — Setor RH',
    visibilityDescription:
      'Acessa rotinas e checklists do Setor RH (marcação automática no perfil)',
  },
  {
    id: 'persona-rh-2',
    email: 'lucas.rh@example.com',
    name: 'Lucas Mendes',
    role: 'colaborador',
    sector: 'RH',
    avatarSeed: 'lucas',
    label: 'Lucas — Setor RH',
    visibilityDescription:
      'Acessa rotinas e checklists do Setor RH (marcação automática no perfil)',
  },
  {
    id: 'persona-colab-a',
    email: 'ana.marketing@example.com',
    name: 'Ana Silva',
    role: 'colaborador',
    sector: 'Marketing',
    avatarSeed: 'ana',
    label: 'Ana Silva — Setor Marketing',
    visibilityDescription: 'Vê o próprio espaço + o do Colaborador Bruno (mesmo setor Marketing)',
  },
  {
    id: 'persona-colab-b',
    email: 'bruno.marketing@example.com',
    name: 'Bruno Costa',
    role: 'colaborador',
    sector: 'Marketing',
    avatarSeed: 'bruno',
    label: 'Bruno Costa — Setor Marketing',
    visibilityDescription: 'Vê o próprio espaço + o da Colaboradora Ana (mesmo setor Marketing)',
  },
  {
    id: 'persona-colab-c',
    email: 'carla.ti@example.com',
    name: 'Carla Souza',
    role: 'colaborador',
    sector: 'TI',
    avatarSeed: 'carla',
    label: 'Carla Souza — Setor TI',
    visibilityDescription: 'Vê o próprio espaço de TI',
  },
]

interface AuthContextType {
  currentUser: UserRecord | null
  activePersona: DemoPersona
  allUsers: UserRecord[]
  allSectors: SectorRecord[]
  isLoading: boolean
  switchPersona: (personaEmail: string) => Promise<void>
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
  const [activePersona, setActivePersona] = useState<DemoPersona>(DEMO_PERSONAS[0])
  const [currentUser, setCurrentUser] = useState<UserRecord | null>(null)
  const [allUsers, setAllUsers] = useState<UserRecord[]>([])
  const [allSectors, setAllSectors] = useState<SectorRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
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

  const fetchUsersAndSyncAuth = async (persona: DemoPersona) => {
    try {
      try {
        await pb.collection('users').authWithPassword(persona.email, 'Skip@Pass')
      } catch (authErr) {
        console.warn('Auth with password fallback:', authErr)
      }

      const [usersList, sectorsList] = await Promise.all([
        pb.collection('users').getFullList<UserRecord>({ sort: 'name' }),
        sectorService.getAll().catch(() => [] as SectorRecord[]),
      ])

      setAllUsers(usersList)
      setAllSectors(sectorsList)

      const matched = usersList.find((u) => u.email === persona.email)
      if (matched) {
        setCurrentUser(matched)
      } else {
        setCurrentUser({
          id: persona.id,
          collectionId: '_pb_users_auth_',
          collectionName: 'users',
          created: new Date().toISOString(),
          updated: new Date().toISOString(),
          email: persona.email,
          name: persona.name,
          role: persona.role,
          sector: persona.sector,
          verified: true,
        })
      }
    } catch (err) {
      console.error('Error fetching users/sectors:', err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchUsersAndSyncAuth(activePersona)
  }, [])

  const switchPersona = async (personaEmail: string) => {
    const target = DEMO_PERSONAS.find((p) => p.email === personaEmail) || DEMO_PERSONAS[0]
    setIsLoading(true)
    setActivePersona(target)
    setSelectedConversationId(null)
    setUnreadCounts({})
    await fetchUsersAndSyncAuth(target)
  }

  const refreshUsers = async () => {
    try {
      const usersList = await pb.collection('users').getFullList<UserRecord>({
        sort: 'name',
      })
      setAllUsers(usersList)
    } catch (err) {
      console.error('Error refreshing users:', err)
    }
  }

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

  // Simulated online presence: current active persona is always online + colleagues in company
  // We compute an active online set for realism
  const onlineUserIds = useMemo(() => {
    const ids = new Set<string>()
    if (currentUser?.id) {
      ids.add(currentUser.id)
    }
    // A subset of users are active/online based on deterministic pattern
    allUsers.forEach((u, index) => {
      if (index % 4 !== 3) {
        // ~75% online simulation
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
        // If message was sent by someone else
        if (currentUser && newMsg.sender !== currentUser.id) {
          // If user is not currently viewing this conversation
          if (selectedConversationId !== newMsg.conversation) {
            setUnreadCounts((prev) => ({
              ...prev,
              [newMsg.conversation]: (prev[newMsg.conversation] || 0) + 1,
            }))

            soundNotifier.playChime()

            // Fetch sender info for toast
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

  // Realtime listener for sectors collection to keep lists updated instantly across tabs
  useRealtime<SectorRecord>('sectors', () => {
    refreshSectors()
  })

  useRealtime<UserRecord>('users', () => {
    refreshUsers()
  })

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        activePersona,
        allUsers,
        allSectors,
        isLoading,
        switchPersona,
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
