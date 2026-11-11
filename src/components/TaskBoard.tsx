import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import type { TaskPriority } from '@/types'
import { getTaskPriorityWeight } from '@/lib/formatters'
import { taskService, pendingTaskService } from '@/services/dataService'
import { useAuth } from '@/context/AuthContext'
import { useRealtime } from '@/hooks/use-realtime'
import { TaskCard } from '@/components/TaskCard'
import { TaskModal } from '@/components/TaskModal'
import { TaskCompletionModal } from '@/components/TaskCompletionModal'
import { TaskPostponeModal } from '@/components/TaskPostponeModal'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Plus,
  CheckCircle,
  Clock,
  CircleDot,
  Filter,
  ShieldCheck,
  Eye,
  Layers,
  Inbox,
  Users,
  KanbanSquare,
  CheckCheck,
  ShieldAlert,
  List,
  CalendarDays,
} from 'lucide-react'
import { TaskCalendarView } from '@/components/TaskCalendarView'
import { UserAvatar } from '@/components/UserAvatar'
import { TASK_PRIORITY_STYLES } from '@/lib/formatters'
import type { UserRecord } from '@/types'
import { TASK_PRIORITIES } from '@/types'
import { toast } from '@/hooks/use-toast'
import type { TaskRecord, TaskStatus, PendingTaskRecord } from '@/types'
import { CollaboratorCardView } from '@/components/CollaboratorCardView'
import { AvailableTasksView } from '@/components/AvailableTasksView'
import { UnassignedTasksArea } from '@/components/UnassignedTasksArea'
import { UnassignedTasksAlert } from '@/components/UnassignedTasksAlert'
import { PendingTasksManagerView } from '@/components/PendingTasksManagerView'
import { SuspiciousTasksReviewView } from '@/components/SuspiciousTasksReviewView'

const COLUMNS: { status: TaskStatus; label: string; icon: any; color: string; bgHeader: string }[] =
  [
    {
      status: 'A Fazer',
      label: 'A Fazer',
      icon: CircleDot,
      color: 'text-[#CBD5E1]',
      bgHeader: 'bg-[#0F111A] text-[#CBD5E1] border-white/10',
    },
    {
      status: 'Em Andamento',
      label: 'Em Andamento',
      icon: Clock,
      color: 'text-[#D4AF37]',
      bgHeader: 'bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/25',
    },
    {
      status: 'Em Revisão',
      label: 'Em Revisão (Gestor)',
      icon: CheckCheck,
      color: 'text-violet-400',
      bgHeader: 'bg-violet-500/10 text-violet-300 border-violet-500/25',
    },
    {
      status: 'Concluído',
      label: 'Concluído',
      icon: CheckCircle,
      color: 'text-emerald-400',
      bgHeader: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25',
    },
  ]

interface TaskBoardProps {
  onRegisterOpenTask?: (opener: (taskId: string) => void) => void
}

