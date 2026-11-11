export type UserRole = 'gestor' | 'colaborador'
export type UserSector = string

export interface SectorRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  name: string
  description?: string
  color?: string
}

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
  sector?: string
  setores?: string[]
  verified?: boolean
  last_seen?: string
}

export type TaskStatus = 'Disponível' | 'A Fazer' | 'Em Andamento' | 'Em Revisão' | 'Concluído'

export type TaskPriority = 'Urgente' | 'Alta' | 'Média' | 'Baixa'
export const TASK_PRIORITIES: TaskPriority[] = ['Urgente', 'Alta', 'Média', 'Baixa']

export interface TaskAttachmentRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  task: string
  file: string
  name?: string
  size?: number
  checklist_item_id?: string
  uploaded_by?: string
  expand?: {
    uploaded_by?: UserRecord
    task?: TaskRecord
  }
}

export interface TaskChecklistItem {
  id: string
  text: string
  completed: boolean
  completed_at?: string
  completed_by?: string
  completed_by_name?: string
  attachments?: string[]
}

export type TaskComplexityLevel = 'baixa' | 'media' | 'alta' | 'muito_alta'
export type TaskManagerReviewStatus = 'pendente' | 'mantido' | 'ajustado' | 'questionado'

export interface TaskDependencyHistoryEntry {
  action: string
  timestamp: string
  created_by_id?: string
  created_by_name?: string
  dependency_user_id?: string
  dependency_user_name?: string
  resolved_by_id?: string
  resolved_by_name?: string
  message?: string
  note?: string
  status: 'pendente' | 'resolvido'
}

export interface TaskCompletionHistoryEntry {
  action: string
  timestamp: string
  user_id?: string
  user_name?: string
  user_role?: string
  completion_description?: string
  complexity_score?: number
  complexity_level?: TaskComplexityLevel
  complexity_reason?: string
  is_suspicious?: boolean
  suspicion_flags?: string[]
  old_score?: number
  new_score?: number
  notes?: string
  question?: string
  question_target?: 'description' | 'postpone' | 'dependency' | 'score'
  postpone_reason?: string
  old_deadline?: string
  new_deadline?: string
  postpone_number?: number
}

// Histórico de transferências de tarefa entre colaboradores (rastreabilidade):
// grava QUEM transferiu, PARA QUEM e QUANDO — nunca duplica a tarefa.
export interface TaskTransferHistoryEntry {
  at: string
  from_user?: string
  from_name?: string
  to_user?: string
  to_name?: string
  transferred_by?: string
  transferred_by_name?: string
}

export interface TaskRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  title: string
  description?: string
  assignee?: string
  created_by?: string
  origin_task_id?: string
  origin_task?: string
  expand?: {
    assignee?: UserRecord
    completed_by?: UserRecord
    reviewed_by?: UserRecord
    dependency_user?: UserRecord
    postponed_by?: UserRecord
    created_by?: UserRecord
    origin_task?: TaskRecord
  }
  deadline?: string
  status: TaskStatus
  sector: string
  priority?: TaskPriority
  order?: number
  checklist?: TaskChecklistItem[]
  requested_action?: string
  attachments?: string[]

  // Campos do sistema de complexidade, conclusão e auditoria
  completion_description?: string
  completion_history?: TaskCompletionHistoryEntry[]
  completed_at?: string
  completed_by?: string
  complexity_level?: TaskComplexityLevel
  complexity_score?: number
  complexity_reason?: string
  is_suspicious?: boolean
  suspicion_flags?: string[]
  suspicion_reason?: string
  manager_review_status?: TaskManagerReviewStatus
  manager_question?: string
  manager_review_notes?: string
  reviewed_by?: string
  reviewed_at?: string

  // Novos campos: Adiamento e Dependência de terceiros
  is_postponed?: boolean
  postpone_count?: number
  postpone_reason?: string
  original_deadline?: string
  postponed_at?: string
  postponed_by?: string
  has_dependency?: boolean
  dependency_user?: string
  dependency_message?: string
  dependency_status?: 'pendente' | 'resolvido'
  dependency_history?: TaskDependencyHistoryEntry[]
  dependency_communicated_at?: string
  transfer_history?: TaskTransferHistoryEntry[]
}

export type AppointmentUrgency = 'Pouco Urgente' | 'Urgente' | 'Extremamente Urgente'

