import pb from '@/lib/pocketbase/client'
import type {
  TaskRecord,
  PendingTaskRecord,
  TaskAttachmentRecord,
  AppointmentRecord,
  UserRecord,
  SectorRecord,
  SectorRoutineRecord,
  MonthlyChecklistRecord,
  ChecklistItemRecord,
  ChatConversationRecord,
  ChatMessageRecord,
  LeadRecord,
  ComercialDealRecord,
  ClientRecord,
  WhatsAppNumberRecord,
  WhatsAppAssignmentRecord,
  WhatsAppMessageRecord,
  SdrProspectionRecord,
} from '@/types'

export interface OperatorAccessRecoveryResult {
  success: boolean
  user_id: string
  email: string
  name: string
  email_sent: boolean
  activation_url: string
  activation_token: string
}

export const taskService = {
  async getAll(): Promise<TaskRecord[]> {
    const records = await pb.collection('tasks').getFullList<TaskRecord>({
      sort: 'order,-created',
      expand: 'assignee',
    })
    return records
  },

  async getById(id: string): Promise<TaskRecord> {
    return await pb.collection('tasks').getOne<TaskRecord>(id, {
      expand: 'assignee',
    })
  },

  async create(data: Partial<TaskRecord>): Promise<TaskRecord> {
    return await pb.collection('tasks').create<TaskRecord>(data, {
      expand: 'assignee',
    })
  },

  // Criar tarefa com checagem prévia pelo radar de similaridade
  async saveWithRadar(data: Partial<TaskRecord> & { forceRelease?: boolean }): Promise<{
    success: boolean
    heldForReview: boolean
    pendingTaskId?: string
    message?: string
    similarTasks?: Array<{
      id: string
      title: string
      sector?: string
      status?: string
      score?: number
      commonWords?: number
    }>
    task?: {
      id: string
      title: string
      status: string
      sector: string
      assignee?: string
    }
  }> {
    return await pb.send('/backend/v1/tasks/save-with-radar', {
      method: 'POST',
      body: data,
    })
  },

  async update(id: string, data: Partial<TaskRecord>): Promise<TaskRecord> {
    return await pb.collection('tasks').update<TaskRecord>(id, data, {
      expand: 'assignee',
    })
  },

  async delete(id: string): Promise<boolean> {
    return await pb.collection('tasks').delete(id)
  },

  // Obter anexos da tarefa (tanto da descrição quanto de itens do checklist)
  async getAttachments(taskId: string): Promise<TaskAttachmentRecord[]> {
    return await pb.collection('task_attachments').getFullList<TaskAttachmentRecord>({
      filter: `task = "${taskId}"`,
      sort: 'created',
      expand: 'uploaded_by',
    })
  },

  // Fazer upload de anexo para a tarefa (seja na descrição principal ou em item do checklist)
  async uploadAttachment(params: {
    taskId: string
    file: File
    checklistItemId?: string
    uploadedBy?: string
  }): Promise<TaskAttachmentRecord> {
    const formData = new FormData()
    formData.append('task', params.taskId)
    formData.append('file', params.file)
    formData.append('name', params.file.name)
    formData.append('size', String(params.file.size))
    if (params.checklistItemId) {
      formData.append('checklist_item_id', params.checklistItemId)
    }
    if (params.uploadedBy) {
      formData.append('uploaded_by', params.uploadedBy)
    }

    return await pb.collection('task_attachments').create<TaskAttachmentRecord>(formData, {
      expand: 'uploaded_by',
    })
  },

  // Fazer upload de múltiplos arquivos para uma tarefa/item
  async uploadAttachments(params: {
    taskId: string
    files: File[]
    checklistItemId?: string
    uploadedBy?: string
  }): Promise<TaskAttachmentRecord[]> {
    const results: TaskAttachmentRecord[] = []
    for (const file of params.files) {
      const res = await this.uploadAttachment({
        taskId: params.taskId,
        file,
        checklistItemId: params.checklistItemId,
        uploadedBy: params.uploadedBy,
      })
      results.push(res)
    }
    return results
  },

  // Remover um anexo específico da tarefa
  async deleteAttachment(attachmentId: string): Promise<boolean> {
    return await pb.collection('task_attachments').delete(attachmentId)
  },

  // Obter URL para baixar/abrir anexo de tarefa
  getAttachmentUrl(record: TaskAttachmentRecord): string {
    return pb.files.getURL(record, record.file)
  },

  // Colaborador assume tarefa disponível
  async claimTask(taskId: string, userId: string, userSector?: string): Promise<TaskRecord> {
    const sanitizedUserId = (userId || pb.authStore.model?.id || '').trim()
    const sanitizedTaskId = (taskId || '').trim()

    if (!sanitizedTaskId) {
      throw new Error('ID da tarefa inválido.')
    }
    if (!sanitizedUserId) {
      throw new Error('Colaborador não autenticado.')
    }

    try {
      // Prioriza endpoint backend dedicado que faz a verificação e atribuição com privilégios adequados
      const res = await pb.send<{ success: boolean; message?: string; task?: Partial<TaskRecord> }>(
        '/backend/v1/tasks/claim',
        {
          method: 'POST',
          body: {
            taskId: sanitizedTaskId,
            userSector: (userSector || '').trim(),
          },
        },
      )
      if (res?.success) {
        return await this.getById(sanitizedTaskId)
      }
    } catch (endpointErr: any) {
      console.warn(
        'Tentativa via endpoint /tasks/claim falhou, aplicando fallback direto com payload sanitizado:',
        endpointErr?.message || endpointErr,
      )
    }

    // Fallback: atualização direta via SDK PocketBase (coberta pela regra de update da collection com validação de status/assignee)
    const task = await this.getById(sanitizedTaskId)
    if (task.status !== 'Disponível' && task.assignee && task.assignee !== sanitizedUserId) {
      throw new Error('Esta tarefa já foi assumida por outro colaborador.')
    }

    return await this.update(sanitizedTaskId, {
      assignee: sanitizedUserId,
      status: 'A Fazer',
      sector: task.sector || (userSector || '').trim() || 'Geral',
    })
  },

  // Atualizar item do checklist de uma tarefa (marcar/desmarcar item pelo colaborador)
  async toggleTaskChecklistItem(
    taskId: string,
    itemId: string,
    completed: boolean,
    userId: string,
    userName: string,
  ): Promise<TaskRecord> {
    const task = await this.getById(taskId)
    const currentList = Array.isArray(task.checklist) ? [...task.checklist] : []
    const updatedList = currentList.map((item) => {
      if (item.id === itemId) {
        return {
          ...item,
          completed,
          completed_at: completed ? new Date().toISOString() : undefined,
          completed_by: completed ? userId : undefined,
          completed_by_name: completed ? userName : undefined,
        }
      }
      return item
    })

    return await this.update(taskId, {
      checklist: updatedList,
    })
  },

  // Adicionar item ao checklist da tarefa (somente gestor)
  async addTaskChecklistItem(taskId: string, itemText: string): Promise<TaskRecord> {
    const task = await this.getById(taskId)
    const currentList = Array.isArray(task.checklist) ? [...task.checklist] : []
    const newItem = {
      id: 'chk_' + Math.random().toString(36).substring(2, 9),
      text: itemText.trim(),
      completed: false,
    }
    return await this.update(taskId, {
      checklist: [...currentList, newItem],
    })
  },

  // Remover item do checklist da tarefa (somente gestor)
  async removeTaskChecklistItem(taskId: string, itemId: string): Promise<TaskRecord> {
    const task = await this.getById(taskId)
    const currentList = Array.isArray(task.checklist) ? [...task.checklist] : []
    const updatedList = currentList.filter((item) => item.id !== itemId)
    return await this.update(taskId, {
      checklist: updatedList,
    })
  },

  // Colaborador envia tarefa concluída para revisão do gestor
  async submitForReview(taskId: string): Promise<TaskRecord> {
    const updated = await this.update(taskId, {
      status: 'Em Revisão',
      requested_action: '',
    })

    // Garantia de disparo do alerta em tempo real aos gestores
    try {
      const currentUserId = pb.authStore.model?.id
      const currentUserName = pb.authStore.model?.name || 'Colaborador'

      // Buscar gestores para notificar (excluindo quem enviou se for o caso)
      const gestores = await pb.collection('users').getFullList({
        filter: 'role = "gestor"',
      })
      const targetUserIds = gestores.map((g) => g.id).filter((id) => id !== currentUserId)

      if (targetUserIds.length > 0) {
        // Verificar se já não foi criado pelo hook nos últimos segundos
        const recentAlerts = await pb.collection('task_radar_alerts').getList(1, 1, {
          filter: `new_task = "${taskId}" && action_type = "review_requested"`,
          sort: '-created',
        })

        if (recentAlerts.totalItems === 0) {
          await pb.collection('task_radar_alerts').create({
            new_task: taskId,
            new_task_title: updated.title,
            new_task_sector: updated.sector,
            created_by: currentUserId,
            creator_name: currentUserName,
            target_users: targetUserIds,
            message: `O colaborador ${currentUserName} concluiu os itens da tarefa "${updated.title}" e a enviou para sua revisão e aprovação.`,
            action_type: 'review_requested',
          })
        }
      }
    } catch (e) {
      console.warn('Alerta secundário de revisão:', e)
    }

    return updated
  },

  // Concluir tarefa com descrição obrigatória e avaliação por Agente de IA
  async completeWithComplexity(data: { taskId: string; completionDescription: string }): Promise<{
    success: boolean
    task: Partial<TaskRecord>
  }> {
    return await pb.send('/backend/v1/tasks/complete', {
      method: 'POST',
      body: data,
    })
  },

  // Gestor revisa e questiona ou ajusta a pontuação da tarefa (descrição, adiamento, dependência ou pontuação)
  async reviewTaskComplexity(data: {
    taskId: string
    action: 'maintain' | 'adjust' | 'question'
    questionTarget?: 'description' | 'postpone' | 'dependency' | 'score'
    newScore?: number
    notes?: string
    question?: string
  }): Promise<{
    success: boolean
    task: Partial<TaskRecord>
  }> {
    return await pb.send('/backend/v1/tasks/manager-review', {
      method: 'POST',
      body: data,
    })
  },

  // Adiar tarefa com justificativa obrigatória e novo prazo
  async postponeTask(data: { taskId: string; reason: string; newDeadline: string }): Promise<{
    success: boolean
    task: Partial<TaskRecord>
  }> {
    return await pb.send('/backend/v1/tasks/postpone', {
      method: 'POST',
      body: data,
    })
  },

  // Registrar ou resolver dependência de terceiros com alerta em tempo real
  async setTaskDependency(data: {
    taskId: string
    action: 'set' | 'resolve'
    dependencyUserId?: string
    message?: string
    note?: string
  }): Promise<{
    success: boolean
    task: Partial<TaskRecord>
  }> {
    return await pb.send('/backend/v1/tasks/dependency', {
      method: 'POST',
      body: data,
    })
  },

  // Gestor aprova e conclui definitivamente a tarefa (usando fluxo com descrição padrão ou mantendo)
  async approveAndComplete(taskId: string, description?: string): Promise<TaskRecord> {
    if (description && description.trim().length >= 20) {
      await this.completeWithComplexity({
        taskId,
        completionDescription: description.trim(),
      })
      return await this.getById(taskId)
    }
    return await this.update(taskId, {
      status: 'Concluído',
      requested_action: '',
    })
  },

  // Colaborador solicita devolução ou cancelamento ao gestor
  async requestAction(taskId: string, actionNote: string): Promise<TaskRecord> {
    return await this.update(taskId, {
      requested_action: actionNote,
    })
  },

  // Gestor devolve tarefa para disponível ou cancela / transfere
  async managerReassignOrRelease(
    taskId: string,
    action: 'release_to_available' | 'reassign',
    newAssigneeId?: string,
  ): Promise<TaskRecord> {
    if (action === 'release_to_available') {
      return await this.update(taskId, {
        assignee: null,
        status: 'Disponível',
        requested_action: '',
      })
    } else {
      return await this.update(taskId, {
        assignee: newAssigneeId,
        status: 'A Fazer',
        requested_action: '',
      })
    }
  },
}

