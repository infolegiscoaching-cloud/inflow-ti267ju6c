import React from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import {
  Calendar,
  AlertCircle,
  GripVertical,
  User as UserIcon,
  CheckCircle2,
  Clock,
  ListChecks,
  AlertTriangle,
  Award,
  ShieldAlert,
  RotateCcw,
  Users2,
  CalendarClock,
  Copy,
  Sparkles,
} from 'lucide-react'
import type { TaskRecord, TaskPriority, UserRecord } from '@/types'
import { formatDeadline, getSectorColor, getTaskPriorityStyle } from '@/lib/formatters'
import { UserAvatar } from '@/components/UserAvatar'
import { TaskPrioritySelector } from '@/components/TaskPrioritySelector'

interface TaskCardProps {
  task: TaskRecord
  allUsers: UserRecord[]
  onDragStart: (e: React.DragEvent, id: string) => void
  onClick: () => void
  onComplete?: () => void
  onPostpone?: (task: TaskRecord) => void
  onDuplicate?: (task: TaskRecord) => void
  /** Mudança de prioridade persistida pelo pai (taskService.update + otimista) */
  onPriorityChange?: (task: TaskRecord, priority: TaskPriority) => void
  /** Quem pode editar a prioridade (regra: gestor ou responsável pela tarefa) */
  canEditPriority?: boolean
}
export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  allUsers,
  onDragStart,
  onClick,
  onComplete,
  onPostpone,
  onDuplicate,
  onPriorityChange,
  canEditPriority = false,
}) => {
  const priorityStyle = getTaskPriorityStyle(task.priority)
  const assigneeUser = task.expand?.assignee || allUsers.find((u) => u.id === task.assignee)
  const deadlineInfo = formatDeadline(task.deadline)

  // Checklist stats
  const checklist = Array.isArray(task.checklist) ? task.checklist : []
  const totalChecklist = checklist.length
  const completedChecklist = checklist.filter((i) => i.completed).length
  const checklistPercent =
    totalChecklist > 0 ? Math.round((completedChecklist / totalChecklist) * 100) : 0
  const checklistAllDone = totalChecklist > 0 && completedChecklist === totalChecklist

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, task.id)}
      onClick={() => {
        if (onClick) onClick()
      }}
      className="group relative bg-[#161922] rounded-xl p-3.5 sm:p-4 border border-white/10 shadow-xs hover:shadow-md hover:border-[#D4AF37]/40 transition-all duration-200 cursor-pointer select-none space-y-2.5"
    >
      {/* Top row: Sector badge, Status badge & Drag Handle */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Badge
            variant="outline"
            className={`text-[10px] font-medium px-2 py-0.5 rounded-md border ${getSectorColor(
              task.sector,
            )}`}
          >
            {task.sector}
          </Badge>

          {task.status === 'Em Revisão' && (
            <span className="flex items-center gap-1 text-[10px] text-violet-300 bg-violet-500/10 px-1.5 py-0.5 rounded font-semibold border border-violet-500/25">
              <Clock className="w-3 h-3" />
              Em Revisão
            </span>
          )}

          {task.status === 'Disponível' && (
            <span className="flex items-center gap-1 text-[10px] text-sky-400 bg-sky-500/10 px-1.5 py-0.5 rounded font-semibold border border-sky-500/25">
              Disponível
            </span>
          )}

          {task.status === 'Concluído' && (
            <span className="flex items-center gap-1 text-[10px] text-emerald-600 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Finalizado
            </span>
          )}

          {task.requested_action && (
            <span
              className="flex items-center gap-1 text-[10px] text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded font-semibold border border-amber-500/25"
              title="Solicitação ao gestor pendente"
            >
              <AlertTriangle className="w-3 h-3 text-amber-400" />
              Solicitou devolução
            </span>
          )}

          {/* Badge: Tarefa Adiada */}
          {task.is_postponed && (
            <span
              className="flex items-center gap-1 text-[10px] text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded font-semibold border border-amber-500/25"
              title={`Tarefa adiada ${task.postpone_count || 1}x. Motivo: "${task.postpone_reason || 'Não informado'}"`}
            >
              <RotateCcw className="w-3 h-3 text-amber-400" />
              Adiada{' '}
              {task.postpone_count && task.postpone_count > 1 ? `(${task.postpone_count}x)` : ''}
            </span>
          )}

          {/* Badge: Dependência de Terceiros */}
          {task.has_dependency && (
            <span
              className={`flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded font-semibold border ${
                task.dependency_status === 'resolvido'
                  ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25'
                  : 'text-blue-400 bg-blue-500/10 border-blue-500/25'
              }`}
              title={
                task.dependency_status === 'resolvido'
                  ? 'Dependência de terceiro liberada'
                  : `Depende de terceiro: "${task.dependency_message || 'Aguardando liberação'}"`
              }
            >
              <Users2 className="w-3 h-3" />
              {task.dependency_status === 'resolvido' ? 'Dep. Liberada' : 'Com Dependência'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Prioridade: etiqueta sempre visível; clicável quando autorizado */}
          <span
            onClick={(e) => e.stopPropagation()}
            className={canEditPriority && onPriorityChange ? '' : 'pointer-events-none'}
            title={
              canEditPriority
                ? 'Prioridade da tarefa — clique para alterar'
                : 'Prioridade da tarefa (somente leitura)'
            }
          >
            <TaskPrioritySelector
              value={(task.priority as TaskPriority) || 'Média'}
              disabled={!canEditPriority}
              onChange={(p) => onPriorityChange && onPriorityChange(task, p)}
              compact
            />
          </span>
          <div className="text-[#475569] group-hover:text-[#64748B] p-0.5 transition-colors">
            <GripVertical className="w-3.5 h-3.5" />
          </div>
        </div>
      </div>

      {/* Task Title */}
      <h4 className="text-sm font-semibold text-[#F8FAFC] leading-snug line-clamp-2 mb-1.5 group-hover:text-[#D4AF37] transition-colors">
        {task.title}
      </h4>

      {/* Task Description (if any) */}
      {task.description && (
        <p className="text-xs text-[#CBD5E1] line-clamp-2 leading-relaxed">{task.description}</p>
      )}

      {/* Checklist Progress Bar with Percentage (Regra 1: percentual e barra de progresso) */}
      {totalChecklist > 0 && (
        <div className="bg-[#0F111A] p-2 sm:p-2.5 rounded-xl border border-white/10 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#CBD5E1] font-medium flex items-center gap-1.5">
              <ListChecks className="w-3.5 h-3.5 text-[#D4AF37]" />
              Pontos ({completedChecklist}/{totalChecklist})
            </span>
            <span
              className={`font-bold ${
                checklistPercent === 100 ? 'text-emerald-400' : 'text-[#D4AF37]'
              }`}
            >
              {checklistPercent}%
            </span>
          </div>
          <Progress
            value={checklistPercent}
            className={`h-2 rounded-full bg-[#1B1F2A] ${
              checklistPercent === 100 ? '[&>div]:bg-emerald-500' : '[&>div]:bg-[#D4AF37]'
            }`}
          />
          {checklistAllDone && task.status !== 'Concluído' && (
            <span
              title="Checklist 100% concluído — abra a tarefa para concluir pelo modal"
              className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 rounded-md px-1.5 py-0.5 w-fit"
            >
              <Sparkles className="w-3 h-3" />
              Sugestão: concluir tarefa
            </span>
          )}
        </div>
      )}

      {/* Card Footer: Assignee & Deadline */}
      <div className="flex items-center justify-between pt-2.5 mt-1 border-t border-white/10 text-xs">
        {/* Assignee Avatar & Name */}
        <div className="flex items-center gap-2 min-w-0 pr-2">
          {assigneeUser ? (
            <>
              <UserAvatar
                user={assigneeUser}
                name={assigneeUser.name}
                className="w-6 h-6 ring-1 ring-white/10 shrink-0"
                fallbackClassName="text-[10px] font-bold"
              />
              <span
                className="text-xs text-[#F8FAFC] font-medium truncate max-w-[110px]"
                title={assigneeUser.name}
              >
                {assigneeUser.name}
              </span>
            </>
          ) : (
            <div className="flex items-center gap-1.5 text-[#64748B]">
              <UserIcon className="w-3.5 h-3.5" />
              <span className="text-[11px]">Sem responsável</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Badge de Pontuação de Complexidade se concluída */}
          {task.status === 'Concluído' && typeof task.complexity_score === 'number' && (
            <Badge
              variant="outline"
              title={`Avaliação IA: ${task.complexity_score} pontos (${task.complexity_level || 'regular'}). ${task.complexity_reason || ''}`}
              className="bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/25 text-[10px] font-bold px-1.5 py-0 gap-0.5"
            >
              <Award className="w-2.5 h-2.5 text-[#D4AF37]" />
              {task.complexity_score} pts
            </Badge>
          )}

          {/* Alerta de tarefa suspeita de inchaço */}
          {task.is_suspicious && (
            <Badge
              variant="outline"
              title={`Sinalização de suspeita de inchaço: ${task.suspicion_reason || 'Requer validação do gestor'}`}
              className="bg-amber-500/10 text-amber-400 border-amber-500/25 text-[10px] font-bold px-1.5 py-0 gap-0.5"
            >
              <ShieldAlert className="w-2.5 h-2.5 text-amber-400" />
              Suspeita
            </Badge>
          )}

          {/* Deadline Badge com formato "14 Out, 09:00" e TEMPO RESTANTE COLORIDO */}
          {deadlineInfo ? (
            <div
              title={`Prazo final: ${deadlineInfo.fullDate} (${deadlineInfo.remainingText})`}
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 transition-colors ${
                task.status === 'Concluído'
                  ? 'bg-[#0F111A] text-[#CBD5E1]'
                  : deadlineInfo.isOverdue
                    ? 'bg-rose-500/10 text-rose-400 font-semibold border border-rose-500/25'
                    : deadlineInfo.isUrgentAmber
                      ? 'bg-amber-500/10 text-amber-400 font-semibold border border-amber-500/25'
                      : 'bg-[#0F111A] text-[#CBD5E1] border border-white/10'
              }`}
            >
              {deadlineInfo.isOverdue && task.status !== 'Concluído' ? (
                <AlertCircle className="w-3 h-3 text-rose-400 animate-pulse shrink-0" />
              ) : deadlineInfo.isUrgentAmber && task.status !== 'Concluído' ? (
                <CalendarClock className="w-3 h-3 text-amber-400 shrink-0" />
              ) : (
                <Calendar className="w-3 h-3 text-[#64748B] shrink-0" />
              )}
              <div className="flex flex-col sm:flex-row sm:items-center sm:gap-1 text-left leading-tight">
                <span>{deadlineInfo.formatted}</span>
                {task.status !== 'Concluído' && (
                  <span
                    className={`text-[10px] font-bold ${
                      deadlineInfo.isOverdue
                        ? 'text-rose-400'
                        : deadlineInfo.isUrgentAmber
                          ? 'text-amber-400'
                          : 'text-[#CBD5E1]'
                    }`}
                  >
                    • {deadlineInfo.remainingText}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <span className="text-[11px] text-[#64748B]">Sem prazo</span>
          )}

          {/* Botão rápido para duplicar tarefa: restrito a tarefas com checklist e vinculadas a modelo de Tarefas Disponíveis */}
          {onDuplicate &&
            Array.isArray(task.checklist) &&
            task.checklist.length > 0 &&
            Boolean(task.origin_task_id || task.origin_task) && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onDuplicate(task)
                }}
                title="Duplicar tarefa para novo card editável"
                className="p-1 rounded-md text-[#64748B] hover:text-[#D4AF37] hover:bg-[#D4AF37]/10 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            )}

          {/* Botão rápido para adiar tarefa */}
          {task.status !== 'Concluído' && onPostpone && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onPostpone(task)
              }}
              title="Adiar prazo com justificativa obrigatória"
              className="p-1 rounded-md text-[#64748B] hover:text-amber-400 hover:bg-amber-500/10 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Botão rápido para concluir se a tarefa estiver em andamento */}
          {task.status !== 'Concluído' && onComplete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onComplete()
              }}
              title="Concluir tarefa com descrição obrigatória e avaliação de complexidade"
              className="p-1 rounded-md text-[#64748B] hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors ml-0.5"
            >
              <CheckCircle2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
