import React, { useMemo } from 'react'
import { Inbox, UserX } from 'lucide-react'
import type { TaskRecord, UserRecord } from '@/types'
import {
  CollaboratorTaskSectionBlock,
  sectionForStatus,
  type CollaboratorTaskSection,
} from '@/components/CollaboratorTaskCard'
import { getTaskPriorityWeight } from '@/lib/formatters'

interface UnassignedTasksAreaProps {
  tasks: TaskRecord[]
  /** Paridade com os cartões de colaborador (disponível para exibição de responsáveis) */
  allUsers?: UserRecord[]
  onSelectTask: (task: TaskRecord) => void
  onOpenNewTask: () => void
}

/**
 * Área de tarefas não atribuídas — visível APENAS para o gestor.
 * Reaproveita o padrão visual dos cartões de colaborador (CollaboratorTaskSectionBlock),
 * com destaque em dourado (#D4AF37) para que nenhuma atividade fique esquecida sem dono.
 * As tarefas aqui saem da área no momento em que recebem um responsável (transferência).
 */
export const UnassignedTasksArea: React.FC<UnassignedTasksAreaProps> = ({
  tasks,
  onSelectTask,
  onOpenNewTask,
}) => {
  const unassignedTasks = useMemo(() => {
    const list = tasks.filter(
      (t) => !t.assignee && t.status !== 'Concluído' && t.status !== 'Disponível',
    )
    return [...list].sort((a, b) => {
      const pDelta = getTaskPriorityWeight(a.priority) - getTaskPriorityWeight(b.priority)
      if (pDelta !== 0) return pDelta
      const da = a.deadline ? new Date(a.deadline.replace(' ', 'T')).getTime() : Infinity
      const db = b.deadline ? new Date(b.deadline.replace(' ', 'T')).getTime() : Infinity
      return da - db
    })
  }, [tasks])

  // Agrupa por seção (A Fazer / Em Andamento) igual aos cartões de colaborador,
  // para que cada tarefa apareça na seção correspondente ao seu status atual.
  const sections = useMemo(() => {
    const groups = new Map<CollaboratorTaskSection, TaskRecord[]>()
    unassignedTasks.forEach((t) => {
      const key = sectionForStatus(t.status)
      const arr = groups.get(key) ?? []
      arr.push(t)
      groups.set(key, arr)
    })
    return Array.from(groups.entries())
  }, [unassignedTasks])

  const overdueCount = unassignedTasks.filter((t) => {
    if (!t.deadline) return false
    const d = new Date(t.deadline.replace(' ', 'T')).getTime()
    return !isNaN(d) && d < Date.now()
  }).length

  if (unassignedTasks.length === 0) {
    return null
  }

  return (
    <div className="rounded-2xl bg-[#161922] border border-[#D4AF37]/30 p-4 shadow-sm space-y-3">
      {/* Cabeçalho: mesmo padrão do resumo dos cartões de colaborador */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center">
            <UserX className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
              Tarefas Sem Responsável
              <span className="w-5 h-5 rounded-full bg-[#D4AF37] text-[#0B0C11] text-[11px] font-black flex items-center justify-center">
                {unassignedTasks.length}
              </span>
            </p>
            <p className="text-[11px] text-[#64748B]">
              Nenhuma atividade fica esquecida sem dono — atribua um responsável para retirá-la
              daqui.
              {overdueCount > 0 && (
                <span className="text-rose-400 font-semibold"> · {overdueCount} atrasada(s)</span>
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenNewTask}
          className="text-[11px] font-semibold text-[#D4AF37] hover:text-[#D4AF37]/80 flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[#D4AF37]/10 transition-colors"
        >
          <Inbox className="w-3.5 h-3.5" />
          Nova tarefa sem responsável
        </button>
      </div>

      {/* Lista no mesmo formato das seções dos cartões de colaborador.
          onStatusChange/onPriorityChange indefinidos: sem dono, ninguém movimenta até ser
          atribuída (o gestor abre a tarefa e atribui pelo modal). */}
      {sections.map(([section, list]) => (
        <CollaboratorTaskSectionBlock
          key={section}
          section={section}
          tasks={list}
          onSelectTask={onSelectTask}
        />
      ))}
    </div>
  )
}