export const appointmentService = {
  async getAll(): Promise<AppointmentRecord[]> {
    const records = await pb.collection('appointments').getFullList<AppointmentRecord>({
      sort: 'date,time',
      expand: 'assignee,created_by',
    })
    return records
  },

  async getById(id: string): Promise<AppointmentRecord> {
    return await pb.collection('appointments').getOne<AppointmentRecord>(id, {
      expand: 'assignee,created_by',
    })
  },

  async create(data: Partial<AppointmentRecord>): Promise<AppointmentRecord> {
    return await pb.collection('appointments').create<AppointmentRecord>(data, {
      expand: 'assignee,created_by',
    })
  },

  async update(id: string, data: Partial<AppointmentRecord>): Promise<AppointmentRecord> {
    return await pb.collection('appointments').update<AppointmentRecord>(id, data, {
      expand: 'assignee,created_by',
    })
  },

  async updateStatus(
    id: string,
    status: 'Pendente' | 'Finalizado' | 'Adiado',
  ): Promise<AppointmentRecord> {
    return await pb.collection('appointments').update<AppointmentRecord>(
      id,
      { status },
      {
        expand: 'assignee,created_by',
      },
    )
  },

  async delete(id: string): Promise<boolean> {
    return await pb.collection('appointments').delete(id)
  },
}

export const userService = {
  async getAll(): Promise<UserRecord[]> {
    return await pb.collection('users').getFullList<UserRecord>({
      sort: 'name',
    })
  },

  async getById(id: string): Promise<UserRecord> {
    return await pb.collection('users').getOne<UserRecord>(id)
  },

  async updateSector(userId: string, sector: string): Promise<UserRecord> {
    return await pb.collection('users').update<UserRecord>(userId, { sector })
  },

  async updateRole(userId: string, role: 'gestor' | 'colaborador'): Promise<UserRecord> {
    return await pb.collection('users').update<UserRecord>(userId, { role })
  },

  async updateUser(
    userId: string,
    data: Partial<Pick<UserRecord, 'name' | 'sector' | 'setores' | 'role' | 'avatar'>> | FormData,
  ): Promise<UserRecord> {
    return await pb.collection('users').update<UserRecord>(userId, data)
  },

  async uploadAvatar(userId: string, file: File): Promise<UserRecord> {
    const formData = new FormData()
    formData.append('avatar', file)
    return await pb.collection('users').update<UserRecord>(userId, formData)
  },

  async removeAvatar(userId: string): Promise<UserRecord> {
    return await pb.collection('users').update<UserRecord>(userId, {
      avatar: null,
    })
  },

  async delete(userId: string): Promise<boolean> {
    return await pb.collection('users').delete(userId)
  },

  async sendHeartbeat(): Promise<void> {
    try {
      await pb.send('/backend/v1/heartbeat', {
        method: 'POST',
      })
    } catch {
      // heartbeats can fail silently in case of network fluctuations
    }
  },

  // Check operator dependencies before deletion (assigned tasks, appointments, leads)
  async getOperatorStats(userId: string): Promise<{
    tasksCount: number
    appointmentsCount: number
    leadsCount: number
  }> {
    try {
      const [tasks, appointments, leads] = await Promise.all([
        pb.collection('tasks').getFullList({ filter: `assignee = "${userId}"` }),
        pb.collection('appointments').getFullList({ filter: `assignee = "${userId}"` }),
        pb.collection('leads').getFullList({ filter: `assignee = "${userId}"` }),
      ])

      return {
        tasksCount: tasks.length,
        appointmentsCount: appointments.length,
        leadsCount: leads.length,
      }
    } catch (err) {
      console.error('Error fetching operator stats:', err)
      return {
        tasksCount: 0,
        appointmentsCount: 0,
        leadsCount: 0,
      }
    }
  },

  async inviteOperator(data: {
    name: string
    email: string
    role: 'gestor' | 'colaborador'
    sector: string
    setores?: string[]
  }): Promise<{
    success: boolean
    user_id: string
    email: string
    email_sent: boolean
    activation_url: string
    activation_token: string
  }> {
    return await pb.send('/backend/v1/invite-operator', {
      method: 'POST',
      body: data,
    })
  },

  async validateInviteToken(token: string): Promise<{
    valid: boolean
    name?: string
    email?: string
    sector?: string
    role?: string
    error?: string
  }> {
    return await pb.send(`/backend/v1/validate-invite-token?token=${encodeURIComponent(token)}`, {
      method: 'GET',
    })
  },

  async activateOperator(data: { token: string; password: string }): Promise<{
    success: boolean
    message: string
    email: string
  }> {
    return await pb.send('/backend/v1/activate-operator', {
      method: 'POST',
      body: data,
    })
  },

  // Resgate de acesso: reenvia o link de ativação para um operador que JÁ EXISTE
  // no banco e ainda NÃO está verificado (atualiza o registro, não duplica).
  async resendActivation(email: string): Promise<OperatorAccessRecoveryResult> {
    return await pb.send('/backend/v1/resend-operator-invite', {
      method: 'POST',
      body: { email },
    })
  },

  // Resgate de acesso: operador JÁ VERIFICADO com senha perdida — invalida a senha
  // antiga e gera novo link de ativação para definir nova senha (fluxo /ativar).
  async resetOperatorAccess(email: string): Promise<OperatorAccessRecoveryResult> {
    return await pb.send('/backend/v1/reset-operator-access', {
      method: 'POST',
      body: { email },
    })
  },

  async checkSystemSetupStatus(): Promise<{
    has_users: boolean
    total_users: number
  }> {
    return await pb.send('/backend/v1/system-setup-status', {
      method: 'GET',
    })
  },

  async setupInitialAdmin(data: { name: string; email: string; password: string }): Promise<{
    success: boolean
    message: string
    email: string
  }> {
    return await pb.send('/backend/v1/setup-initial-admin', {
      method: 'POST',
      body: data,
    })
  },
}

