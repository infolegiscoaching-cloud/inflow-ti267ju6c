import pb from '@/lib/pocketbase/client'
import type { TaskRecord, AppointmentRecord, UserRecord } from '@/types'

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
