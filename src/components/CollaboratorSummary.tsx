import React from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Flame } from 'lucide-react'
import type { TaskRecord } from '@/types'

/** Limite de tarefas em aberto acima do qual o colaborador é sinalizado como possivelmente sobrecarregado */
export const OVERLOAD_LIMIT = 8

/** Dias sem atualização que caracterizam uma tarefa "parada" (só para tarefas Em Andamento) */
export const STAGNANT_DAYS = 5

/** Tarefas em aberto (não concluídas) */
export function isOpenTask(t: TaskRecord): boolean {
  return t.status !== 'Concluído'
}

/** Tarefa com prazo vencido e não concluída — mesmo critério do filtro "Atrasadas" existente */
export function isTaskOverdueSimple(t: TaskRecord, nowTime: number): boolean {
  if (t.status === 'Concluído') return false
  const dl = t.deadline ? new Date(t.deadline.replace(' ', 'T')).getTime() : NaN
  return !isNaN(dl) && dl < nowTime
}

/**
 * Tarefa parada: Em Andamento e sem nenhuma atualização (campo `updated` do
 * registro tasks) há STAGNANT_DAYS ou mais dias.
 */
export function isTaskStagnant(t: TaskRecord, nowTime: number): boolean {
  if (t.status !== 'Em Andamento') return false
  if (!t.updated) return false
  const upd = new Date(t.updated.replace(' ', 'T')).getTime()
  if (isNaN(upd)) return false
  return nowTime - upd >= STAGNANT_DAYS * 24 * 60 * 60 * 1000
}

/** Texto relativo curto ("há 6 dias") para tooltip */
function relativeDays(fromTime: number, nowTime: number): string {
  const days = Math.floor((nowTime - fromTime) / (24 * 60 * 60 * 1000))
  if (days <= 0) return 'menos de 1 dia'
  if (days === 1) return '1 dia'
  return `${days} dias`
}

export const STAGNANT_BORDER_CLASS = 'border-amber-400/50'

/** Marcação discreta de tarefa parada (badge + borda âmbar) no cartão da tarefa */
export const StagnantTaskBadge: React.FC<{ task: TaskRecord; nowTime: number }> = ({
  task,
  nowTime,
}) => {
  if (!isTaskStagnant(task, nowTime)) return null
  const upd = new Date(task.updated.replace(' ', 'T')).getTime()
  return (
    <span
      title={`Tarefa parada: em andamento sem atualização há ${relativeDays(upd, nowTime)}`}
      className="flex items-center gap-1 text-[10px] font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/25 rounded-md px-1.5 py-0.5 shrink-0"
    >
      <Flame className="w-2.5 h-2.5 animate-pulse" />
      Parada
    </span>
  )
}

interface OverloadBadgeProps {
  openCount: number
}

/** Indicação discreta de possível sobrecarga, exibida ao lado do nome do colaborador */
export const OverloadBadge: React.FC<OverloadBadgeProps> = ({ openCount }) => {
  if (openCount < OVERLOAD_LIMIT) return null
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0 rounded-full bg-orange-500/10 text-orange-400 border border-orange-500/30 cursor-help shrink-0"
          title={`Possível sobrecarga: ${openCount} tarefas em aberto (limite: ${OVERLOAD_LIMIT})`}
        >
          <Flame className="w-2.5 h-2.5" />
          Sobrecarga
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="text-xs max-w-xs">
        Possível sobrecarga: {openCount} tarefas em aberto (limite configurado: {OVERLOAD_LIMIT}).
      </TooltipContent>
    </Tooltip>
  )
}

export interface CollaboratorSummaryStats {
  open: number
  overdue: number
  completed: number
  total: number
}

/** Calcula o resumo (em aberto / atrasadas / concluídas / total) sobre as tarefas visíveis (com filtro aplicado) */
export function computeSummaryStats(
  visibleTasks: TaskRecord[],
  nowTime: number,
): CollaboratorSummaryStats {
  const open = visibleTasks.filter(isOpenTask).length
  const overdue = visibleTasks.filter((t) => isTaskOverdueSimple(t, nowTime)).length
  const completed = visibleTasks.filter((t) => t.status === 'Concluído').length
  return { open, overdue, completed, total: visibleTasks.length }
}

export const CollaboratorSummaryRow: React.FC<{ stats: CollaboratorSummaryStats }> = ({
  stats,
}) => {
  const items = [
    { label: 'Em aberto', value: stats.open, cls: 'text-[#D4AF37]' },
    { label: 'Atrasadas', value: stats.overdue, cls: 'text-rose-400' },
    { label: 'Concluídas', value: stats.completed, cls: 'text-emerald-400' },
    { label: 'Total', value: stats.total, cls: 'text-[#CBD5E1]' },
  ]

  return (
    <div className="grid grid-cols-4 gap-1 text-center text-[10px] bg-[#0F111A]/60 border border-white/10 rounded-lg py-1.5">
      {items.map((it) => (
        <div key={it.label} className="flex flex-col">
          <span className={`font-extrabold text-xs leading-tight ${it.cls}`}>{it.value}</span>
          <span className="text-[9px] text-[#64748B] font-medium leading-tight">{it.label}</span>
        </div>
      ))}
    </div>
  )
}