export const sectorService = {
  async getAll(): Promise<SectorRecord[]> {
    return await pb.collection('sectors').getFullList<SectorRecord>({
      sort: 'name',
    })
  },

  async getById(id: string): Promise<SectorRecord> {
    return await pb.collection('sectors').getOne<SectorRecord>(id)
  },

  async getByName(name: string): Promise<SectorRecord | null> {
    try {
      const records = await pb.collection('sectors').getFullList<SectorRecord>({
        filter: `name = "${name}"`,
        limit: 1,
      })
      return records[0] || null
    } catch {
      return null
    }
  },

  async create(data: {
    name: string
    description?: string
    color?: string
  }): Promise<SectorRecord> {
    return await pb.collection('sectors').create<SectorRecord>(data)
  },

  async update(id: string, data: Partial<SectorRecord>): Promise<SectorRecord> {
    return await pb.collection('sectors').update<SectorRecord>(id, data)
  },

  async delete(id: string): Promise<boolean> {
    return await pb.collection('sectors').delete(id)
  },

  // Check dependencies before deletion (users, tasks, appointments, routines, checklists, channels)
  async getSectorStats(sectorName: string): Promise<{
    usersCount: number
    tasksCount: number
    appointmentsCount: number
    routinesCount: number
    checklistsCount: number
    channelsCount: number
  }> {
    try {
      const [users, tasks, appointments, routines, checklists, channels] = await Promise.all([
        pb.collection('users').getFullList({ filter: `sector = "${sectorName}"` }),
        pb.collection('tasks').getFullList({ filter: `sector = "${sectorName}"` }),
        pb.collection('appointments').getFullList({ filter: `sector = "${sectorName}"` }),
        pb.collection('sector_routines').getFullList({ filter: `sector = "${sectorName}"` }),
        pb.collection('monthly_checklists').getFullList({ filter: `sector = "${sectorName}"` }),
        pb.collection('chat_conversations').getFullList({ filter: `sector = "${sectorName}"` }),
      ])

      return {
        usersCount: users.length,
        tasksCount: tasks.length,
        appointmentsCount: appointments.length,
        routinesCount: routines.length,
        checklistsCount: checklists.length,
        channelsCount: channels.length,
      }
    } catch (err) {
      console.error('Error fetching sector stats:', err)
      return {
        usersCount: 0,
        tasksCount: 0,
        appointmentsCount: 0,
        routinesCount: 0,
        checklistsCount: 0,
        channelsCount: 0,
      }
    }
  },

  // Rename sector across related records (optional batch sync when name changes)
  async renameSectorEverywhere(oldName: string, newName: string): Promise<void> {
    if (oldName === newName) return

    // 1. Update users in old sector
    try {
      const users = await pb.collection('users').getFullList<UserRecord>({
        filter: `sector = "${oldName}"`,
      })
      for (const u of users) {
        await pb.collection('users').update(u.id, { sector: newName })
      }
    } catch (err) {
      console.warn('Error syncing users on sector rename:', err)
    }

    // 2. Update tasks
    try {
      const tasks = await pb.collection('tasks').getFullList<TaskRecord>({
        filter: `sector = "${oldName}"`,
      })
      for (const t of tasks) {
        await pb.collection('tasks').update(t.id, { sector: newName })
      }
    } catch (err) {
      console.warn('Error syncing tasks on sector rename:', err)
    }

    // 3. Update appointments
    try {
      const appts = await pb.collection('appointments').getFullList<AppointmentRecord>({
        filter: `sector = "${oldName}"`,
      })
      for (const a of appts) {
        await pb.collection('appointments').update(a.id, { sector: newName })
      }
    } catch (err) {
      console.warn('Error syncing appointments on sector rename:', err)
    }

    // 4. Update routines
    try {
      const routines = await pb.collection('sector_routines').getFullList<SectorRoutineRecord>({
        filter: `sector = "${oldName}"`,
      })
      for (const r of routines) {
        await pb.collection('sector_routines').update(r.id, { sector: newName })
      }
    } catch (err) {
      console.warn('Error syncing routines on sector rename:', err)
    }

    // 5. Update checklists and items
    try {
      const chks = await pb.collection('monthly_checklists').getFullList<MonthlyChecklistRecord>({
        filter: `sector = "${oldName}"`,
      })
      for (const c of chks) {
        await pb.collection('monthly_checklists').update(c.id, { sector: newName })
      }
      const chkItems = await pb.collection('checklist_items').getFullList<ChecklistItemRecord>({
        filter: `sector = "${oldName}"`,
      })
      for (const ci of chkItems) {
        await pb.collection('checklist_items').update(ci.id, { sector: newName })
      }
    } catch (err) {
      console.warn('Error syncing checklists on sector rename:', err)
    }

    // 6. Update channels
    try {
      const channels = await pb
        .collection('chat_conversations')
        .getFullList<ChatConversationRecord>({
          filter: `sector = "${oldName}"`,
        })
      for (const ch of channels) {
        await pb.collection('chat_conversations').update(ch.id, { sector: newName })
      }
    } catch (err) {
      console.warn('Error syncing channels on sector rename:', err)
    }
  },
}

export const routineService = {
  async getBySector(sector: string): Promise<SectorRoutineRecord[]> {
    return await pb.collection('sector_routines').getFullList<SectorRoutineRecord>({
      filter: `sector = "${sector}"`,
      sort: 'order,created',
    })
  },

  async getAll(): Promise<SectorRoutineRecord[]> {
    return await pb.collection('sector_routines').getFullList<SectorRoutineRecord>({
      sort: 'sector,order,created',
    })
  },

  async create(data: Partial<SectorRoutineRecord>): Promise<SectorRoutineRecord> {
    return await pb.collection('sector_routines').create<SectorRoutineRecord>(data)
  },

  async update(id: string, data: Partial<SectorRoutineRecord>): Promise<SectorRoutineRecord> {
    return await pb.collection('sector_routines').update<SectorRoutineRecord>(id, data)
  },

  async delete(id: string): Promise<boolean> {
    return await pb.collection('sector_routines').delete(id)
  },
}

