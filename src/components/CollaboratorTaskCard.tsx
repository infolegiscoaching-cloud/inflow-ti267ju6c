import React, { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import {
  getSectorColor,
  formatDeadline,
  getTaskPriorityStyle,
  getTaskPriorityWeight,
} from '@/lib/formatters'
import type { TaskRecord, TaskPriority } from '@/types'
import { TaskPrioritySelector } from '@/components/TaskPrioritySelector'
import {
  Calendar,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  Clock,
  PlayCircle,
  CircleDot,
  ChevronDown,
  ChevronRight,
  ListChecks,
  Sparkles,
} from 'lucide-react'
import {
  StagnantTaskBadge,
  STAGNANT_BORDER_CLASS,
  isTaskStagnant,
} from '@/components/CollaboratorSummary'

/** Seções de status do cartão do colaborador (espelham as colunas do Kanban) */
export type CollaboratorTaskSection = 'A Fazer' | 'Em Andamento' | 'Concluídas'

const SECTION_META: Record<
  CollaboratorTaskSection,
  { label: string; icon: React.ElementType; accent: string; chip: string; bar: string }
> = {
  'A Fazer': {
    label: 'A Fazer',
    icon: CircleDot,
    accent: 'text-[#CBD5E1]',
    chip: 'bg-[#1B1F2A] text-[#CBD5E1] border-white/10',
    bar: '[&>div]:bg-[#94A3B8]',
  },
  'Em Andamento': {
    label: 'Em Andamento',
    icon: Clock,
    accent: 'text-[#D4AF37]',
    chip: 'bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/25',
    bar: '[&>div]:bg-[#D4AF37]',
  },
  Concluídas: {
    label: 'Concluídas',
    icon: CheckCircle2,
    accent: 'text-emerald-400',
    chip: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    bar: '[&>div]:bg-emerald-500',
  },
}

const statusBadgeClass: Record<string, string> = {
  Concluído: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  'Em Revisão': 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  'A Fazer': 'bg-[#1B1F2A] text-[#94A3B8] border-white/10',
  'Em Andamento': 'bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/25',
  Disponível: 'bg-sky-500/10 text-sky-400 border-sky-500/25',
}

/** Mapeia o status da tarefa para a seção do cartão do colaborador */
export function sectionForStatus(status: string): CollaboratorTaskSection {
  if (status === 'Concluído') return 'Concluídas'
  if (status === 'Em Andamento') return 'Em Andamento'
  return 'A Fazer' // Disponível, A Fazer e Em Revisão ficam como "ainda não iniciadas"
}

interface CollaboratorTaskCardProps {
  task: TaskRecord
  onClick: () => void
  /** Mudança rápida de status (persistida pelo pai via taskService) */
  onStatusChange?: (task: TaskRecord, nextStatus: 'A Fazer' | 'Em Andamento') => void
  /** Mudança de prioridade persistida pelo pai (taskService.update + otimista) */
  onPriorityChange?: (task: TaskRecord, priority: TaskPriority) => void
  /** Se falso, o seletor fica somente leitura */
  canEditPriority?: boolean
  /** Timestamp atual (para detectar tarefa parada); default = agora */
  nowTime?: number
}

export const CollaboratorTaskCard: React.FC<CollaboratorTaskCardProps> = ({
  task,
  onClick,
  onStatusChange,
  onPriorityChange,
  canEditPriority = false,
  nowTime = Date.now(),
}) => {
  const checklist = Array.isArray(task.checklist) ? task.checklist : []
  const doneChk = checklist.filter((i) => i.completed).length
  const pct = checklist.length > 0 ? Math.round((doneChk / checklist.length) * 100) : 0
  const checkAllDone = checklist.length > 0 && doneChk === checklist.length
  const deadlineInfo = formatDeadline(task.deadline)
  const isPostponed = Boolean(task.is_postponed)

  const handleQuickStatus = (next: 'A Fazer' | 'Em Andamento') => {
    if (!onStatusChange || task.status === next) return
    onStatusChange(task, next)
  }

  return (
    <div
      onClick={() => onClick()}
      className={`p-2.5 rounded-xl border bg-[#0F111A] hover:border-[#D4AF37]/40 hover:shadow-xs transition-all cursor-pointer space-y-1.5 text-left group ${
        isTaskStagnant(task, nowTime) ? STAGNANT_BORDER_CLASS : 'border-white/10'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <span className="text-xs font-semibold text-[#F8FAFC] group-hover:text-[#D4AF37] transition-colors leading-tight line-clamp-1">
            {task.title}
          </span>
          {task.sector && (
            <span className="inline-block mt-0.5 text-[9px] px-1.5 py-0 rounded bg-[#1B1F2A] text-[#94A3B8] border border-white/5 font-medium">
              {task.sector}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {/* Marcação de tarefa parada (Em Andamento sem atualização há 5+ dias) */}
          <StagnantTaskBadge task={task} nowTime={nowTime} />
          {/* Etiqueta de prioridade (sempre visível) + seletor quando autorizado */}
          <span
            onClick={(e) => e.stopPropagation()}
            title={
              canEditPriority && onPriorityChange
                ? 'Prioridade da tarefa — clique para alterar'
                : 'Prioridade da tarefa (somente leitura)'
            }
            className={canEditPriority && onPriorityChange ? '' : 'pointer-events-none'}
          >
            <TaskPrioritySelector
              value={(task.priority as TaskPriority) || 'Média'}
              disabled={!canEditPriority || !onPriorityChange}
              onChange={(p) => onPriorityChange && onPriorityChange(task, p)}
              compact
            />
          </span>
          {task.status === 'Concluído' && typeof task.complexity_score === 'number' && (
            <Badge
              variant="outline"
              className="bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/30 text-[9px] font-bold px-1.5 py-0"
            >
              {task.complexity_score} pts
            </Badge>
          )}
          <Badge
            variant="outline"
            className={`text-[9px] px-1.5 py-0 font-medium ${
              statusBadgeClass[task.status] || 'bg-[#1B1F2A] text-[#94A3B8] border-white/10'
            }`}
          >
            {task.status}
          </Badge>
        </div>
      </div>

      {checklist.length > 0 ? (
        <div className="space-y-1 pt-0.5">
          <div className="flex items-center justify-between text-[10px] text-[#94A3B8]">
            <span className="flex items-center gap-1">
              <ListChecks className="w-3 h-3 text-[#D4AF37]" />
              Pontos: {doneChk} de {checklist.length}
            </span>
            <span className={`font-bold ${pct === 100 ? 'text-emerald-400' : 'text-[#D4AF37]'}`}>
              {pct}%
            </span>
          </div>
          <Progress
            value={pct}
            className={`h-1.5 bg-[#1B1F2A] ${
              pct === 100 ? '[&>div]:bg-emerald-500' : '[&>div]:bg-[#D4AF37]'
            }`}
          />
        </div>
      ) : (
        <span className="text-[10px] text-[#64748B] italic block">Sem pontos anexados</span>
      )}

      {/* Rodapé: prazo + ações rápidas de status (sem concluir por aqui — conclusão segue obrigatoriamente pelo modal) */}
      <div className="flex items-center justify-between pt-0.5 border-t border-white/5 mt-0.5">
        <div className="flex items-center gap-1 min-w-0">
          {deadlineInfo ? (
            <span
              title={`Prazo: ${deadlineInfo.fullDate} (${deadlineInfo.remainingText})`}
              className={`flex items-center gap-1 text-[10px] font-medium px-1.5 py-0 rounded border ${
                task.status === 'Concluído'
                  ? 'bg-[#0F111A] text-[#CBD5E1] border-white/10'
                  : deadlineInfo.isOverdue
                    ? 'bg-rose-500/10 text-rose-400 border-rose-500/25'
                    : deadlineInfo.isUrgentAmber
                      ? 'bg-amber-500/10 text-amber-400 border-amber-500/25'
                      : 'bg-[#0F111A] text-[#CBD5E1] border-white/10'
              }`}
            >
              {deadlineInfo.isOverdue && task.status !== 'Concluído' ? (
                <AlertCircle className="w-2.5 h-2.5 shrink-0 animate-pulse" />
              ) : deadlineInfo.isUrgentAmber && task.status !== 'Concluído' ? (
                <Calendar className="w-2.5 h-2.5 shrink-0" />
              ) : (
                <Calendar className="w-2.5 h-2.5 shrink-0" />
              )}
              {deadlineInfo.formatted}
            </span>
          ) : (
            <span className="text-[10px] text-[#64748B]">Sem prazo</span>
          )}
          {isPostponed && (
            <span
              title={`Tarefa adiada ${task.postpone_count || 1}x. Motivo: "${task.postpone_reason || 'Não informado'}"`}
              className="flex items-center gap-0.5 text-[10px] text-amber-400 font-semibold shrink-0"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              {task.postpone_count && task.postpone_count > 1
                ? `${task.postpone_count}x`
                : 'Adiada'}
            </span>
          )}
        </div>

        {onStatusChange &&
          checkAllDone &&
          task.status !== 'Concluído' &&
          task.status !== 'Em Revisão' && (
            <span
              title="Checklist 100% concluído — abra a tarefa para concluir pelo modal"
              className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 rounded-md px-1.5 py-0.5 animate-pulse"
            >
              <Sparkles className="w-3 h-3" />
              Sugerir concluir
            </span>
          )}

        {onStatusChange && task.status !== 'Concluído' && task.status !== 'Em Revisão' && (
          <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            {task.status !== 'A Fazer' && (
              <button
                type="button"
                title="Voltar para A Fazer"
                onClick={() => handleQuickStatus('A Fazer')}
                className="p-1 rounded-md text-[#64748B] hover:text-[#CBD5E1] hover:bg-white/5 transition-colors"
              >
                <CircleDot className="w-3.5 h-3.5" />
              </button>
            )}
            {task.status !== 'Em Andamento' && (
              <button
                type="button"
                title="Iniciar tarefa (Em Andamento)"
                onClick={() => handleQuickStatus('Em Andamento')}
                className="p-1 rounded-md text-[#64748B] hover:text-[#D4AF37] hover:bg-[#D4AF37]/10 transition-colors"
              >
                <PlayCircle className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

interface CollaboratorTaskSectionBlockProps {
  section: CollaboratorTaskSection
  tasks: TaskRecord[]
  onSelectTask: (task: TaskRecord) => void
  onStatusChange?: (task: TaskRecord, nextStatus: 'A Fazer' | 'Em Andamento') => void
  /** Mudança de prioridade persistida pelo pai (taskService.update + otimista) */
  onPriorityChange?: (task: TaskRecord, priority: TaskPriority) => void
  /** Se falso, o seletor fica somente leitura */
  canEditPriority?: boolean
  /** Espaço visual próprio: cada seção tem sua própria altura/scroll */
  maxHeightClass?: string
  /** Timestamp atual (propagado aos cartões para a marcação de tarefa parada) */
  nowTime?: number
}

/** Ordenação dentro da seção: prioridade (Urgente → Baixa) e, em empate, prazo mais próximo */
function sortTasksByPriorityAndDeadline(list: TaskRecord[]): TaskRecord[] {
  return [...list].sort((a, b) => {
    const pDelta = getTaskPriorityWeight(a.priority) - getTaskPriorityWeight(b.priority)
    if (pDelta !== 0) return pDelta
    const da = a.deadline ? new Date(a.deadline.replace(' ', 'T')).getTime() : Infinity
    const db = b.deadline ? new Date(b.deadline.replace(' ', 'T')).getTime() : Infinity
    return da - db
  })
}

/** Bloco de seção (A Fazer / Em Andamento / Concluídas) com espaço visual próprio */
export const CollaboratorTaskSectionBlock: React.FC<CollaboratorTaskSectionBlockProps> = ({
  section,
  tasks,
  onSelectTask,
  onStatusChange,
  onPriorityChange,
  canEditPriority = false,
  maxHeightClass = 'max-h-[150px]',
  nowTime = Date.now(),
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false)
  const meta = SECTION_META[section]
  const Icon = meta.icon

  return (
    <div
      className={`rounded-xl border bg-[#0F111A]/60 ${
        section === 'Em Andamento'
          ? 'border-[#D4AF37]/25'
          : section === 'Concluídas'
            ? 'border-emerald-500/20'
            : 'border-white/10'
      }`}
    >
      <button
        type="button"
        onClick={() => setIsCollapsed((v) => !v)}
        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-t-xl text-[10px] font-bold uppercase tracking-wide ${meta.chip} border-b ${
          section === 'Em Andamento'
            ? 'border-[#D4AF37]/25'
            : section === 'Concluídas'
              ? 'border-emerald-500/20'
              : 'border-white/10'
        }`}
      >
        <span className={`flex items-center gap-1 ${meta.accent}`}>
          <Icon className="w-3 h-3" />
          {meta.label} ({tasks.length})
        </span>
        {isCollapsed ? (
          <ChevronRight className="w-3 h-3 opacity-60" />
        ) : (
          <ChevronDown className="w-3 h-3 opacity-60" />
        )}
      </button>

      {!isCollapsed && (
        <div className={`p-2 space-y-1.5 overflow-y-auto custom-scrollbar ${maxHeightClass}`}>
          {tasks.length === 0 ? (
            <div className="py-3 text-center text-[10px] italic text-[#64748B]">
              Nenhuma tarefa nesta seção
            </div>
          ) : (
            sortTasksByPriorityAndDeadline(tasks).map((t) => (
              <CollaboratorTaskCard
                key={t.id}
                task={t}
                onClick={() => onSelectTask(t)}
                onStatusChange={onStatusChange}
                onPriorityChange={onPriorityChange}
                canEditPriority={canEditPriority}
                nowTime={nowTime}
              />
            ))
          )}
        </div>
      )}
    </div>
  )
}