export const TaskBoard: React.FC<TaskBoardProps> = ({ onRegisterOpenTask }) => {
  const {
    currentUser,
    allUsers,
    allSectors,
    getUserSectors,
    canViewSector,
    canViewItem,
    setTaskNavigationHandler,
  } = useAuth()
  const [tasks, setTasks] = useState<TaskRecord[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false)
  const [selectedColumnForNew, setSelectedColumnForNew] = useState<TaskStatus>('A Fazer')
  const [initialAssigneeForNew, setInitialAssigneeForNew] = useState<string | undefined>(undefined)
  const [taskToEdit, setTaskToEdit] = useState<TaskRecord | null>(null)
  const [taskToDuplicate, setTaskToDuplicate] = useState<TaskRecord | null>(null)
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null)
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null)
  const [taskToComplete, setTaskToComplete] = useState<TaskRecord | null>(null)
  const [isCompletionModalOpen, setIsCompletionModalOpen] = useState<boolean>(false)
  const [taskToPostpone, setTaskToPostpone] = useState<TaskRecord | null>(null)
  const [isPostponeModalOpen, setIsPostponeModalOpen] = useState<boolean>(false)
  const [sectorFilter, setSectorFilter] = useState<string>('all')

  // Ref da área "Tarefas Sem Responsável" — o alerta de topo rola até ela ao clicar
  const unassignedAreaRef = useRef<HTMLDivElement | null>(null)
  // [ref, viewMode] do destino do clique no alerta: leva à área mesmo se estiver em outra sub-aba
  const [highlightUnassigned, setHighlightUnassigned] = useState(false)

  // Clique no alerta: leva à sub-aba correta e rola até a área "Tarefas Sem Responsável".
  // A área existe apenas na sub-aba Quadro (isGestor); em outros modos, o quadro é aberto primeiro.
  const goToUnassignedArea = useCallback(() => {
    setActiveSubTab('kanban')
    setViewMode((prev) => prev) // modo de exibição (kanban/calendário) segue o já escolhido
    window.setTimeout(() => {
      unassignedAreaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setHighlightUnassigned(true)
      window.setTimeout(() => setHighlightUnassigned(false), 2500)
    }, 120)
  }, [])

  // Sub-tabs in Task Board: "kanban" | "collaborators" | "available" | "pending_review" | "suspicious_review"
  const [activeSubTab, setActiveSubTab] = useState<
    'kanban' | 'collaborators' | 'available' | 'pending_review' | 'suspicious_review'
  >('kanban')

  // Modo de exibição das tarefas: Lista (cartões de colaboradores) | Kanban | Calendário
  // Estado local de sessão — sem persistência em banco
  const [viewMode, setViewMode] = useState<'list' | 'kanban' | 'calendar'>('kanban')
  // Troca de modo sincroniza a sub-aba correspondente (Lista↔Cartões, Kanban/Calendário↔Quadro)
  const switchViewMode = useCallback((mode: 'list' | 'kanban' | 'calendar') => {
    setViewMode(mode)
    if (mode === 'list') setActiveSubTab('collaborators')
    else setActiveSubTab('kanban') // kanban e calendário vivem sob a sub-aba Quadro Kanban
  }, [])
  // Se o usuário muda de sub-aba manualmente, o modo acompanha
  const switchSubTab = useCallback(
    (tab: 'kanban' | 'collaborators' | 'available' | 'pending_review' | 'suspicious_review') => {
      setActiveSubTab(tab)
      if (tab === 'collaborators') setViewMode('list')
      else if (tab === 'kanban') setViewMode(viewMode === 'calendar' ? 'calendar' : 'kanban')
      else setViewMode('kanban')
    },
    [viewMode],
  )

  const [pendingTasks, setPendingTasks] = useState<PendingTaskRecord[]>([])

  const isGestor = currentUser?.role === 'gestor'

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

  const fetchPendingTasks = useCallback(async () => {
    try {
      const records = await pendingTaskService.getAll()
      setPendingTasks(records)
    } catch (err) {
      console.error('Failed to load pending tasks:', err)
    }
  }, [])

  useEffect(() => {
    fetchTasks()
    fetchPendingTasks()
  }, [fetchTasks, fetchPendingTasks, currentUser?.id, currentUser?.sector, currentUser?.role])

  // Opener helper for tasks
  const openSpecificTask = useCallback(
    async (taskId: string) => {
      try {
        let found = tasks.find((t) => t.id === taskId)
        if (!found) {
          found = await taskService.getById(taskId)
        }
        if (found) {
          setTaskToEdit(found)
          setInitialAssigneeForNew(undefined)
          setSelectedColumnForNew(found.status)
          setIsModalOpen(true)
        } else {
          toast({
            title: 'Tarefa não encontrada',
            description: `Não foi possível carregar a tarefa ID ${taskId}`,
            variant: 'destructive',
          })
        }
      } catch (err: any) {
        console.error('Erro ao abrir tarefa por ID:', err)
        toast({
          title: 'Erro ao abrir tarefa',
          description: err?.message || 'Falha ao buscar detalhes da tarefa.',
          variant: 'destructive',
        })
      }
    },
    [tasks],
  )

  // Register with parent if passed
  useEffect(() => {
    if (onRegisterOpenTask) {
      onRegisterOpenTask(openSpecificTask)
    }
  }, [onRegisterOpenTask, openSpecificTask])

  // Handler para duplicar tarefa
  const handleDuplicateTask = useCallback((task: TaskRecord) => {
    setTaskToEdit(null)
    setTaskToDuplicate(task)
    setSelectedColumnForNew('A Fazer')
    setInitialAssigneeForNew(task.assignee)
    setIsModalOpen(true)
  }, [])

  // Expor globalmente para o TaskModal poder acionar quando fechar o modal de edição
  useEffect(() => {
    ;(window as any).__openDuplicateTask = handleDuplicateTask
    return () => {
      delete (window as any).__openDuplicateTask
    }
  }, [handleDuplicateTask])

  // Register openTaskById navigation handler with AuthContext
  useEffect(() => {
    setTaskNavigationHandler(openSpecificTask)
    return () => {
      setTaskNavigationHandler(null)
    }
  }, [openSpecificTask, setTaskNavigationHandler])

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

  useRealtime<PendingTaskRecord>('pending_tasks', (event) => {
    if (event.action === 'create') {
      setPendingTasks((prev) => {
        if (prev.some((p) => p.id === event.record.id)) return prev
        return [event.record, ...prev]
      })
    } else if (event.action === 'update') {
      setPendingTasks((prev) =>
        prev.map((p) => (p.id === event.record.id ? { ...p, ...event.record } : p)),
      )
    } else if (event.action === 'delete') {
      setPendingTasks((prev) => prev.filter((p) => p.id !== event.record.id))
    }
  })

  // Setores unificados: allSectors da coleção + setores dinâmicos encontrados nas tarefas (ex: "Cursos")
  const availableSectors = useMemo(() => {
    const map = new Map<string, string>() // normalized -> display
    // Setores pré-cadastrados
    allSectors.forEach((sec) => {
      const name = (sec.name || '').trim()
      if (name) {
        map.set(name.toLowerCase(), name)
      }
    })
    // Setores presentes nas tarefas cadastradas
    tasks.forEach((t) => {
      const name = (t.sector || '').trim()
      if (name && !map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), name)
      }
    })
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [allSectors, tasks])

  // Count available tasks
  const availableTasksCount = tasks.filter(
    (t) => t.status === 'Disponível' || (!t.assignee && t.status !== 'Concluído'),
  ).length

  // Contagem de tarefas pendentes em análise para exibir o badge chamativo
  const myPendingTasksCount = pendingTasks.filter((p) => {
    if (p.status !== 'em_analise') return false
    if (isGestor) return true
    return p.created_by === currentUser?.id
  }).length

  // Tarefas suspeitas sinalizadas pela IA anti-inchaço
  const suspiciousTasksCount = tasks.filter(
    (t) =>
      t.is_suspicious === true ||
      t.manager_review_status === 'questionado' ||
      (t.status === 'Concluído' &&
        Array.isArray(t.suspicion_flags) &&
        t.suspicion_flags.length > 0),
  ).length

  // Setores do usuário logado (gestor vê todos; colaborador vê a lista de seus múltiplos setores)
  const mySectors = useMemo(() => getUserSectors(currentUser), [currentUser, getUserSectors])
  const mySectorsNorm = useMemo(() => mySectors.map((s) => s.trim().toLowerCase()), [mySectors])

  // Contagem de tarefas sem responsável visíveis para o usuário (mesmas regras do quadro, sem alterá-las)
  const unassignedVisibleTasks = useMemo(
    () =>
      tasks.filter((t) => {
        if (t.assignee) return false
        if (t.status === 'Concluído' || t.status === 'Disponível') return false
        if (isGestor) return true
        if (!currentUser) return false
        const taskSectorNorm = (t.sector || '').trim().toLowerCase()
        const isMyTask = t.assignee === currentUser.id || t.created_by === currentUser.id
        if (isMyTask) return true
        const matchesUserSector = mySectorsNorm.includes(taskSectorNorm)
        const isGeneralOrUnassigned =
          !taskSectorNorm || taskSectorNorm === 'todos' || taskSectorNorm === 'geral' || !t.assignee
        return matchesUserSector || isGeneralOrUnassigned
      }),
    [tasks, isGestor, currentUser, mySectorsNorm],
  )

  // Filter for kanban columns (exclude unassigned 'Disponível' from regular Kanban to keep it dedicated)
  // Regra de exibição e normalização universal:
  // - Gestor: vê tudo; se houver filtro ativo de setor, compara com trim().toLowerCase()
  // - Colaborador: pode filtrar entre os seus setores (ou 'all' para todos os seus setores).
  //   isMyTask (assignee === currentUser.id || created_by === currentUser.id) sempre vê;
  //   além disso vê tarefas cujos setores pertençam à lista dos seus setores (ou gerais/não atribuídas).
  const kanbanTasks = tasks.filter((t) => {
    if (t.status === 'Disponível') return false
    if (!currentUser) return true

    const taskSectorNorm = (t.sector || '').trim().toLowerCase()

    // Filtro ativo selecionado no topo do quadro
    if (sectorFilter !== 'all') {
      const selectedNorm = sectorFilter.trim().toLowerCase()
      if (taskSectorNorm !== selectedNorm) return false
    }

    if (isGestor) {
      return true
    }

    // Regra do Colaborador:
    const isMyTask = t.assignee === currentUser.id || t.created_by === currentUser.id
    if (isMyTask) return true

    const matchesUserSector = mySectorsNorm.includes(taskSectorNorm)
    const isGeneralOrUnassigned =
      !taskSectorNorm || taskSectorNorm === 'todos' || taskSectorNorm === 'geral' || !t.assignee

    return matchesUserSector || isGeneralOrUnassigned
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

    // Se não for gestor nem o assignee da tarefa, não pode arrastar/mover
    if (!isGestor && taskToMove.assignee !== currentUser?.id) {
      toast({
        title: 'Ação não permitida',
        description: 'Você só pode movimentar suas próprias tarefas.',
        variant: 'destructive',
      })
      setDraggedTaskId(null)
      return
    }

    // REGRA 1 & 2: Se o destino for "Concluído", não basta marcar ou arrastar!
    // Exigir a descrição obrigatória do que foi feito e resultado obtido via modal
    if (targetStatus === 'Concluído') {
      setDraggedTaskId(null)
      setTaskToComplete(taskToMove)
      setIsCompletionModalOpen(true)
      return
    }

    // Optimistic UI update
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: targetStatus } : t)))

    try {
      if (targetStatus === 'Em Revisão') {
        await taskService.submitForReview(taskId)
      } else {
        await taskService.update(taskId, { status: targetStatus })
      }
      toast({
        title: 'Tarefa movida',
        description: `"${taskToMove.title}" agora está em "${targetStatus}".`,
      })
    } catch (err: any) {
      console.error('Failed to update task status:', err)
      // Revert if error
      fetchTasks()
      toast({
        title: 'Erro ao mover tarefa',
        description: err?.message || 'Não foi possível persistir a nova coluna.',
        variant: 'destructive',
      })
    } finally {
      setDraggedTaskId(null)
    }
  }

  const openNewTaskModal = (status: TaskStatus = 'A Fazer', assigneeId?: string) => {
    setTaskToEdit(null)
    setTaskToDuplicate(null)
    setSelectedColumnForNew(status)
    setInitialAssigneeForNew(assigneeId)
    setIsModalOpen(true)
  }

  // Mudança de status reaproveitada: cartões de colaboradores e Kanban seguem a mesma regra
  // (conclusão exige o modal; persistência via taskService + realtime)
  const handleStatusChangeRequest = async (
    task: TaskRecord,
    nextStatus: 'A Fazer' | 'Em Andamento',
  ) => {
    if (task.status === nextStatus) return
    if (!isGestor && task.assignee !== currentUser?.id) {
      toast({
        title: 'Ação não permitida',
        description: 'Você só pode movimentar suas próprias tarefas.',
        variant: 'destructive',
      })
      return
    }
    // Optimistic UI update (Kanban e cartões atualizam na hora, sem refresh)
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)))
    try {
      await taskService.update(task.id, { status: nextStatus })
      toast({
        title: 'Tarefa movida',
        description: `"${task.title}" agora está em "${nextStatus}".`,
      })
    } catch (err: any) {
      console.error('Failed to update task status:', err)
      fetchTasks()
      toast({
        title: 'Erro ao mover tarefa',
        description: err?.message || 'Não foi possível persistir a nova coluna.',
        variant: 'destructive',
      })
    }
  }

  // Ordenação dentro da coluna: prioridade (Urgente → Baixa) e, em empate, prazo mais próximo.
  // Reordena apenas a lista renderizada — não interfere no drag-and-drop (que muda status/coluna).
  const sortByPriorityAndDeadline = useCallback((list: TaskRecord[]): TaskRecord[] => {
    return [...list].sort((a, b) => {
      const pDelta = getTaskPriorityWeight(a.priority) - getTaskPriorityWeight(b.priority)
      if (pDelta !== 0) return pDelta
      const da = a.deadline ? new Date(a.deadline.replace(' ', 'T')).getTime() : Infinity
      const db = b.deadline ? new Date(b.deadline.replace(' ', 'T')).getTime() : Infinity
      return da - db
    })
  }, [])

  // Mudança de prioridade pelo cartão do Kanban: atualização otimista + persistência pelo caminho existente
  const handlePriorityChange = async (task: TaskRecord, priority: TaskPriority) => {
    if (task.priority === priority) return
    if (!isGestor && task.assignee !== currentUser?.id) {
      toast({
        title: 'Ação não permitida',
        description: 'Você só pode alterar a prioridade das suas próprias tarefas.',
        variant: 'destructive',
      })
      return
    }
    // Optimistic UI: a tarefa muda de posição na hora (a lista é reordenada por prioridade)
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, priority } : t)))
    try {
      await taskService.update(task.id, { priority })
      toast({
        title: 'Prioridade atualizada',
        description: `"${task.title}" agora tem prioridade ${priority}.`,
      })
    } catch (err: any) {
      console.error('Failed to update task priority:', err)
      fetchTasks()
      toast({
        title: 'Erro ao salvar prioridade',
        description: err?.message || 'Não foi possível salvar a nova prioridade.',
        variant: 'destructive',
      })
    }
  }

  const handleEditTask = (task: TaskRecord) => {
    setTaskToEdit(task)
    setTaskToDuplicate(null)
    setInitialAssigneeForNew(undefined)
    setSelectedColumnForNew(task.status)
    setIsModalOpen(true)
  }

  return (
    <div className="space-y-6">
      {/* Alerta dourado de tarefas disponíveis para o setor (banner topo, todas as visões) */}
      {unassignedVisibleTasks.length > 0 && (
        <UnassignedTasksAlert
          tasks={tasks}
          currentUser={currentUser}
          mySectors={mySectors}
          isGestor={isGestor}
          onGoToArea={goToUnassignedArea}
        />
      )}

      {/* Header Bar with Action & Explanatory Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#161922] p-3 sm:p-4 rounded-xl border border-white/10 shadow-sm">
        <div className="flex items-center gap-2 text-xs text-[#CBD5E1]">
          <Eye className="w-3.5 h-3.5 text-[#CBD5E1] shrink-0" />
          <span>
            Regra ativa:{' '}
            <strong className="text-[#F8FAFC]">
              {isGestor
                ? 'Visão Global Completa (Gestor)'
                : mySectors.length > 1
                  ? `Visão Restrita aos Setores: ${mySectors.join(', ')}`
                  : `Visão Restrita ao Setor ${mySectors[0] || currentUser?.sector || 'Geral'}`}
            </strong>
          </span>
        </div>

        {/* Alternador de visão: Lista | Kanban | Calendário (Lista = Cartões dos Colaboradores; Kanban = Quadro) */}
        <div className="flex items-center bg-[#0F111A] p-1 rounded-xl text-xs font-medium text-[#CBD5E1] border border-white/10 gap-1 shrink-0">
          <button
            onClick={() => switchViewMode('list')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              viewMode === 'list'
                ? 'bg-[#1B1F2A] text-[#D4AF37] shadow-xs font-bold'
                : 'hover:text-[#F8FAFC]'
            }`}
            title="Lista de tarefas por colaborador"
          >
            <List className="w-3.5 h-3.5" />
            <span>Lista</span>
          </button>
          <button
            onClick={() => switchViewMode('kanban')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              viewMode === 'kanban'
                ? 'bg-[#1B1F2A] text-[#D4AF37] shadow-xs font-bold'
                : 'hover:text-[#F8FAFC]'
            }`}
            title="Quadro Kanban por status"
          >
            <KanbanSquare className="w-3.5 h-3.5" />
            <span>Kanban</span>
          </button>
          <button
            onClick={() => switchViewMode('calendar')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              viewMode === 'calendar'
                ? 'bg-[#1B1F2A] text-[#D4AF37] shadow-xs font-bold'
                : 'hover:text-[#F8FAFC]'
            }`}
            title="Calendário mensal de prazos"
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Calendário</span>
          </button>
        </div>

        {/* View Switcher Tabs: Kanban | Cartões Colaboradores | Tarefas Disponíveis */}
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <div className="flex items-center bg-[#0F111A] p-1 rounded-xl text-xs font-medium text-[#CBD5E1] border border-white/10 gap-1">
            <button
              onClick={() => switchSubTab('kanban')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                activeSubTab === 'kanban'
                  ? 'bg-[#1B1F2A] text-[#F8FAFC] shadow-xs font-bold'
                  : 'hover:text-[#F8FAFC]'
              }`}
            >
              <KanbanSquare className="w-3.5 h-3.5" />
              <span>Quadro Kanban</span>
            </button>

            <button
              onClick={() => switchSubTab('collaborators')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                activeSubTab === 'collaborators'
                  ? 'bg-[#1B1F2A] text-[#F8FAFC] shadow-xs font-bold'
                  : 'hover:text-[#F8FAFC]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Cartões dos Colaboradores</span>
            </button>

            <button
              onClick={() => switchSubTab('available')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all relative ${
                activeSubTab === 'available'
                  ? 'bg-[#1B1F2A] text-sky-400 shadow-xs font-bold'
                  : 'hover:text-[#F8FAFC]'
              }`}
            >
              <Inbox className="w-3.5 h-3.5" />
              <span>Tarefas Disponíveis</span>
              {availableTasksCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-sky-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {availableTasksCount}
                </span>
              )}
            </button>

            <button
              onClick={() => switchSubTab('pending_review')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all relative ${
                activeSubTab === 'pending_review'
                  ? 'bg-[#1B1F2A] text-amber-400 shadow-xs font-bold'
                  : 'hover:text-[#F8FAFC]'
              }`}
              title={
                isGestor
                  ? 'Tarefas pendentes de liberação do gestor'
                  : 'Acompanhar tarefas enviadas para análise'
              }
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
              <span>{isGestor ? 'Liberações Pendentes' : 'Em Análise'}</span>
              {myPendingTasksCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[9px] font-black flex items-center justify-center animate-pulse">
                  {myPendingTasksCount}
                </span>
              )}
            </button>

            {/* Sub-tab 5: Auditoria Anti-Inchaço (Tarefas Suspeitas) - Exclusivo para Gestor */}
            {isGestor && (
              <button
                type="button"
                onClick={() => switchSubTab('suspicious_review')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all relative ${
                  activeSubTab === 'suspicious_review'
                    ? 'bg-[#1B1F2A] text-amber-400 shadow-xs font-bold'
                    : 'hover:text-[#F8FAFC]'
                }`}
                title="Auditoria de tarefas suspeitas de fragmentação e pontuação"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                <span>Auditoria Anti-Inchaço</span>
                {suspiciousTasksCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center animate-pulse">
                    {suspiciousTasksCount}
                  </span>
                )}
              </button>
            )}
          </div>

          <Button
            onClick={() => openNewTaskModal('A Fazer')}
            className="shimmer-sheen bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] shadow-xs gap-2 font-semibold text-xs transition-all hover:shadow h-9 shrink-0 min-w-fit whitespace-nowrap"
            title="Criar nova tarefa (+ Nova Tarefa)"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="shrink-0 whitespace-nowrap">Nova Tarefa</span>
          </Button>
        </div>
      </div>

      {/* Barra de Filtro de Setores: Gestor vê todos os setores cadastrados; Colaborador com múltiplos setores pode filtrar por qualquer um dos seus ou por todos — compartilhada entre o Kanban e o Calendário */}
      {activeSubTab === 'kanban' && (isGestor || mySectors.length > 1) && (
        <div className="flex items-center justify-between bg-[#161922] px-4 py-2.5 rounded-xl border border-white/10 text-xs flex-wrap gap-2">
          <span className="font-semibold text-[#CBD5E1] flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-[#CBD5E1]" />
            {isGestor ? 'Filtrar por Setor:' : 'Filtrar por seus Setores:'}
          </span>
          <div className="flex items-center gap-1 flex-wrap">
            <button
              onClick={() => setSectorFilter('all')}
              className={`px-2.5 py-1 rounded-md transition-all text-xs ${
                sectorFilter === 'all'
                  ? 'bg-[#1B1F2A] text-[#D4AF37] border border-[#D4AF37]/30 font-semibold'
                  : 'bg-[#0F111A] text-[#CBD5E1] border border-white/10 hover:text-[#F8FAFC]'
              }`}
            >
              {isGestor ? 'Todos' : 'Todos os meus setores'}
            </button>
            {(isGestor ? availableSectors : mySectors).map((secName) => (
              <button
                key={secName}
                onClick={() => setSectorFilter(secName)}
                className={`px-2.5 py-1 rounded-md transition-all text-xs ${
                  sectorFilter.trim().toLowerCase() === secName.trim().toLowerCase()
                    ? 'bg-[#1B1F2A] text-[#D4AF37] border border-[#D4AF37]/30 font-semibold'
                    : 'bg-[#0F111A] text-[#CBD5E1] border border-white/10 hover:text-[#F8FAFC]'
                }`}
              >
                {secName}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* VIEW 1: KANBAN BOARD */}
      {activeSubTab === 'kanban' && viewMode !== 'calendar' && (
        <div className="space-y-4">
          {/* Área de tarefas sem responsável — visível apenas ao gestor, acima das colunas.
              O alerta dourado do topo rola até aqui (ref + destaque temporário). */}
          {isGestor && (
            <div
              ref={unassignedAreaRef}
              className={`rounded-2xl transition-shadow duration-500 ${
                highlightUnassigned
                  ? 'ring-4 ring-[#D4AF37]/50 shadow-[0_0_0_6px_rgba(212,175,55,0.15)]'
                  : ''
              }`}
            >
              <UnassignedTasksArea
                tasks={tasks}
                allUsers={allUsers}
                onSelectTask={handleEditTask}
                onOpenNewTask={() => openNewTaskModal('A Fazer', '__none__')}
              />
            </div>
          )}

          {/* 4 Columns Kanban Board: A Fazer, Em Andamento, Em Revisão, Concluído */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
            {COLUMNS.map((col) => {
              const colTasks = sortByPriorityAndDeadline(
                kanbanTasks.filter((t) => t.status === col.status),
              )
              const isOver = dragOverColumn === col.status
              const Icon = col.icon

              return (
                <div
                  key={col.status}
                  onDragOver={(e) => handleDragOver(e, col.status)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDrop(e, col.status)}
                  className={`flex flex-col rounded-xl bg-[#161922] border transition-all duration-200 min-h-[550px] p-3.5 ${
                    isOver
                      ? 'border-[#D4AF37]/60 bg-[#1B1F2A] ring-2 ring-[#D4AF37]/30'
                      : 'border-white/10 shadow-xs'
                  }`}
                >
                  {/* Column Header */}
                  <div
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border mb-3 shadow-xs ${col.bgHeader}`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs truncate">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${col.color}`} />
                      <span className="truncate">{col.label}</span>
                      <span className="flex items-center justify-center w-5 h-5 rounded-full bg-[#0F111A] text-[11px] font-semibold text-[#F8FAFC] shadow-2xs shrink-0">
                        {colTasks.length}
                      </span>
                    </div>
                    {isGestor && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openNewTaskModal(col.status)}
                        className="h-6 w-6 text-[#CBD5E1] hover:text-[#D4AF37] hover:bg-[#1B1F2A] rounded-lg transition-colors shrink-0"
                        title={`Adicionar tarefa em ${col.label}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>

                  {/* Column Cards Container - flexível com scroll interno correto */}
                  <div className="flex-1 min-h-[300px] max-h-[calc(100vh-220px)] space-y-3 overflow-y-auto pr-0.5 custom-scrollbar pb-6">
                    {loading ? (
                      <div className="space-y-3 py-4">
                        <div className="h-28 bg-[#0F111A] rounded-xl animate-pulse" />
                        <div className="h-28 bg-[#0F111A] rounded-xl animate-pulse" />
                      </div>
                    ) : colTasks.length > 0 ? (
                      colTasks.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          allUsers={allUsers}
                          onDragStart={handleDragStart}
                          onClick={() => handleEditTask(task)}
                          onComplete={() => {
                            setTaskToComplete(task)
                            setIsCompletionModalOpen(true)
                          }}
                          onPostpone={(t) => {
                            setTaskToPostpone(t)
                            setIsPostponeModalOpen(true)
                          }}
                          onDuplicate={handleDuplicateTask}
                          onPriorityChange={handlePriorityChange}
                          canEditPriority={isGestor || task.assignee === currentUser?.id}
                        />
                      ))
                    ) : (
                      <div
                        onClick={() => openNewTaskModal(col.status)}
                        className="flex flex-col items-center justify-center py-12 px-4 border-2 border-dashed border-white/10 rounded-xl text-center text-[#CBD5E1] hover:border-[#D4AF37]/50 hover:text-[#D4AF37] hover:bg-[#0F111A]/60 cursor-pointer transition-all"
                      >
                        <Plus className="w-5 h-5 mb-1 opacity-50" />
                        <p className="text-xs font-medium">Nenhuma tarefa aqui</p>
                        <span className="text-[11px] text-[#64748B]">Clique para adicionar</span>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* VIEW 1.5: CALENDÁRIO MENSAL DE PRAZOS — mesmas tasks do kanbanTasks (realtime + regras de visibilidade + filtro de setor), leitura organizada de outra forma */}
      {activeSubTab === 'kanban' && viewMode === 'calendar' && (
        <TaskCalendarView
          tasks={kanbanTasks}
          allUsers={allUsers}
          isGestor={isGestor}
          currentUser={currentUser}
          getUserSectors={getUserSectors}
          onSelectTask={handleEditTask}
        />
      )}

      {/* VIEW 2: CARTÕES DE COLABORADORES & LANÇAMENTO DIRETO */}
      {activeSubTab === 'collaborators' && (
        <CollaboratorCardView
          collaborators={allUsers.filter((u) => u.role === 'colaborador' || isGestor)}
          tasks={tasks}
          onOpenNewTaskForCollaborator={(userId) => {
            openNewTaskModal('A Fazer', userId)
          }}
          onSelectTask={handleEditTask}
          onStatusChange={handleStatusChangeRequest}
          onPriorityChange={handlePriorityChange}
          isGestor={isGestor}
        />
      )}

      {/* VIEW 3: ÁREA DE TAREFAS DISPONÍVEIS */}
      {activeSubTab === 'available' && (
        <AvailableTasksView
          tasks={tasks}
          onTaskClaimed={fetchTasks}
          onSelectTask={handleEditTask}
          onOpenNewTaskModal={() => openNewTaskModal('Disponível', '__none__')}
        />
      )}

      {/* VIEW 4: TAREFAS PENDENTES DE LIBERAÇÃO PELO RADAR */}
      {activeSubTab === 'pending_review' && (
        <PendingTasksManagerView
          pendingTasks={pendingTasks}
          isGestor={Boolean(isGestor)}
          currentUserId={currentUser?.id}
          onRefresh={() => {
            fetchTasks()
            fetchPendingTasks()
          }}
        />
      )}

      {/* VIEW 5: AUDITORIA DE TAREFAS SUSPEITAS E PONTUAÇÃO DE COMPLEXIDADE (Apenas Gestor) */}
      {isGestor && activeSubTab === 'suspicious_review' && (
        <SuspiciousTasksReviewView
          tasks={tasks}
          isGestor={Boolean(isGestor)}
          onTaskUpdated={() => {
            fetchTasks()
          }}
          onOpenTaskDetails={(task) => {
            handleEditTask(task)
          }}
        />
      )}

      {/* Task Creation & Edit Modal */}
      <TaskModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setTaskToEdit(null)
          setTaskToDuplicate(null)
        }}
        onSuccess={() => {
          fetchTasks()
          fetchPendingTasks()
          setTaskToDuplicate(null)
        }}
        initialStatus={selectedColumnForNew}
        initialAssigneeId={initialAssigneeForNew}
        taskToEdit={taskToEdit}
        duplicateFromTask={taskToDuplicate}
      />

      {/* Modal de Conclusão Obrigatória com Avaliação do Agente de IA */}
      <TaskCompletionModal
        isOpen={isCompletionModalOpen}
        onClose={() => {
          setIsCompletionModalOpen(false)
          setTaskToComplete(null)
        }}
        task={taskToComplete}
        onSuccess={() => {
          fetchTasks()
          fetchPendingTasks()
          setIsCompletionModalOpen(false)
          setTaskToComplete(null)
        }}
      />

      {/* Modal de Adiamento de Tarefa com Justificativa e Novo Prazo */}
      <TaskPostponeModal
        isOpen={isPostponeModalOpen}
        onClose={() => {
          setIsPostponeModalOpen(false)
          setTaskToPostpone(null)
        }}
        task={taskToPostpone}
        onSuccess={() => {
          fetchTasks()
          setIsPostponeModalOpen(false)
          setTaskToPostpone(null)
        }}
      />
    </div>
  )
}