export type AppointmentItemType = 'compromisso' | 'lembrete'

export type AppointmentStatus = 'Pendente' | 'Finalizado' | 'Adiado'

export interface AppointmentRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  title: string
  description?: string
  assignee?: string
  item_type?: AppointmentItemType
  status?: AppointmentStatus
  created_by?: string
  expand?: {
    assignee?: UserRecord
    created_by?: UserRecord
  }
  date: string
  time: string
  urgency: AppointmentUrgency
  sector: string
}

export interface RoutineStep {
  id: string
  title: string
  completed?: boolean
}

export interface SectorRoutineRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  title: string
  description?: string
  sector: string
  order?: number
  is_active?: boolean
  steps?: (RoutineStep | string)[]
}

export type MonthlyChecklistStatus = 'Em andamento' | 'Concluído'

export interface MonthlyChecklistRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  sector: string
  year_month: string // e.g. "2025-03"
  status: MonthlyChecklistStatus
  completed_at?: string
  total_items?: number
  completed_items?: number
}

export interface ChecklistItemRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  checklist: string
  routine?: string
  title: string
  description?: string
  sector: string
  year_month: string
  completed: boolean
  completed_by?: string
  completed_at?: string
  order?: number
  steps?: (RoutineStep | string)[]
  attachments?: string[]
  expand?: {
    completed_by?: UserRecord
    checklist?: MonthlyChecklistRecord
    routine?: SectorRoutineRecord
  }
}

export interface CollaboratorStats {
  user: UserRecord
  completedCount: number
  pendingCount: number
  totalSectorItems: number
  completionRate: number
}

export type ChatConversationType = 'direct' | 'channel'

export interface ChatConversationRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  type: ChatConversationType
  title?: string
  description?: string
  sector?: string
  participants?: string[]
  last_message_text?: string
  last_message_time?: string
  last_message_sender?: string
  expand?: {
    participants?: UserRecord[]
    last_message_sender?: UserRecord
  }
}

export interface ChatMessageRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  conversation: string
  sender: string
  text?: string
  attachments?: string[]
  is_edited?: boolean
  edited_at?: string
  reply_to?: string
  expand?: {
    sender?: UserRecord
    conversation?: ChatConversationRecord
    reply_to?: ChatMessageRecord
  }
}

export type LeadStage =
  | 'Novo Lead'
  | 'Contato Feito'
  | 'Proposta'
  | 'Negociação'
  | 'Fechado/Ganho'
  | 'Fechado/Perdido'

export type LeadChannel =
  | 'WhatsApp'
  | 'Instagram'
  | 'Telefone'
  | 'Presencial'
  | 'Indicação'
  | 'Site / Outro'

export type LeadStatus =
  | 'Novo'
  | 'Em Atendimento'
  | 'Qualificado'
  | 'Convertido em Venda'
  | 'Perdido'
  | 'Inativo'

export type DealStage =
  | 'Prospecção'
  | 'Qualificação'
  | 'Apresentação'
  | 'Proposta'
  | 'Negociação'
  | 'Ganha'
  | 'Perdida'

export type ClientStatus = 'ativo' | 'onboarding' | 'prospect' | 'inativo'

export interface ClientRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  name: string
  contact_name?: string
  phone?: string
  email?: string
  document?: string
  sector?: string
  status?: ClientStatus
  monthly_value?: number
  notes?: string
  origin_lead?: string
  origin_deal?: string
  created_by?: string
  expand?: {
    origin_lead?: LeadRecord
    origin_deal?: ComercialDealRecord
    created_by?: UserRecord
  }
}

export interface ComercialDealRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  title: string
  customer_name: string
  customer_contact?: string
  lead?: string
  client?: string
  stage: DealStage
  value?: number
  channel?: LeadChannel
  sector?: string
  expected_close_date?: string
  assignee?: string
  notes?: string
  expand?: {
    lead?: LeadRecord
    client?: ClientRecord
    assignee?: UserRecord
  }
}

export interface ChatNotificationItem {
  id: string
  // Identificação do tipo de origem
  sourceType: 'internal' | 'whatsapp'
  // Campos comuns
  title: string
  senderName: string
  messageText: string
  timestamp: string
  avatarUrl?: string | null
  // Para Chat Interno
  conversationId?: string
  conversationType?: 'direct' | 'channel'
  conversationTitle?: string
  senderId?: string
  sender?: Partial<UserRecord> | null
  // Para WhatsApp Comercial
  whatsappNumberId?: string
  sector?: string
  sectorDisplayName?: string
  contactNumber?: string
  contactName?: string
}

