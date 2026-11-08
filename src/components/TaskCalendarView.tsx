import React, { useMemo, useState } from 'react'
import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Flag,
  User as UserIcon,
  Users,
} from 'lucide-react'
import { ptBR } from 'date-fns/locale'
import {
  format,
  isToday as isDateToday,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addMonths,
  addDays,
  isSameMonth,
  isSameDay,
} from 'date-fns'
import type { TaskRecord, TaskPriority, UserRecord } from '@/types'
import { TASK_PRIORITIES } from '@/types'
import { getTaskPriorityStyle, getInitials, getAvatarColor } from '@/lib/formatters'
import { cn } from '@/lib/utils'

/** Prazo vencido e não concluída — mesmo critério dos filtros existentes (Atrasadas) */
export function isTaskOverdueSimple(t: TaskRecord, nowTime: number): boolean {
  if (t.status === 'Concluído') return false
  const dl = t.deadline ? new Date(t.deadline.replace(' ', 'T')).getTime() : NaN
  return !isNaN(dl) && dl < nowTime
}

/** Dia (yyyy-MM-dd) do prazo, ou null se a tarefa não tiver prazo */
function taskDayKey(t: TaskRecord): string | null {
  if (!t.deadline) return null
  try {
    const d = new Date(t.deadline.replace(' ', 'T'))
    if (isNaN(d.getTime())) return null
    return format(d, 'yyyy-MM-dd')
  } catch {
    return null
  }
}

export interface TaskCalendarViewProps {
  /** Mesmas tarefas do estado compartilhado (realtime) — nunca uma lista paralela */
  tasks: TaskRecord[]
  /** Usuários visíveis segundo as regras de visibilidade já existentes */
  allUsers: UserRecord[]
  isGestor: boolean
  currentUser?: UserRecord | null
  getUserSectors?: (user?: UserRecord | null) => string[]
  /** Reaproveita o handler existente: abre o mesmo TaskModal de sempre */
  onSelectTask: (task: TaskRecord) => void
}

/**
 * Visão de calendário mensal do quadro de tarefas.
 * Cada tarefa aparece no dia do seu prazo (deadline), com título, responsável
 * e etiqueta de prioridade. Vencidas e não concluídas ficam destacadas.
 * Só leitura/organização — nenhum dado novo, nenhuma duplicação.
 */
