import React, { createContext, useContext, useState, useEffect } from 'react'
import pb from '@/lib/pocketbase/client'
import type { UserRecord, DemoPersona } from '@/types'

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
  isLoading: boolean
  switchPersona: (personaEmail: string) => Promise<void>
  refreshUsers: () => Promise<void>
  canViewSector: (sector: string) => boolean
  canViewAssignee: (assigneeId?: string) => boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activePersona, setActivePersona] = useState<DemoPersona>(DEMO_PERSONAS[0])
  const [currentUser, setCurrentUser] = useState<UserRecord | null>(null)
  const [allUsers, setAllUsers] = useState<UserRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)

  const fetchUsersAndSyncAuth = async (persona: DemoPersona) => {
    try {
      // Authenticate with PocketBase as this persona
      try {
        await pb.collection('users').authWithPassword(persona.email, 'Skip@Pass')
      } catch (authErr) {
        console.warn('Auth with password fallback:', authErr)
      }

      const usersList = await pb.collection('users').getFullList<UserRecord>({
        sort: 'name',
      })
      setAllUsers(usersList)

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
      console.error('Error fetching users:', err)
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
  // 1. Gestores see everything (all sectors and management space)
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

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        activePersona,
        allUsers,
        isLoading,
        switchPersona,
        refreshUsers,
        canViewSector,
        canViewAssignee,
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