export type PendingTaskStatus = 'em_analise' | 'aprovada' | 'reprovada'

export interface PendingTaskRecord {
  id: string
  collectionId: string
  collectionName: string
  title: string
  description?: string
  assignee?: string
  deadline?: string
  status: PendingTaskStatus
  target_status?: TaskStatus
  sector?: string
  priority?: TaskPriority
  order?: number
  checklist?: TaskChecklistItem[]
  origin_task_id?: string
  created_by?: string
  creator_name?: string
  similar_tasks?: Array<{
    id: string
    title: string
    sector?: string
    status?: string
    score?: number
    commonWords?: number
  }>
  similarity_reason?: string
  reviewed_by?: string
  reviewer_name?: string
  review_note?: string
  reviewed_at?: string
  approved_task_id?: string
  attachments?: string[]
  created: string
  updated: string
  expand?: {
    assignee?: UserRecord
    created_by?: UserRecord
    reviewed_by?: UserRecord
  }
}

export interface TaskRadarAlertItem {
  id: string
  collectionId: string
  collectionName: string
  new_task?: string
  new_task_id?: string
  pending_task?: string
  action_type?:
    | 'pending_created'
    | 'approved'
    | 'rejected'
    | 'duplicate_detected'
    | 'review_requested'
    | 'task_suspicious'
    | 'task_questioned'
    | 'task_audited'
    | 'task_postponed'
    | 'task_dependency_alert'
    | 'task_dependency_resolved'
  new_task_title: string
  new_task_sector?: string
  created_by?: string
  creator_name?: string
  target_users?: string[]
  similar_tasks?: Array<{
    id: string
    title: string
    sector?: string
    status?: string
    score?: number
    commonWords?: number
  }>
  message: string
  created: string
  updated: string
}

export interface LeadRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  name: string
  company?: string
  contact?: string
  stage: LeadStage
  channel?: LeadChannel
  status?: LeadStatus
  value?: number
  deadline?: string
  assignee?: string
  sector?: string
  notes?: string
  last_interaction_at?: string
  last_interaction_channel?: string
  last_interaction_text?: string
  interaction_count?: number
  instagram_username?: string
  phone_number?: string
  expand?: {
    assignee?: UserRecord
  }
}

export type InstagramChannelStatus = 'aguardando_credenciais' | 'conectado' | 'inativo'

export interface InstagramChannelRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  username: string
  display_name: string
  instagram_account_id?: string
  access_token?: string
  webhook_verify_token?: string
  api_server_url?: string
  instance_name?: string
  api_key?: string
  status: InstagramChannelStatus
  sector?: string
  notes?: string
}

export type MessageMediaType = 'audio' | 'document' | 'image' | 'video' | 'other'

export interface InstagramMessageRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  instagram_channel?: string
  direction: 'inbound' | 'outbound'
  sender_id: string
  sender_username?: string
  sender_name?: string
  text: string
  operator_user?: string
  operator_name?: string
  mid?: string
  delivery_status?: WhatsAppDeliveryStatus
  sector?: string
  error_message?: string
  media_file?: string
  media_type?: MessageMediaType
  media_filename?: string
  media_mime?: string
  media_size?: number
  media_url?: string
  expand?: {
    operator_user?: UserRecord
    instagram_channel?: InstagramChannelRecord
  }
}

export type WhatsAppNumberStatus = 'aguardando_credenciais' | 'conectado' | 'inativo'

export interface WhatsAppNumberRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  sector: string
  display_name: string
  phone_number?: string
  phone_number_id?: string
  access_token?: string
  waba_id?: string
  webhook_verify_token?: string
  status: WhatsAppNumberStatus
  notes?: string
  evolution_instance_name?: string
  evolution_server_url?: string
  evolution_api_key?: string
  ai_auto_reply?: boolean
  evolution_status?: string
  evolution_number?: string
  evolution_webhook_status?: 'configurado' | 'falha' | 'pendente' | string
  evolution_webhook_url?: string
  evolution_webhook_error?: string
}

