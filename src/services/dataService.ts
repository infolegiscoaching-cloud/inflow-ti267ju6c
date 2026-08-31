import pb from '@/lib/pocketbase/client'
import type {
  TaskRecord,
  AppointmentRecord,
  UserRecord,
  SectorRoutineRecord,
  MonthlyChecklistRecord,
  ChecklistItemRecord,
} from '@/types'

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

  async update(id: string, data: Partial<TaskRecord>): Promise<TaskRecord> {
    return await pb.collection('tasks').update<TaskRecord>(id, data, {
      expand: 'assignee',
    })
  },

  async delete(id: string): Promise<boolean> {
    return await pb.collection('tasks').delete(id)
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
}
