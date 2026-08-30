import React, { useState, useEffect, useCallback } from 'react'
import { taskService } from '@/services/dataService'
import { useAuth } from '@/context/AuthContext'
import { useRealtime } from '@/hooks/use-realtime'
import { TaskCard } from '@/components/TaskCard'
import { TaskModal } from '@/components/TaskModal'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Plus, CheckCircle, Clock, CircleDot, Filter, ShieldCheck, Eye, Layers } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import type { TaskRecord, TaskStatus } from '@/types'

const COLUMNS: { status: TaskStatus; label: string; icon: any; color: string; bgHeader: string }[] =
  [
    {
      status: 'A Fazer',
      label: 'A Fazer',
      icon: CircleDot,
      color: 'text-slate-600',
      bgHeader: 'bg-slate-100/90 text-slate-700 border-slate-200',
    },
    {
      status: 'Em Andamento',
      label: 'Em Andamento',
      icon: Clock,
      color: 'text-indigo-600',
      bgHeader: 'bg-indigo-50/90 text-indigo-800 border-indigo-200',
    },
    {
      status: 'Concluído',
      label: 'Concluído',
      icon: CheckCircle,
      color: 'text-emerald-600',
      bgHeader: 'bg-emerald-50/90 text-emerald-800 border-emerald-200',
    },
  ]