export const checklistService = {
  // Get all monthly checklists (for manager overview or sector view)
  async getAll(): Promise<MonthlyChecklistRecord[]> {
    return await pb.collection('monthly_checklists').getFullList<MonthlyChecklistRecord>({
      sort: '-year_month,sector',
    })
  },

  async getBySectorAndMonth(
    sector: string,
    yearMonth: string,
  ): Promise<MonthlyChecklistRecord | null> {
    try {
      const records = await pb
        .collection('monthly_checklists')
        .getFullList<MonthlyChecklistRecord>({
          filter: `sector = "${sector}" && year_month = "${yearMonth}"`,
          limit: 1,
        })
      return records[0] || null
    } catch {
      return null
    }
  },

  // Ensure checklist for sector and month exists. If not, auto-generate from active routines.
  async getOrCreateChecklist(
    sector: string,
    yearMonth: string,
  ): Promise<{ checklist: MonthlyChecklistRecord; items: ChecklistItemRecord[] }> {
    let checklist = await this.getBySectorAndMonth(sector, yearMonth)

    if (!checklist) {
      // Fetch routines template for this sector
      const routines = await routineService.getBySector(sector)
      const activeRoutines = routines.filter((r) => r.is_active !== false)

      // Create checklist header
      checklist = await pb.collection('monthly_checklists').create<MonthlyChecklistRecord>({
        sector,
        year_month: yearMonth,
        status: 'Em andamento',
        total_items: activeRoutines.length,
        completed_items: 0,
      })

      // Create items for each routine
      for (let i = 0; i < activeRoutines.length; i++) {
        const r = activeRoutines[i]
        await pb.collection('checklist_items').create<ChecklistItemRecord>({
          checklist: checklist.id,
          routine: r.id,
          title: r.title,
          description: r.description || '',
          sector,
          year_month: yearMonth,
          completed: false,
          order: r.order || i + 1,
          steps: r.steps || [],
        })
      }
    }

    // Fetch items with expanded completed_by
    const items = await this.getItems(checklist.id)
    return { checklist, items }
  },

  async getItems(checklistId: string): Promise<ChecklistItemRecord[]> {
    return await pb.collection('checklist_items').getFullList<ChecklistItemRecord>({
      filter: `checklist = "${checklistId}"`,
      sort: 'order,created',
      expand: 'completed_by,routine',
    })
  },

  async getItemsBySectorAndMonth(
    sector: string,
    yearMonth: string,
  ): Promise<ChecklistItemRecord[]> {
    return await pb.collection('checklist_items').getFullList<ChecklistItemRecord>({
      filter: `sector = "${sector}" && year_month = "${yearMonth}"`,
      sort: 'order,created',
      expand: 'completed_by,routine,checklist',
    })
  },

  async getAllItemsByMonth(yearMonth: string): Promise<ChecklistItemRecord[]> {
    return await pb.collection('checklist_items').getFullList<ChecklistItemRecord>({
      filter: `year_month = "${yearMonth}"`,
      sort: 'sector,order,created',
      expand: 'completed_by,routine,checklist',
    })
  },

  // Toggle item completion: records current logged user and current date/time automatically
  async toggleItemCompletion(
    itemId: string,
    completed: boolean,
    completedByUserId?: string,
  ): Promise<ChecklistItemRecord> {
    const updateData: Partial<ChecklistItemRecord> = {
      completed,
      completed_by: completed ? completedByUserId : undefined,
      completed_at: completed
        ? new Date().toISOString().replace('T', ' ').substring(0, 19) + 'Z'
        : undefined,
    }

    const updatedItem = await pb
      .collection('checklist_items')
      .update<ChecklistItemRecord>(itemId, updateData, {
        expand: 'completed_by,routine',
      })

    // Update parent monthly checklist completed_items count & status
    if (updatedItem.checklist) {
      try {
        const allItems = await pb.collection('checklist_items').getFullList<ChecklistItemRecord>({
          filter: `checklist = "${updatedItem.checklist}"`,
        })
        const total = allItems.length
        const completedCount = allItems.filter((it) => it.completed).length
        const isAllDone = total > 0 && completedCount === total

        await pb.collection('monthly_checklists').update(updatedItem.checklist, {
          total_items: total,
          completed_items: completedCount,
          status: isAllDone ? 'Concluído' : 'Em andamento',
          completed_at: isAllDone
            ? new Date().toISOString().replace('T', ' ').substring(0, 19) + 'Z'
            : undefined,
        })
      } catch (err) {
        console.error('Error updating checklist aggregate stats:', err)
      }
    }

    return updatedItem
  },

  async createCustomItem(data: Partial<ChecklistItemRecord>): Promise<ChecklistItemRecord> {
    const created = await pb.collection('checklist_items').create<ChecklistItemRecord>(data, {
      expand: 'completed_by,routine',
    })

    // Recalculate parent checklist total count
    if (data.checklist) {
      try {
        const allItems = await pb.collection('checklist_items').getFullList<ChecklistItemRecord>({
          filter: `checklist = "${data.checklist}"`,
        })
        const total = allItems.length
        const completedCount = allItems.filter((it) => it.completed).length
        await pb.collection('monthly_checklists').update(data.checklist, {
          total_items: total,
          completed_items: completedCount,
          status: total > 0 && completedCount === total ? 'Concluído' : 'Em andamento',
        })
      } catch (err) {
        console.error('Error updating checklist stats after adding custom item:', err)
      }
    }

    return created
  },

  async deleteItem(itemId: string, checklistId: string): Promise<boolean> {
    const deleted = await pb.collection('checklist_items').delete(itemId)
    if (checklistId) {
      try {
        const allItems = await pb.collection('checklist_items').getFullList<ChecklistItemRecord>({
          filter: `checklist = "${checklistId}"`,
        })
        const total = allItems.length
        const completedCount = allItems.filter((it) => it.completed).length
        await pb.collection('monthly_checklists').update(checklistId, {
          total_items: total,
          completed_items: completedCount,
          status: total > 0 && completedCount === total ? 'Concluído' : 'Em andamento',
        })
      } catch (err) {
        console.error('Error updating checklist stats after deleting item:', err)
      }
    }
    return deleted
  },

  // Repetir itens do mês anterior para o mês alvo
  // Cria o checklist se não existir, copia todos os itens do mês anterior marcados como PENDENTES
  async repeatItemsFromPreviousMonth(params: {
    sector: string
    sourceYearMonth: string
    targetYearMonth: string
    overwriteExisting?: boolean
  }): Promise<{
    checklist: MonthlyChecklistRecord
    copiedCount: number
    items: ChecklistItemRecord[]
  }> {
    const { sector, sourceYearMonth, targetYearMonth } = params

    // 1. Obter itens do mês anterior
    const sourceItems = await this.getItemsBySectorAndMonth(sector, sourceYearMonth)
    if (sourceItems.length === 0) {
      throw new Error(
        `O mês anterior (${sourceYearMonth}) não possui itens cadastrados no setor ${sector}.`,
      )
    }

    // 2. Garantir ou criar cabeçalho do checklist do mês de destino
    let targetChecklist = await this.getBySectorAndMonth(sector, targetYearMonth)
    if (!targetChecklist) {
      targetChecklist = await pb.collection('monthly_checklists').create<MonthlyChecklistRecord>({
        sector,
        year_month: targetYearMonth,
        status: 'Em andamento',
        total_items: 0,
        completed_items: 0,
      })
    }

    // 3. Obter itens já existentes no mês alvo para evitar duplicação idêntica
    const existingTargetItems = await this.getItems(targetChecklist.id)
    const existingTitlesMap = new Set(
      existingTargetItems.map((it) => it.title.trim().toLowerCase()),
    )

    let createdCount = 0
    for (let i = 0; i < sourceItems.length; i++) {
      const src = sourceItems[i]
      const titleLower = (src.title || '').trim().toLowerCase()

      // Se já existir item com o mesmo título no mês alvo e não for overwrite, ignora
      if (existingTitlesMap.has(titleLower)) {
        continue
      }

      await pb.collection('checklist_items').create<ChecklistItemRecord>({
        checklist: targetChecklist.id,
        routine: src.routine || undefined,
        title: src.title,
        description: src.description || '',
        sector,
        year_month: targetYearMonth,
        completed: false, // Regra: nascerem como pendentes/não concluídos
        completed_by: undefined,
        completed_at: undefined,
        order: src.order || i + 1,
        steps: Array.isArray(src.steps)
          ? src.steps.map((s, sIdx) =>
              typeof s === 'object' && s
                ? { ...s, completed: false }
                : { id: `step_${sIdx + 1}`, title: String(s), completed: false },
            )
          : [],
      })
      createdCount++
    }

    // 4. Recalcular contagem total do checklist de destino
    const updatedItems = await this.getItems(targetChecklist.id)
    const total = updatedItems.length
    const completedCount = updatedItems.filter((it) => it.completed).length

    const updatedChecklist = await pb
      .collection('monthly_checklists')
      .update<MonthlyChecklistRecord>(targetChecklist.id, {
        total_items: total,
        completed_items: completedCount,
        status: total > 0 && completedCount === total ? 'Concluído' : 'Em andamento',
      })

    return {
      checklist: updatedChecklist,
      copiedCount: createdCount,
      items: updatedItems,
    }
  },
}