export interface WhatsAppWebhookInfo {
  status: 'configurado' | 'falha' | 'pendente' | string
  url: string
  error?: string
}

export interface WhatsAppAssignmentRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  whatsapp_number: string
  user: string
  operator_name: string
  sector: string
  is_active: boolean
  started_at?: string
  ended_at?: string
  assigned_by?: string
  notes?: string
  expand?: {
    user?: UserRecord
    assigned_by?: UserRecord
    whatsapp_number?: WhatsAppNumberRecord
  }
}

export type WhatsAppMessageDirection = 'inbound' | 'outbound' | 'out' | 'in'
export type WhatsAppDeliveryStatus = 'sent' | 'delivered' | 'read' | 'failed' | 'received'

export interface WhatsAppMessageRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  whatsapp_number: string
  sector: string
  direction: WhatsAppMessageDirection
  origin?: 'inflow' | 'celular' | 'histórico' | string
  contact_number: string
  contact_name?: string
  text: string
  operator_user?: string
  operator_name?: string
  wam_id?: string
  delivery_status?: WhatsAppDeliveryStatus
  error_message?: string
  is_ai_response?: boolean
  interest_detected?: boolean
  needs_human_takeover?: boolean
  media_file?: string
  media_type?: MessageMediaType
  media_filename?: string
  media_mime?: string
  media_size?: number
  media_url?: string
  vcard_name?: string
  vcard_phone?: string
  vcard_raw?: string
  quoted_message_id?: string
  quoted_text?: string
  quoted_sender_name?: string
  expand?: {
    operator_user?: UserRecord
    whatsapp_number?: WhatsAppNumberRecord
  }
}

export type InfolegisKnowledgeCategory =
  | 'sobre_empresa'
  | 'servicos'
  | 'cursos'
  | 'contato_endereco'
  | 'script_vendas'
  | 'faq_geral'
  | 'politicas'

export type KnowledgeAgentScope = 'iris' | 'secretaria' | 'ambas'

export interface InfolegisKnowledgeRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  category: InfolegisKnowledgeCategory
  title: string
  content: string
  notes?: string
  order?: number
  is_active?: boolean
  agent?: KnowledgeAgentScope
}

export type KnowledgeItemType = 'link' | 'documento'

export type KnowledgeIndexedStatus = 'pendente' | 'indexado' | 'falha'

export interface KnowledgeBaseRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  title: string
  type: KnowledgeItemType
  url?: string
  file?: string
  description?: string
  sector?: string
  checklist_routine?: string
  is_active?: boolean
  indexed_content?: string
  indexed_at?: string
  indexed_status?: KnowledgeIndexedStatus
  indexed_error?: string
  expand?: {
    checklist_routine?: SectorRoutineRecord
  }
}

export interface WhatsAppNotificationItem {
  id: string
  messageId: string
  whatsappNumberId: string
  sector: string
  contactNumber: string
  contactName?: string
  text: string
  timestamp: string
}

export type SdrProspectionStatus =
  | 'a prospectar'
  | 'em contato'
  | 'agendado'
  | 'convertido'
  | 'descartado'

export interface SdrProspectionRecord {
  id: string
  collectionId: string
  collectionName: string
  created: string
  updated: string
  name: string
  contact?: string
  origin?: string
  status: SdrProspectionStatus
  date?: string
  assignee?: string
  created_by?: string
  sector?: string
  notes?: string
  expand?: {
    assignee?: UserRecord
    created_by?: UserRecord
  }
}

// ===== LMS (trilha de aprendizagem gamificada) =====
export interface LmsTrack {
  id: string
  title: string
  description?: string
  emoji?: string
  color?: string
  status: string
  created?: string
  lessons?: LmsLesson[]
}

export interface LmsLesson {
  id: string
  track: string
  title: string
  description?: string
  video_id?: string
  video_url?: string
  material?: string
  order: number
  points: number
  status: string
}

export interface LmsQuizQuestion {
  index: number
  question: string
  options: string[]
}

export interface LmsProgress {
  id: string
  user: string
  lesson: string
  track: string
  status: 'iniciada' | 'concluida' | 'reprovada'
  quiz_score?: number
  quiz_total?: number
  attempts?: number
  points_earned?: number
  updated?: string
}

export interface LmsRankingRow {
  user_id: string
  name: string
  role: string
  points: number
  lessons: number
}
