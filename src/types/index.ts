export type UserRole = 'gestor' | 'colaborador'
export type UserSector = 'Marketing' | 'TI' | 'Gestão'

export interface UserRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  email: string
  name: string
  avatar?: string
  role?: UserRole
  sector?: UserSector
  verified?: boolean
}

export type TaskStatus = 'A Fazer' | 'Em Andamento' | 'Concluído'

export interface TaskRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  title: string
  description?: string
  assignee?: string
  expand?: {
    assignee?: UserRecord
  }
  deadline?: string
  status: TaskStatus
  sector: string
  order?: number
}

export type AppointmentUrgency = 'Pouco Urgente' | 'Urgente' | 'Extremamente Urgente'

export interface AppointmentRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  title: string
  description?: string
  assignee?: string
  expand?: {
    assignee?: UserRecord
  }
  date: string
  time: string
  urgency: AppointmentUrgency
  sector: string
}

export interface DemoPersona {
  id: string
  name: string
  email: string
  role: UserRole
  sector: UserSector
  avatarSeed: string
  label: string
  visibilityDescription: string
}