export const TaskCalendarView: React.FC<TaskCalendarViewProps> = ({
  tasks,
  allUsers,
  isGestor,
  currentUser,
  getUserSectors,
  onSelectTask,
}) => {
  const [cursorMonth, setCursorMonth] = useState<Date>(startOfMonth(new Date()))
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all')
  const [priorityFilter, setPriorityFilter] = useState<string>('all')

  // Responsáveis disponíveis no dropdown: gestor vê todos os usuários;
  // colaborador vê só colegas do seu(s) setor(es) — mesma regra de visibilidade do quadro
  const availableAssignees = useMemo(() => {
    if (isGestor) return allUsers
    const mySectors = (getUserSectors?.(currentUser) || []).map((s) => s.trim().toLowerCase())
    return allUsers.filter((u) => {
      if (u.id === currentUser?.id) return true
      const otherSectors = (getUserSectors?.(u) || []).map((s) => s.trim().toLowerCase())
      return mySectors.some((s) => otherSectors.includes(s))
    })
  }, [allUsers, isGestor, currentUser, getUserSectors])

  // Tarefas com prazo (aparecem na grade) e sem prazo (listadas à parte)
  const visibleTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (t.status === 'Disponível') return false
      if (!taskDayKey(t)) return false
      if (assigneeFilter !== 'all') {
        if (assigneeFilter === '__none__') {
          if (t.assignee) return false
        } else if ((t.assignee || '__none__') !== assigneeFilter) {
          return false
        }
      }
      if (priorityFilter !== 'all' && (t.priority || 'Média') !== priorityFilter) {
        return false
      }
      return true
    })
  }, [tasks, assigneeFilter, priorityFilter])

  const noDeadlineTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (t.status === 'Disponível' || taskDayKey(t)) return false
      if (assigneeFilter !== 'all') {
        if (assigneeFilter === '__none__') {
          if (t.assignee) return false
        } else if ((t.assignee || '__none__') !== assigneeFilter) {
          return false
        }
      }
      if (priorityFilter !== 'all' && (t.priority || 'Média') !== priorityFilter) {
        return false
      }
      return true
    })
  }, [tasks, assigneeFilter, priorityFilter])

  // Agrupa por dia (yyyy-MM-dd) do prazo
  const byDay = useMemo(() => {
    const map = new Map<string, TaskRecord[]>()
    visibleTasks.forEach((t) => {
      const key = taskDayKey(t)
      if (!key) return
      const arr = map.get(key)
      if (arr) arr.push(t)
      else map.set(key, [t])
    })
    // Dentro do dia: prioridade (Urgente → Baixa) e, em empate, prazo mais cedo no dia
    map.forEach((arr) => {
      arr.sort((a, b) => {
        const pRank: Record<string, number> = { Urgente: 0, Alta: 1, Média: 2, Baixa: 3 }
        const pd = (pRank[a.priority || 'Média'] ?? 2) - (pRank[b.priority || 'Média'] ?? 2)
        if (pd !== 0) return pd
        const da = a.deadline ? new Date(a.deadline.replace(' ', 'T')).getTime() : 0
        const db = b.deadline ? new Date(b.deadline.replace(' ', 'T')).getTime() : 0
        return da - db
      })
    })
    return map
  }, [visibleTasks])

  // Grade do mês: semanas começando no domingo
  const gridDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorMonth), { weekStartsOn: 0 })
    const end = endOfWeek(endOfMonth(cursorMonth), { weekStartsOn: 0 })
    const days: Date[] = []
    let d = start
    while (d <= end) {
      days.push(d)
      d = addDays(d, 1)
    }
    return days
  }, [cursorMonth])

  return (
    <div className="space-y-4">
      {/* Barra do calendário: navegação de mês + filtros por responsável e prioridade */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#161922] px-4 py-3 rounded-xl border border-white/10 shadow-xs flex-wrap">
        {/* Navegação de mês */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCursorMonth((m) => addMonths(m, -1))}
            className="w-8 h-8 rounded-lg bg-[#0F111A] border border-white/10 text-[#CBD5E1] hover:text-[#D4AF37] hover:border-[#D4AF37]/40 flex items-center justify-center transition-all"
            title="Mês anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold text-[#F8FAFC] min-w-[150px] text-center capitalize">
            {format(cursorMonth, "MMMM 'de' yyyy", { locale: ptBR })}
          </span>
          <button
            type="button"
            onClick={() => setCursorMonth((m) => addMonths(m, 1))}
            className="w-8 h-8 rounded-lg bg-[#0F111A] border border-white/10 text-[#CBD5E1] hover:text-[#D4AF37] hover:border-[#D4AF37]/40 flex items-center justify-center transition-all"
            title="Próximo mês"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursorMonth(startOfMonth(new Date()))}
            className="px-2.5 py-1 rounded-md text-xs bg-[#0F111A] border border-white/10 text-[#CBD5E1] hover:text-[#D4AF37] hover:border-[#D4AF37]/40 transition-all"
            title="Voltar para o mês atual"
          >
            Hoje
          </button>
        </div>

        {/* Filtros: responsável + prioridade */}
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="bg-[#0F111A] border border-white/10 rounded-md text-xs px-2 py-1.5 text-[#CBD5E1] hover:border-[#D4AF37]/40 focus:outline-none focus:border-[#D4AF37]/50 transition-colors"
            title="Filtrar por responsável"
          >
            <option value="all">Todos os responsáveis</option>
            <option value="__none__">Sem responsável</option>
            {availableAssignees.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="bg-[#0F111A] border border-white/10 rounded-md text-xs px-2 py-1.5 text-[#CBD5E1] hover:border-[#D4AF37]/40 focus:outline-none focus:border-[#D4AF37]/50 transition-colors"
            title="Filtrar por prioridade"
          >
            <option value="all">Todas as prioridades</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-[#64748B]">
            {visibleTasks.length} tarefa{visibleTasks.length === 1 ? '' : 's'} no mês
          </span>
        </div>
      </div>

      {/* Grade mensal */}
      <div className="rounded-xl bg-[#161922] border border-white/10 shadow-xs overflow-hidden">
        {/* Cabeçalho dos dias da semana */}
        <div className="grid grid-cols-7 border-b border-white/10 bg-[#0F111A]">
          {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
            <div
              key={d}
              className="py-2 text-center text-[10px] font-bold text-[#64748B] uppercase tracking-wide"
            >
              {d}
            </div>
          ))}
        </div>

        {/* Dias */}
        <div className="grid grid-cols-7">
          {gridDays.map((day, idx) => {
            const dayKey = format(day, 'yyyy-MM-dd')
            const dayTasks = byDay.get(dayKey) || []
            const inMonth = isSameMonth(day, cursorMonth)
            const isTodayCell = isDateToday(day)
            return (
              <div
                key={dayKey}
                className={cn(
                  'min-h-[110px] p-1.5 border-b border-r border-white/5 flex flex-col gap-1',
                  !inMonth && 'bg-[#0F111A]/60 opacity-50',
                )}
              >
                <div className="flex items-center justify-between px-0.5 pt-0.5">
                  <span
                    className={cn(
                      'text-[11px] font-bold',
                      isTodayCell
                        ? 'bg-[#D4AF37] text-[#0B0C11] rounded-full w-5 h-5 flex items-center justify-center'
                        : inMonth
                          ? 'text-[#CBD5E1]'
                          : 'text-[#475569]',
                    )}
                  >
                    {format(day, 'd')}
                  </span>
                  {dayTasks.length > 3 && (
                    <span className="text-[9px] font-semibold text-[#64748B]">
                      {dayTasks.length} tarefas
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  {dayTasks.slice(0, 3).map((task) => (
                    <CalendarTaskChip
                      key={task.id}
                      task={task}
                      allUsers={allUsers}
                      onSelect={onSelectTask}
                    />
                  ))}
                  {dayTasks.length > 3 && (
                    <span className="text-[9px] text-[#64748B] px-1">
                      +{dayTasks.length - 3} mais
                    </span>
                  )}
                  {dayTasks.length === 0 && <div className="h-1" />}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Tarefas sem prazo ficam listadas à parte (decisão de UX: sem nova entidade) */}
      {noDeadlineTasks.length > 0 && (
        <div className="rounded-xl bg-[#161922] border border-white/10 p-3">
          <p className="text-xs text-[#CBD5E1] font-semibold mb-2 flex items-center gap-1.5">
            <CalendarIcon className="w-3.5 h-3.5 text-[#64748B]" />
            Tarefas sem prazo ({noDeadlineTasks.length}) — não aparecem no calendário
          </p>
          <div className="flex flex-wrap gap-1.5">
            {noDeadlineTasks.map((t) => (
              <button
                key={t.id}
                onClick={() => onSelectTask(t)}
                className="text-[11px] px-2 py-1 rounded-md bg-[#0F111A] border border-white/10 text-[#CBD5E1] hover:text-[#D4AF37] hover:border-[#D4AF37]/40 transition-all text-left"
                title="Abrir detalhes da tarefa"
              >
                {t.title}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** Chip de tarefa dentro do dia: título, responsável, etiqueta de prioridade, destaque de atrasada */
export const CalendarTaskChip: React.FC<{
  task: TaskRecord
  allUsers: UserRecord[]
  onSelect: (task: TaskRecord) => void
}> = ({ task, allUsers, onSelect }) => {
  const assignee = task.expand?.assignee || allUsers.find((u) => u.id === task.assignee)
  const overdue = isTaskOverdueSimple(task, new Date().getTime())
  const style = getTaskPriorityStyle(task.priority)
  const done = task.status === 'Concluído'

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onSelect(task)
      }}
      title={`${task.title}${assignee ? ` — ${assignee.name}` : ''} · Prioridade: ${style.label}${overdue ? ' · ATRASADA' : ''}`}
      className={cn(
        'w-full text-left rounded-lg border px-1.5 py-1 transition-all hover:brightness-125 cursor-pointer group overflow-hidden',
        done
          ? 'bg-emerald-500/5 border-emerald-500/20 opacity-70'
          : overdue
            ? 'bg-rose-500/10 border-rose-500/50 ring-1 ring-rose-500/20 hover:ring-rose-500/40'
            : 'bg-[#0F111A] border-white/10 hover:border-[#D4AF37]/40',
      )}
    >
      <div className="flex items-center gap-1 min-w-0">
        {/* Etiqueta de prioridade (mesma já usada no quadro) */}
        <span
          className={cn(
            'inline-flex items-center gap-0.5 rounded border font-bold shrink-0 text-[8px] px-1 py-0 leading-none',
            style.badge,
          )}
        >
          <Flag className="w-1.5 h-1.5" />
          {style.label}
        </span>
        {overdue && <AlertCircle className="w-2.5 h-2.5 text-rose-400 animate-pulse shrink-0" />}
      </div>
      {/* Título */}
      <p
        className={cn(
          'text-[10px] font-semibold leading-tight truncate mt-0.5',
          done ? 'text-emerald-300/70 line-through' : overdue ? 'text-rose-200' : 'text-[#F8FAFC]',
        )}
      >
        {task.title}
      </p>
      {/* Responsável */}
      <div className="flex items-center gap-1 mt-0.5 min-w-0">
        {assignee ? (
          <>
            <span
              className={cn(
                'w-3.5 h-3.5 rounded-full flex items-center justify-center text-[7px] font-bold shrink-0',
                getAvatarColor(assignee.name || '').combined,
              )}
            >
              {getInitials(assignee.name || '')}
            </span>
            <span
              className={cn(
                'text-[9px] truncate',
                overdue && !done ? 'text-rose-300/80' : 'text-[#94A3B8]',
              )}
            >
              {assignee.name}
            </span>
          </>
        ) : (
          <span className="flex items-center gap-0.5 text-[9px] text-[#64748B]">
            <UserIcon className="w-2.5 h-2.5" />
            Sem responsável
          </span>
        )}
      </div>
    </button>
  )
}