export const TaskBoard: React.FC = () => {
  const { currentUser, activePersona, allUsers, canViewSector } = useAuth()
  const [tasks, setTasks] = useState<TaskRecord[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false)
  const [selectedColumnForNew, setSelectedColumnForNew] = useState<TaskStatus>('A Fazer')
  const [taskToEdit, setTaskToEdit] = useState<TaskRecord | null>(null)
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null)
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null)
  const [sectorFilter, setSectorFilter] = useState<string>('all')

  const fetchTasks = useCallback(async () => {
    try {
      const records = await taskService.getAll()
      setTasks(records)
    } catch (err) {
      console.error('Failed to load tasks:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchTasks()
  }, [fetchTasks, activePersona])

  // Real-time synchronization
  useRealtime<TaskRecord>('tasks', (event) => {
    if (event.action === 'create') {
      setTasks((prev) => {
        if (prev.some((t) => t.id === event.record.id)) return prev
        return [event.record, ...prev]
      })
    } else if (event.action === 'update') {
      setTasks((prev) =>
        prev.map((t) => (t.id === event.record.id ? { ...t, ...event.record } : t)),
      )
    } else if (event.action === 'delete') {
      setTasks((prev) => prev.filter((t) => t.id !== event.record.id))
    }
  })

  // Visibility Filter (Role + Sector)
  const visibleTasks = tasks.filter((t) => {
    // 1. Check if user is allowed to see this task's sector
    if (!canViewSector(t.sector)) return false
    // 2. Local interactive sector tab filter (for managers who see multiple sectors)
    if (sectorFilter !== 'all' && t.sector !== sectorFilter) return false
    return true
  })

  // Drag and Drop handlers
  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    setDraggedTaskId(taskId)
    e.dataTransfer.setData('text/plain', taskId)
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDragOver = (e: React.DragEvent, status: TaskStatus) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (dragOverColumn !== status) {
      setDragOverColumn(status)
    }
  }

  const handleDragLeave = () => {
    setDragOverColumn(null)
  }

  const handleDrop = async (e: React.DragEvent, targetStatus: TaskStatus) => {
    e.preventDefault()
    setDragOverColumn(null)
    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId
    if (!taskId) return

    const taskToMove = tasks.find((t) => t.id === taskId)
    if (!taskToMove || taskToMove.status === targetStatus) return

    // Optimistic UI update
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: targetStatus } : t)))

    try {
      await taskService.update(taskId, { status: targetStatus })
      toast({
        title: 'Tarefa movida',
        description: `"${taskToMove.title}" agora está em "${targetStatus}".`,
      })
    } catch (err) {
      console.error('Failed to update task status:', err)
      // Revert if error
      fetchTasks()
      toast({
        title: 'Erro ao mover tarefa',
        description: 'Não foi possível persistir a nova coluna.',
        variant: 'destructive',
      })
    } finally {
      setDraggedTaskId(null)
    }
  }

  const openNewTaskModal = (status: TaskStatus = 'A Fazer') => {
    setTaskToEdit(null)
    setSelectedColumnForNew(status)
    setIsModalOpen(true)
  }

  const handleEditTask = (task: TaskRecord) => {
    setTaskToEdit(task)
    setSelectedColumnForNew(task.status)
    setIsModalOpen(true)
  }

  return (
    <div className="space-y-6">
      {/* Header Bar with Action & Explanatory Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Quadro de Tarefas</h2>
            <Badge
              variant="outline"
              className="bg-indigo-50 text-indigo-700 border-indigo-200 font-medium"
            >
              Kanban
            </Badge>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Eye className="w-3.5 h-3.5 text-slate-400" />
            <span>Regra ativa: {activePersona.visibilityDescription}</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
          {currentUser?.role === 'gestor' && (
            <div className="flex items-center bg-slate-100 p-1 rounded-lg text-xs font-medium text-slate-600">
              <button
                onClick={() => setSectorFilter('all')}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  sectorFilter === 'all'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'hover:text-slate-900'
                }`}
              >
                Todos Setores
              </button>
              <button
                onClick={() => setSectorFilter('Marketing')}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  sectorFilter === 'Marketing'
                    ? 'bg-white text-purple-700 shadow-sm font-semibold'
                    : 'hover:text-slate-900'
                }`}
              >
                Marketing
              </button>
              <button
                onClick={() => setSectorFilter('TI')}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  sectorFilter === 'TI'
                    ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                    : 'hover:text-slate-900'
                }`}
              >
                TI
              </button>
              <button
                onClick={() => setSectorFilter('Gestão')}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  sectorFilter === 'Gestão'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'hover:text-slate-900'
                }`}
              >
                Gestão
              </button>
            </div>
          )}

          <Button
            onClick={() => openNewTaskModal('A Fazer')}
            className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm gap-2 font-semibold text-sm transition-all hover:shadow"
          >
            <Plus className="w-4 h-4" />
            Nova Tarefa
          </Button>
        </div>
      </div>

      {/* 3 Columns Kanban Board */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
        {COLUMNS.map((col) => {
          const colTasks = visibleTasks.filter((t) => t.status === col.status)
          const isOver = dragOverColumn === col.status
          const Icon = col.icon

          return (
            <div
              key={col.status}
              onDragOver={(e) => handleDragOver(e, col.status)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, col.status)}
              className={`flex flex-col rounded-2xl bg-slate-100/70 border transition-all duration-200 min-h-[550px] p-3.5 ${
                isOver
                  ? 'border-indigo-400 bg-indigo-50/50 ring-2 ring-indigo-200'
                  : 'border-slate-200/80 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)]'
              }`}
            >
              {/* Column Header */}
              <div
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border mb-3 shadow-sm ${col.bgHeader}`}
              >
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Icon className={`w-4 h-4 ${col.color}`} />
                  <span>{col.label}</span>
                  <span className="flex items-center justify-center w-5 h-5 rounded-full bg-white/80 text-xs font-semibold text-slate-700 shadow-xs">
                    {colTasks.length}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => openNewTaskModal(col.status)}
                  className="h-7 w-7 text-slate-500 hover:text-indigo-600 hover:bg-white/80 rounded-lg transition-colors"
                  title={`Adicionar tarefa em ${col.label}`}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>

              {/* Column Cards Container */}
              <div className="flex-1 space-y-3 overflow-y-auto max-h-[calc(100vh-280px)] pr-0.5">
                {loading ? (
                  <div className="space-y-3 py-4">
                    <div className="h-28 bg-white/60 rounded-xl animate-pulse" />
                    <div className="h-28 bg-white/60 rounded-xl animate-pulse" />
                  </div>
                ) : colTasks.length > 0 ? (
                  colTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      allUsers={allUsers}
                      onDragStart={handleDragStart}
                      onClick={() => handleEditTask(task)}
                    />
                  ))
                ) : (
                  <div
                    onClick={() => openNewTaskModal(col.status)}
                    className="flex flex-col items-center justify-center py-12 px-4 border-2 border-dashed border-slate-200 rounded-xl text-center text-slate-400 hover:border-indigo-300 hover:text-indigo-600 hover:bg-white/40 cursor-pointer transition-all"
                  >
                    <Plus className="w-6 h-6 mb-1 opacity-50" />
                    <p className="text-xs font-medium">Nenhuma tarefa aqui</p>
                    <span className="text-[11px] text-slate-400">Clique para adicionar</span>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Task Creation & Edit Modal */}
      <TaskModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setTaskToEdit(null)
        }}
        onSuccess={fetchTasks}
        initialStatus={selectedColumnForNew}
        taskToEdit={taskToEdit}
      />
    </div>
  )
}