export const chatService = {
  // Get all conversations accessible to the current user (according to API rules and role)
  async getAllConversations(): Promise<ChatConversationRecord[]> {
    return await pb.collection('chat_conversations').getFullList<ChatConversationRecord>({
      sort: '-last_message_time,-updated',
      expand: 'participants,last_message_sender',
    })
  },

  // Ensure standard sector channel and General channel exist
  async ensureSectorAndGeneralChannels(sectors: string[]): Promise<void> {
    try {
      const existing = await pb
        .collection('chat_conversations')
        .getFullList<ChatConversationRecord>({
          filter: 'type = "channel"',
        })
      const hasGeneral = existing.some(
        (c) =>
          (c.sector || '').trim().toLowerCase() === 'geral' ||
          (c.title || '').toLowerCase().includes('geral'),
      )

      if (!hasGeneral) {
        await pb.collection('chat_conversations').create<ChatConversationRecord>({
          type: 'channel',
          title: 'Geral - Todos os Setores',
          description:
            'Canal de comunicação global aberto para todos os setores e colaboradores do Inflow.',
          sector: 'Geral',
          last_message_text: 'Canal geral criado para alinhamentos e comunicados de toda a equipe.',
          last_message_time: new Date().toISOString(),
        })
      }

      for (const sec of sectors) {
        if (!sec || sec.toLowerCase() === 'geral') continue
        const hasSec = existing.some(
          (c) => (c.sector || '').trim().toLowerCase() === sec.trim().toLowerCase(),
        )
        if (!hasSec) {
          await pb.collection('chat_conversations').create<ChatConversationRecord>({
            type: 'channel',
            title: `Setor ${sec}`,
            description: `Canal interno do setor ${sec} para alinhamentos, dúvidas e avisos da equipe.`,
            sector: sec,
            last_message_text: `Canal do setor ${sec} pronto para comunicação da equipe.`,
            last_message_time: new Date().toISOString(),
          })
        }
      }
    } catch (err) {
      console.warn('Erro ao verificar canais padrão:', err)
    }
  },

  // Get conversation by ID
  async getConversationById(id: string): Promise<ChatConversationRecord> {
    return await pb.collection('chat_conversations').getOne<ChatConversationRecord>(id, {
      expand: 'participants,last_message_sender',
    })
  },

  // Create direct conversation or find existing one
  async getOrCreateDirectConversation(
    currentUserId: string,
    targetUserId: string,
  ): Promise<ChatConversationRecord> {
    const all = await this.getAllConversations()
    const existing = all.find(
      (c) =>
        c.type === 'direct' &&
        c.participants &&
        c.participants.includes(currentUserId) &&
        c.participants.includes(targetUserId),
    )

    if (existing) {
      return existing
    }

    const created = await pb.collection('chat_conversations').create<ChatConversationRecord>(
      {
        type: 'direct',
        participants: [currentUserId, targetUserId],
        last_message_time: new Date().toISOString(),
      },
      {
        expand: 'participants,last_message_sender',
      },
    )

    return created
  },

  // Create channel (e.g. manager creating sector channel or general channel)
  async createChannel(data: {
    title: string
    description?: string
    sector?: string
  }): Promise<ChatConversationRecord> {
    return await pb.collection('chat_conversations').create<ChatConversationRecord>(
      {
        type: 'channel',
        title: data.title,
        description: data.description || '',
        sector: data.sector || '',
        last_message_time: new Date().toISOString(),
      },
      {
        expand: 'participants,last_message_sender',
      },
    )
  },

  // Get messages for a conversation (expandindo reply_to para citar a original)
  async getMessages(conversationId: string): Promise<ChatMessageRecord[]> {
    return await pb.collection('chat_messages').getFullList<ChatMessageRecord>({
      filter: `conversation = "${conversationId}"`,
      sort: 'created',
      expand: 'sender,reply_to,reply_to.sender',
    })
  },

  // Search messages across conversations (with optional conversationId filter or search term)
  async searchMessages(query: string, conversationId?: string): Promise<ChatMessageRecord[]> {
    if (!query.trim()) return []
    const cleanQuery = query.replace(/"/g, '\\"')
    let filter = `text ~ "${cleanQuery}"`
    if (conversationId) {
      filter = `conversation = "${conversationId}" && text ~ "${cleanQuery}"`
    }

    return await pb.collection('chat_messages').getFullList<ChatMessageRecord>({
      filter,
      sort: '-created',
      expand: 'sender,conversation',
    })
  },

  // Send message (handles text and/or file attachments via FormData)
  async sendMessage(params: {
    conversationId: string
    senderId: string
    text?: string
    files?: File[]
  }): Promise<ChatMessageRecord> {
    const nowIso = new Date().toISOString()

    let record: ChatMessageRecord
    if (params.files && params.files.length > 0) {
      const formData = new FormData()
      formData.append('conversation', params.conversationId)
      formData.append('sender', params.senderId)
      if (params.text) {
        formData.append('text', params.text)
      }
      for (const file of params.files) {
        formData.append('attachments', file)
      }

      record = await pb.collection('chat_messages').create<ChatMessageRecord>(formData, {
        expand: 'sender',
      })
    } else {
      record = await pb.collection('chat_messages').create<ChatMessageRecord>(
        {
          conversation: params.conversationId,
          sender: params.senderId,
          text: params.text || '',
        },
        {
          expand: 'sender',
        },
      )
    }

    // Update conversation's last message info
    try {
      const previewText = params.text
        ? params.text
        : params.files && params.files.length > 0
          ? `[${params.files.length} arquivo(s)]`
          : ''
      await pb.collection('chat_conversations').update(params.conversationId, {
        last_message_text: previewText,
        last_message_time: nowIso,
        last_message_sender: params.senderId,
      })
    } catch (err) {
      console.warn('Failed to update conversation last message:', err)
    }

    return record
  },

  // Get PocketBase file URL for attachments
  getFileUrl(record: ChatMessageRecord, filename: string): string {
    return pb.files.getURL(record, filename)
  },

  // Editar a própria mensagem (indicador "editada" persistido no banco)
  async editMessage(messageId: string, text: string): Promise<ChatMessageRecord> {
    return await pb.collection('chat_messages').update<ChatMessageRecord>(
      messageId,
      {
        text,
        is_edited: true,
        edited_at: new Date().toISOString(),
      },
      {
        expand: 'sender,reply_to,reply_to.sender',
      },
    )
  },

  // Responder uma mensagem citando a original (relação reply_to persistida)
  async replyToMessage(params: {
    conversationId: string
    senderId: string
    text: string
    replyToId: string
    files?: File[]
  }): Promise<ChatMessageRecord> {
    const nowIso = new Date().toISOString()

    let record: ChatMessageRecord
    if (params.files && params.files.length > 0) {
      const formData = new FormData()
      formData.append('conversation', params.conversationId)
      formData.append('sender', params.senderId)
      formData.append('text', params.text)
      formData.append('reply_to', params.replyToId)
      for (const file of params.files) {
        formData.append('attachments', file)
      }
      record = await pb.collection('chat_messages').create<ChatMessageRecord>(formData, {
        expand: 'sender,reply_to,reply_to.sender',
      })
    } else {
      record = await pb.collection('chat_messages').create<ChatMessageRecord>(
        {
          conversation: params.conversationId,
          sender: params.senderId,
          text: params.text,
          reply_to: params.replyToId,
        },
        {
          expand: 'sender,reply_to,reply_to.sender',
        },
      )
    }

    // Atualizar prévia da conversa
    try {
      await pb.collection('chat_conversations').update(params.conversationId, {
        last_message_text: params.text,
        last_message_time: nowIso,
        last_message_sender: params.senderId,
      })
    } catch (err) {
      console.warn('Failed to update conversation last message:', err)
    }

    return record
  },
}

export const leadService = {
  async getAll(): Promise<LeadRecord[]> {
    return await pb.collection('leads').getFullList<LeadRecord>({
      sort: '-created',
      expand: 'assignee',
    })
  },

  async getById(id: string): Promise<LeadRecord> {
    return await pb.collection('leads').getOne<LeadRecord>(id, {
      expand: 'assignee',
    })
  },

  async create(data: Partial<LeadRecord>): Promise<LeadRecord> {
    return await pb.collection('leads').create<LeadRecord>(data, {
      expand: 'assignee',
    })
  },

  async update(id: string, data: Partial<LeadRecord>): Promise<LeadRecord> {
    return await pb.collection('leads').update<LeadRecord>(id, data, {
      expand: 'assignee',
    })
  },

  async delete(id: string): Promise<boolean> {
    return await pb.collection('leads').delete(id)
  },
}

export const dealService = {
  async getAll(): Promise<ComercialDealRecord[]> {
    return await pb.collection('comercial_deals').getFullList<ComercialDealRecord>({
      sort: '-created',
      expand: 'assignee,lead',
    })
  },

  async getById(id: string): Promise<ComercialDealRecord> {
    return await pb.collection('comercial_deals').getOne<ComercialDealRecord>(id, {
      expand: 'assignee,lead',
    })
  },

  async create(data: Partial<ComercialDealRecord>): Promise<ComercialDealRecord> {
    return await pb.collection('comercial_deals').create<ComercialDealRecord>(data, {
      expand: 'assignee,lead',
    })
  },

  async update(id: string, data: Partial<ComercialDealRecord>): Promise<ComercialDealRecord> {
    return await pb.collection('comercial_deals').update<ComercialDealRecord>(id, data, {
      expand: 'assignee,lead',
    })
  },

  async delete(id: string): Promise<boolean> {
    return await pb.collection('comercial_deals').delete(id)
  },
}

export const clientService = {
  async getAll(): Promise<ClientRecord[]> {
    return await pb.collection('clients').getFullList<ClientRecord>({
      sort: 'name',
      expand: 'origin_lead,origin_deal,created_by',
    })
  },

  async getById(id: string): Promise<ClientRecord> {
    return await pb.collection('clients').getOne<ClientRecord>(id, {
      expand: 'origin_lead,origin_deal,created_by',
    })
  },

  async create(data: Partial<ClientRecord>): Promise<ClientRecord> {
    return await pb.collection('clients').create<ClientRecord>(data, {
      expand: 'origin_lead,origin_deal,created_by',
    })
  },

  async update(id: string, data: Partial<ClientRecord>): Promise<ClientRecord> {
    return await pb.collection('clients').update<ClientRecord>(id, data, {
      expand: 'origin_lead,origin_deal,created_by',
    })
  },

  async delete(id: string): Promise<boolean> {
    return await pb.collection('clients').delete(id)
  },
}

export const prospectionService = {
  async getAll(): Promise<SdrProspectionRecord[]> {
    return await pb.collection('sdr_prospections').getFullList<SdrProspectionRecord>({
      sort: '-created',
      expand: 'assignee,created_by',
    })
  },

  async getById(id: string): Promise<SdrProspectionRecord> {
    return await pb.collection('sdr_prospections').getOne<SdrProspectionRecord>(id, {
      expand: 'assignee,created_by',
    })
  },

  async create(data: Partial<SdrProspectionRecord>): Promise<SdrProspectionRecord> {
    return await pb.collection('sdr_prospections').create<SdrProspectionRecord>(data, {
      expand: 'assignee,created_by',
    })
  },

  async update(id: string, data: Partial<SdrProspectionRecord>): Promise<SdrProspectionRecord> {
    return await pb.collection('sdr_prospections').update<SdrProspectionRecord>(id, data, {
      expand: 'assignee,created_by',
    })
  },

  async delete(id: string): Promise<boolean> {
    return await pb.collection('sdr_prospections').delete(id)
  },
}

export const pendingTaskService = {
  async getAll(): Promise<PendingTaskRecord[]> {
    return await pb.collection('pending_tasks').getFullList<PendingTaskRecord>({
      sort: '-created',
      expand: 'assignee,created_by,reviewed_by',
    })
  },

  async getByUser(userId: string): Promise<PendingTaskRecord[]> {
    return await pb.collection('pending_tasks').getFullList<PendingTaskRecord>({
      filter: `created_by = "${userId}"`,
      sort: '-created',
      expand: 'assignee,created_by,reviewed_by',
    })
  },

  async getPendingReview(): Promise<PendingTaskRecord[]> {
    return await pb.collection('pending_tasks').getFullList<PendingTaskRecord>({
      filter: `status = "em_analise"`,
      sort: '-created',
      expand: 'assignee,created_by,reviewed_by',
    })
  },

  async getById(id: string): Promise<PendingTaskRecord> {
    return await pb.collection('pending_tasks').getOne<PendingTaskRecord>(id, {
      expand: 'assignee,created_by,reviewed_by',
    })
  },

  async takeAction(params: {
    pendingTaskId: string
    action: 'approve' | 'reject'
    reviewNote?: string
  }): Promise<{
    success: boolean
    action: 'approved' | 'rejected'
    message: string
    taskId?: string
  }> {
    return await pb.send('/backend/v1/tasks/pending-action', {
      method: 'POST',
      body: params,
    })
  },

  async delete(id: string): Promise<boolean> {
    return await pb.collection('pending_tasks').delete(id)
  },
}

export const whatsappService = {
  // 1. Números de WhatsApp dos setores
  async getAllNumbers(): Promise<WhatsAppNumberRecord[]> {
    return await pb.collection('whatsapp_numbers').getFullList<WhatsAppNumberRecord>({
      sort: 'sector',
    })
  },

  async getNumberById(id: string): Promise<WhatsAppNumberRecord> {
    return await pb.collection('whatsapp_numbers').getOne<WhatsAppNumberRecord>(id)
  },

  async updateNumberConfig(
    id: string,
    data: Partial<WhatsAppNumberRecord>,
  ): Promise<WhatsAppNumberRecord> {
    return await pb.collection('whatsapp_numbers').update<WhatsAppNumberRecord>(id, data)
  },

  // 2. Alocações / Vínculos de colaboradores
  async getAssignments(numberId?: string): Promise<WhatsAppAssignmentRecord[]> {
    const filter = numberId ? `whatsapp_number = "${numberId}"` : ''
    return await pb.collection('whatsapp_assignments').getFullList<WhatsAppAssignmentRecord>({
      filter,
      sort: '-created',
      expand: 'user,assigned_by,whatsapp_number',
    })
  },

  async getActiveAssignments(numberId?: string): Promise<WhatsAppAssignmentRecord[]> {
    const filter = numberId
      ? `whatsapp_number = "${numberId}" && is_active = true`
      : 'is_active = true'
    return await pb.collection('whatsapp_assignments').getFullList<WhatsAppAssignmentRecord>({
      filter,
      sort: '-created',
      expand: 'user,assigned_by,whatsapp_number',
    })
  },

  // Colaborador assume atendimento no número informando seu nome
  async claimNumber(params: {
    whatsappNumberId: string
    userId: string
    operatorName: string
    sector: string
    notes?: string
  }): Promise<WhatsAppAssignmentRecord> {
    const nowIso = new Date().toISOString()

    // Opcional: Se já existia um vínculo ativo desta mesma pessoa para este número, atualiza o nome
    const existing = await pb
      .collection('whatsapp_assignments')
      .getFullList<WhatsAppAssignmentRecord>({
        filter: `whatsapp_number = "${params.whatsappNumberId}" && user = "${params.userId}" && is_active = true`,
      })

    if (existing.length > 0) {
      return await pb.collection('whatsapp_assignments').update<WhatsAppAssignmentRecord>(
        existing[0].id,
        {
          operator_name: params.operatorName.trim(),
          notes: params.notes || existing[0].notes,
        },
        {
          expand: 'user,assigned_by,whatsapp_number',
        },
      )
    }

    return await pb.collection('whatsapp_assignments').create<WhatsAppAssignmentRecord>(
      {
        whatsapp_number: params.whatsappNumberId,
        user: params.userId,
        operator_name: params.operatorName.trim(),
        sector: params.sector,
        is_active: true,
        started_at: nowIso,
        assigned_by: params.userId,
        notes: params.notes || 'Atendimento assumido pelo colaborador.',
      },
      {
        expand: 'user,assigned_by,whatsapp_number',
      },
    )
  },

  // Gestor vincula ou altera operador
  async assignOperator(params: {
    whatsappNumberId: string
    userId: string
    operatorName: string
    sector: string
    assignedBy: string
    notes?: string
  }): Promise<WhatsAppAssignmentRecord> {
    const nowIso = new Date().toISOString()
    return await pb.collection('whatsapp_assignments').create<WhatsAppAssignmentRecord>(
      {
        whatsapp_number: params.whatsappNumberId,
        user: params.userId,
        operator_name: params.operatorName.trim(),
        sector: params.sector,
        is_active: true,
        started_at: nowIso,
        assigned_by: params.assignedBy,
        notes: params.notes || 'Vinculado pelo gestor.',
      },
      {
        expand: 'user,assigned_by,whatsapp_number',
      },
    )
  },

  // Desvincular / finalizar atendimento do colaborador
  async deactivateAssignment(assignmentId: string): Promise<WhatsAppAssignmentRecord> {
    const nowIso = new Date().toISOString()
    return await pb.collection('whatsapp_assignments').update<WhatsAppAssignmentRecord>(
      assignmentId,
      {
        is_active: false,
        ended_at: nowIso,
      },
      {
        expand: 'user,assigned_by,whatsapp_number',
      },
    )
  },

  // 3. Mensagens e Conversas
  async getMessages(numberId: string, contactNumber?: string): Promise<WhatsAppMessageRecord[]> {
    let filter = `whatsapp_number = "${numberId}"`
    if (contactNumber) {
      filter += ` && contact_number = "${contactNumber}"`
    }
    return await pb.collection('whatsapp_messages').getFullList<WhatsAppMessageRecord>({
      filter,
      sort: 'created',
      expand: 'operator_user,whatsapp_number',
    })
  },

  // Página de mensagens do espelho (confiabilidade: carregar rápido as últimas ~50
  // e trazer as antigas só quando o usuário rolar para cima). Retorna em ordem
  // cronológica com hasMore/cursor para o scroll infinito do WhatsAppChatView.
  async getMessagesPaginated(
    numberId: string,
    contactNumber?: string,
    options?: { limit?: number; before?: string },
  ): Promise<{
    messages: WhatsAppMessageRecord[]
    hasMore: boolean
    cursor?: string
  }> {
    const limit = Math.max(1, Math.min(options?.limit ?? 50, 200))
    let filter = `whatsapp_number = "${numberId}"`
    if (contactNumber) {
      filter += ` && contact_number = "${contactNumber}"`
    }
    const res = await pb.collection('whatsapp_messages').getList<WhatsAppMessageRecord>(1, limit, {
      filter: options?.before ? `${filter} && created < "${options.before}"` : filter,
      sort: '-created',
      expand: 'operator_user,whatsapp_number',
    })
    const items = res.items || []
    const pageMessages = items.slice().reverse()
    return {
      messages: pageMessages,
      hasMore: res.totalItems > (res.page - 1) * res.perPage + items.length,
      cursor: items.length > 0 ? items[items.length - 1].created : undefined,
    }
  },

  // Enviar mensagem via backend pb_hooks oficial WhatsApp Cloud API / Evolution
  async sendMessage(params: {
    whatsappNumberId: string
    contactNumber: string
    contactName?: string
    text: string
    operatorName?: string
    groupName?: string
    quotedMessageId?: string
    quotedText?: string
    quotedSenderName?: string
    /** Id de registro já criado no espelho (anexo): atualiza o registro em vez de duplicar */
    existingMessageId?: string
    media_file?: string
    media_type?: import('@/types').MessageMediaType
    media_filename?: string
    media_mime?: string
    media_size?: number
    media_url?: string
  }): Promise<{
    success: boolean
    message_id?: string
    wam_id?: string
    operator_name?: string
    text?: string
    error?: string
    needs_credentials?: boolean
    media_type?: string
    media_url?: string
  }> {
    try {
      const res = await pb.send('/backend/v1/whatsapp/send', {
        method: 'POST',
        body: {
          whatsapp_number_id: params.whatsappNumberId,
          contact_number: params.contactNumber,
          contact_name: params.contactName,
          text: params.text,
          operator_name: params.operatorName,
          group_name: params.groupName,
          quoted_message_id: params.quotedMessageId,
          quoted_text: params.quotedText,
          quoted_sender_name: params.quotedSenderName,
          existing_message_id: params.existingMessageId,
          media_file: params.media_file,
          media_type: params.media_type,
          media_filename: params.media_filename,
          media_mime: params.media_mime,
          media_size: params.media_size,
          media_url: params.media_url,
        },
      })
      return res
    } catch (err: any) {
      // pb.send lança em respostas 4xx/5xx: extrai o erro REAL do backend
      // (inclusive a Evolution API propagada pelo hook) para exibir no toast
      const rawError =
        err?.response?.error ||
        err?.response?.message ||
        err?.message ||
        'Falha ao enviar mensagem.'
      const needsCredentials = Boolean(err?.response?.needs_credentials)
      return {
        success: false,
        error: rawError,
        needs_credentials: needsCredentials,
      }
    }
  },

  // Upload de anexo de mídia no PocketBase (armazenamento oficial na coleção whatsapp_messages)
  async uploadMediaAttachment(
    file: File,
    meta: {
      whatsappNumberId: string
      sector: string
      direction: 'outbound'
      contactNumber: string
      contactName?: string
      operatorUserId?: string
      operatorName?: string
      text?: string
      groupName?: string
      media_type: import('@/types').MessageMediaType
    },
  ): Promise<WhatsAppMessageRecord> {
    const formData = new FormData()
    formData.append('media_file', file)
    formData.append('whatsapp_number', meta.whatsappNumberId)
    formData.append('sector', meta.sector)
    formData.append('direction', meta.direction)
    formData.append('contact_number', meta.contactNumber)
    if (meta.contactName) formData.append('contact_name', meta.contactName)
    if (meta.operatorUserId) formData.append('operator_user', meta.operatorUserId)
    if (meta.operatorName) formData.append('operator_name', meta.operatorName)
    if (meta.groupName) {
      formData.append('is_group', 'true')
      formData.append('group_jid', meta.contactNumber)
      formData.append('group_name', meta.groupName)
    }
    formData.append('text', meta.text || `[Arquivo: ${file.name}]`)
    formData.append('media_type', meta.media_type)
    formData.append('media_filename', file.name)
    formData.append('media_mime', file.type || 'application/octet-stream')
    formData.append('media_size', String(file.size))
    // Status inicial 'failed' apenas como marcador provisório (o select da coleção
    // não aceita 'pending'); o hook /whatsapp/send reescreve para 'sent' quando o
    // despacho externo REAL via Evolution/Meta teve sucesso.
    formData.append('delivery_status', 'failed')
    formData.append('error_message', 'Aguardando confirmação do despacho externo.')
    formData.append('origin', 'inflow')

    return await pb.collection('whatsapp_messages').create<WhatsAppMessageRecord>(formData)
  },

  // Registrar mensagem localmente no histórico (para modo teste/demonstração quando ainda sem token)
  async saveLocalMessage(params: {
    whatsappNumberId: string
    sector: string
    direction: 'inbound' | 'outbound'
    contactNumber: string
    contactName?: string
    text: string
    operatorUserId?: string
    operatorName?: string
    isAiResponse?: boolean
    groupName?: string
    interestDetected?: boolean
    needsHumanTakeover?: boolean
    media_file?: string
    media_type?: import('@/types').MessageMediaType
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
  }): Promise<WhatsAppMessageRecord> {
    let formattedText = params.text.trim()
    if (params.direction === 'outbound' && params.operatorName) {
      const cleanPrefix = `${params.operatorName}: `
      const boldPrefix = `*${params.operatorName}*: `
      const bracketPrefix = `[${params.operatorName}]: `
      if (formattedText.startsWith(bracketPrefix)) {
        formattedText = `${cleanPrefix}${formattedText.slice(bracketPrefix.length)}`
      } else if (formattedText.startsWith(boldPrefix)) {
        formattedText = `${cleanPrefix}${formattedText.slice(boldPrefix.length)}`
      } else if (!formattedText.startsWith(cleanPrefix)) {
        formattedText = `${cleanPrefix}${formattedText}`
      }
    }

    return await pb.collection('whatsapp_messages').create<WhatsAppMessageRecord>({
      whatsapp_number: params.whatsappNumberId,
      sector: params.sector,
      direction: params.direction,
      contact_number: params.contactNumber,
      contact_name: params.contactName,
      text: formattedText,
      operator_user: params.operatorUserId,
      operator_name: params.operatorName,
      // Status honesto: mensagens outbound gravadas AQUI nunca passaram pelo
      // despacho externo — 'sent' só é definido pelo hook /whatsapp/send.
      delivery_status: params.direction === 'outbound' ? 'failed' : 'received',
      error_message:
        params.direction === 'outbound' ? 'Aguardando confirmação do despacho externo.' : undefined,
      is_ai_response: Boolean(params.isAiResponse),
      is_group: Boolean(params.groupName),
      group_jid: params.groupName ? params.contactNumber : undefined,
      group_name: params.groupName || undefined,
      interest_detected: Boolean(params.interestDetected),
      needs_human_takeover: Boolean(params.needsHumanTakeover),
      media_file: params.media_file,
      media_type: params.media_type,
      media_filename: params.media_filename,
      media_mime: params.media_mime,
      media_size: params.media_size,
      media_url: params.media_url,
      vcard_name: params.vcard_name,
      vcard_phone: params.vcard_phone,
      vcard_raw: params.vcard_raw,
      quoted_message_id: params.quoted_message_id,
      quoted_text: params.quoted_text,
      quoted_sender_name: params.quoted_sender_name,
    })
  },

  // Marcar atendimento como assumido por humano (limpar flag needs_human_takeover)
  async takeOverConversation(whatsappNumberId: string, contactNumber: string): Promise<void> {
    const list = await pb.collection('whatsapp_messages').getFullList<WhatsAppMessageRecord>({
      filter: `whatsapp_number = "${whatsappNumberId}" && contact_number = "${contactNumber}" && needs_human_takeover = true`,
    })
    for (const msg of list) {
      await pb.collection('whatsapp_messages').update(msg.id, {
        needs_human_takeover: false,
      })
    }
  },

  // Conexão Evolution via QR (gera/obtém instância, QR e pairing code)
  async obterQrConexao(numberId: string): Promise<{
    success: boolean
    instance_name?: string
    status?: string
    qr?: string
    pairingCode?: string
    error?: string
    webhook?: import('@/types').WhatsAppWebhookInfo
  }> {
    return await pb.send(`/backend/v1/whatsapp-numbers/${numberId}/connect`, { method: 'POST' })
  },

  async sincronizarStatusConexao(numberId: string): Promise<{
    success: boolean
    status?: string
    instance_name?: string
    aviso?: string
    webhook?: import('@/types').WhatsAppWebhookInfo
  }> {
    return await pb.send(`/backend/v1/whatsapp-numbers/${numberId}/status`, { method: 'GET' })
  },

  async desconectarInstancia(
    numberId: string,
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    return await pb.send(`/backend/v1/whatsapp-numbers/${numberId}/connect`, { method: 'DELETE' })
  },

  async importarHistorico(numberId: string): Promise<{
    success: boolean
    imported: number
    details?: any
    explanation?: string
    error?: string
  }> {
    return await pb.send(`/backend/v1/whatsapp-numbers/${numberId}/import-history`, {
      method: 'POST',
    })
  },

  // 4. Busca unificada de contatos em todas as fontes (clients, leads, conversas, evolution)
  async searchUnifiedContacts(
    query: string,
    sector?: string,
  ): Promise<{
    success: boolean
    total: number
    contacts: Array<{
      phone: string
      rawPhone?: string
      name?: string
      sources: string[]
      primarySource?: string
      sectors?: string[]
      lastInteraction?: string | null
      instanceName?: string | null
      hasInteraction?: boolean
    }>
    priorityContacts?: Array<{
      phone: string
      rawPhone?: string
      name?: string
      sources: string[]
      primarySource?: string
      sectors?: string[]
      lastInteraction?: string | null
      instanceName?: string | null
      hasInteraction?: boolean
    }>
    evolutionFallbackContacts?: Array<{
      phone: string
      rawPhone?: string
      name?: string
      sources: string[]
      primarySource?: string
      sectors?: string[]
      lastInteraction?: string | null
      instanceName?: string | null
      hasInteraction?: boolean
    }>
    meta?: {
      query: string
      hasPriorityResults: boolean
    }
  }> {
    const qs = new URLSearchParams()
    if (query) qs.set('q', query)
    if (sector) qs.set('sector', sector)
    const qStr = qs.toString() ? `?${qs.toString()}` : ''
    try {
      return await pb.send(`/backend/v1/whatsapp/contacts-search${qStr}`, { method: 'GET' })
    } catch (err: any) {
      console.warn('Fallback na busca remota de contatos:', err?.message)
      return { success: false, total: 0, contacts: [] }
    }
  },

  // Checagem de duplicidade entre instâncias/linhas
  async checkDuplicateContact(params: { phone?: string; name?: string; sector?: string }): Promise<{
    isDuplicate: boolean
    occurrences: Array<{
      source: string
      sector?: string
      operator?: string
      contactName?: string
      date?: string
    }>
    message?: string
  }> {
    try {
      return await pb.send('/backend/v1/whatsapp/check-duplicate', {
        method: 'POST',
        body: params,
      })
    } catch (err: any) {
      return { isDuplicate: false, occurrences: [], message: undefined }
    }
  },

  // Painel de atendimentos por atendente (CRM)
  async atendimentosPorAtendente(params?: { dias?: number; setor?: string }): Promise<{
    success: boolean
    periodo_dias: number
    setor: string
    total_mensagens: number
    total_conversas: number
    atendentes: {
      operator_name: string
      is_ai: boolean
      setor: string
      mensagens_enviadas: number
      conversas_atendidas: number
      primeira_resposta_media_min: number
    }[]
    error?: string
  }> {
    const qs = new URLSearchParams()
    if (params?.dias) qs.set('dias', String(params.dias))
    if (params?.setor) qs.set('setor', params.setor)
    const query = qs.toString() ? `?${qs.toString()}` : ''
    return await pb.send(`/backend/v1/whatsapp/atendentes${query}`, { method: 'GET' })
  },
}

// ---------------------------------------------------------
// 13. Base de Conhecimento da Infolegis (infolegis_knowledge)
// ---------------------------------------------------------
// ---------------------------------------------------------
// 12.1 Base de Conhecimento Geral/Setorial Inflow (knowledge_base)
// ---------------------------------------------------------
export const knowledgeBaseService = {
  async getAll(): Promise<import('@/types').KnowledgeBaseRecord[]> {
    return await pb
      .collection('knowledge_base')
      .getFullList<import('@/types').KnowledgeBaseRecord>({
        sort: '-created',
        expand: 'checklist_routine',
      })
  },

  async getById(id: string): Promise<import('@/types').KnowledgeBaseRecord> {
    return await pb.collection('knowledge_base').getOne<import('@/types').KnowledgeBaseRecord>(id, {
      expand: 'checklist_routine',
    })
  },

  async getBySectorOrRoutine(params: {
    sector?: string
    routineId?: string
  }): Promise<import('@/types').KnowledgeBaseRecord[]> {
    const filters: string[] = []
    if (params.sector) {
      filters.push(`sector = "${params.sector}"`)
    }
    if (params.routineId) {
      filters.push(`checklist_routine = "${params.routineId}"`)
    }
    const filter = filters.length > 0 ? filters.join(' || ') : ''

    return await pb
      .collection('knowledge_base')
      .getFullList<import('@/types').KnowledgeBaseRecord>({
        filter,
        sort: '-created',
        expand: 'checklist_routine',
      })
  },

  async create(
    data: FormData | Partial<import('@/types').KnowledgeBaseRecord>,
  ): Promise<import('@/types').KnowledgeBaseRecord> {
    return await pb
      .collection('knowledge_base')
      .create<import('@/types').KnowledgeBaseRecord>(data, {
        expand: 'checklist_routine',
      })
  },

  async update(
    id: string,
    data: FormData | Partial<import('@/types').KnowledgeBaseRecord>,
  ): Promise<import('@/types').KnowledgeBaseRecord> {
    return await pb
      .collection('knowledge_base')
      .update<import('@/types').KnowledgeBaseRecord>(id, data, {
        expand: 'checklist_routine',
      })
  },

  async delete(id: string): Promise<boolean> {
    return await pb.collection('knowledge_base').delete(id)
  },

  getFileUrl(record: import('@/types').KnowledgeBaseRecord, filename?: string): string {
    const targetFile = filename || record.file
    if (!targetFile) return ''
    return pb.files.getURL(record, targetFile)
  },

  async reindex(id: string): Promise<{
    success: boolean
    id: string
    title: string
    type: string
    status: import('@/types').KnowledgeIndexedStatus
    error?: string
    content_length: number
  }> {
    return await pb.send('/backend/v1/knowledge/reindex', {
      method: 'POST',
      body: { id },
    })
  },
}

export const knowledgeService = {
  async getAll(): Promise<import('@/types').InfolegisKnowledgeRecord[]> {
    return await pb
      .collection('infolegis_knowledge')
      .getFullList<import('@/types').InfolegisKnowledgeRecord>({
        sort: 'order,created',
      })
  },

  async getByCategory(
    category: import('@/types').InfolegisKnowledgeCategory,
  ): Promise<import('@/types').InfolegisKnowledgeRecord[]> {
    return await pb
      .collection('infolegis_knowledge')
      .getFullList<import('@/types').InfolegisKnowledgeRecord>({
        filter: `category = "${category}"`,
        sort: 'order,created',
      })
  },

  async create(data: {
    category: import('@/types').InfolegisKnowledgeCategory
    title: string
    content: string
    notes?: string
    order?: number
    is_active?: boolean
    agent?: import('@/types').KnowledgeAgentScope
  }): Promise<import('@/types').InfolegisKnowledgeRecord> {
    return await pb
      .collection('infolegis_knowledge')
      .create<import('@/types').InfolegisKnowledgeRecord>({
        category: data.category,
        title: data.title,
        content: data.content,
        notes: data.notes || '',
        order: data.order ?? 1,
        is_active: data.is_active ?? true,
        agent: data.agent || 'ambas',
      })
  },

  async update(
    id: string,
    data: Partial<{
      category: import('@/types').InfolegisKnowledgeCategory
      title: string
      content: string
      notes?: string
      order?: number
      is_active?: boolean
      agent?: import('@/types').KnowledgeAgentScope
    }>,
  ): Promise<import('@/types').InfolegisKnowledgeRecord> {
    return await pb
      .collection('infolegis_knowledge')
      .update<import('@/types').InfolegisKnowledgeRecord>(id, data)
  },

  async delete(id: string): Promise<boolean> {
    return await pb.collection('infolegis_knowledge').delete(id)
  },

  async batchToggleActive(ids: string[], active: boolean): Promise<void> {
    await Promise.all(
      ids.map((id) => pb.collection('infolegis_knowledge').update(id, { is_active: active })),
    )
  },

  async extractFileText(file: File): Promise<{
    success: boolean
    filename: string
    text: string
    truncated?: boolean
    length: number
  }> {
    const formData = new FormData()
    formData.append('file', file)
    return await pb.send('/backend/v1/knowledge/extract-file', {
      method: 'POST',
      body: formData,
    })
  },
}

// ---------------------------------------------------------
// 14. Instagram Direct Integration (instagram_channels & instagram_messages)
// ---------------------------------------------------------
export const instagramService = {
  async getAllChannels(): Promise<import('@/types').InstagramChannelRecord[]> {
    return await pb
      .collection('instagram_channels')
      .getFullList<import('@/types').InstagramChannelRecord>({
        sort: '-created',
      })
  },

  async getChannelById(id: string): Promise<import('@/types').InstagramChannelRecord> {
    return await pb
      .collection('instagram_channels')
      .getOne<import('@/types').InstagramChannelRecord>(id)
  },

  async updateChannelConfig(
    id: string,
    data: Partial<import('@/types').InstagramChannelRecord>,
  ): Promise<import('@/types').InstagramChannelRecord> {
    return await pb
      .collection('instagram_channels')
      .update<import('@/types').InstagramChannelRecord>(id, data)
  },

  async getMessages(channelId?: string): Promise<import('@/types').InstagramMessageRecord[]> {
    const filter = channelId ? `instagram_channel = "${channelId}"` : ''
    return await pb
      .collection('instagram_messages')
      .getFullList<import('@/types').InstagramMessageRecord>({
        filter,
        sort: 'created',
        expand: 'operator_user,instagram_channel',
      })
  },

  async sendMessage(params: {
    channelId?: string
    recipientId: string
    recipientUsername?: string
    recipientName?: string
    text: string
    operatorName?: string
  }): Promise<{
    success: boolean
    message_id?: string
    mid?: string
    operator_name?: string
    text?: string
    delivery_status?: string
    external_sent?: boolean
    error?: string
  }> {
    return await pb.send('/backend/v1/instagram/send', {
      method: 'POST',
      body: {
        channel_id: params.channelId,
        recipient_id: params.recipientId,
        recipient_username: params.recipientUsername,
        recipient_name: params.recipientName,
        text: params.text,
        operator_name: params.operatorName,
      },
    })
  },

  // Simular recebimento ou salvar mensagem de teste local
  async saveLocalMessage(params: {
    channelId?: string
    direction: 'inbound' | 'outbound'
    senderId: string
    senderUsername?: string
    senderName?: string
    text: string
    operatorUserId?: string
    operatorName?: string
    sector?: string
    media_file?: string
    media_type?: import('@/types').MessageMediaType
    media_filename?: string
    media_mime?: string
    media_size?: number
    media_url?: string
  }): Promise<import('@/types').InstagramMessageRecord> {
    let formattedText = params.text.trim()
    if (params.direction === 'outbound' && params.operatorName) {
      const cleanPrefix = `${params.operatorName}: `
      const boldPrefix = `*${params.operatorName}*: `
      const bracketPrefix = `[${params.operatorName}]: `
      if (formattedText.startsWith(bracketPrefix)) {
        formattedText = `${cleanPrefix}${formattedText.slice(bracketPrefix.length)}`
      } else if (formattedText.startsWith(boldPrefix)) {
        formattedText = `${cleanPrefix}${formattedText.slice(boldPrefix.length)}`
      } else if (!formattedText.startsWith(cleanPrefix)) {
        formattedText = `${cleanPrefix}${formattedText}`
      }
    }

    const record = await pb
      .collection('instagram_messages')
      .create<import('@/types').InstagramMessageRecord>({
        instagram_channel: params.channelId,
        direction: params.direction,
        sender_id: params.senderId,
        sender_username: params.senderUsername || `@${params.senderId}`,
        sender_name: params.senderName || params.senderUsername || params.senderId,
        text: formattedText,
        operator_user: params.operatorUserId,
        operator_name: params.operatorName,
        delivery_status: params.direction === 'outbound' ? 'sent' : 'received',
        sector: params.sector || 'Cursos & Comercial',
        media_file: params.media_file,
        media_type: params.media_type,
        media_filename: params.media_filename,
        media_mime: params.media_mime,
        media_size: params.media_size,
        media_url: params.media_url,
      })

    // Se for inbound, atualiza ou cria o lead no CRM
    if (params.direction === 'inbound') {
      try {
        const username = params.senderUsername || `@${params.senderId}`
        const cleanUser = username.replace('@', '').toLowerCase()
        const existing = await pb.collection('leads').getFullList({
          filter: `instagram_username ~ "${cleanUser}" || contact ~ "${cleanUser}"`,
          sort: '-created',
        })
        const nowIso = new Date().toISOString()
        if (existing.length > 0) {
          const lead = existing[0]
          const count = (lead.interaction_count || 0) + 1
          await pb.collection('leads').update(lead.id, {
            last_interaction_at: nowIso,
            last_interaction_channel: 'Instagram',
            last_interaction_text: formattedText,
            interaction_count: count,
            instagram_username: username,
          })
        } else {
          await pb.collection('leads').create({
            name: params.senderName || username,
            contact: username,
            instagram_username: username,
            channel: 'Instagram',
            stage: 'Novo Lead',
            status: 'Novo',
            sector: params.sector || 'Cursos & Comercial',
            notes: `Lead criado via Instagram Direct: "${formattedText}"`,
            last_interaction_at: nowIso,
            last_interaction_channel: 'Instagram',
            last_interaction_text: formattedText,
            interaction_count: 1,
          })
        }
      } catch (err) {
        console.warn('Erro ao atualizar CRM via instagram local message:', err)
      }
    }

    return record
  },
}
