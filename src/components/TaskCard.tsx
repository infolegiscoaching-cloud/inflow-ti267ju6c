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
} from 'lucide-react'
import type { TaskRecord, UserRecord } from '@/types'
import { formatDeadline, getSectorColor } from '@/lib/formatters'
import { UserAvatar } from '@/components/UserAvatar'

interface TaskCardProps {
  task: TaskRecord
  allUsers: UserRecord[]
  onDragStart: (e: React.DragEvent, id: string) => void
  onClick: () => void
  onComplete?: () => void
  onPostpone?: (task: TaskRecord) => void
}
export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  allUsers,
  onDragStart,
  onClick,
  onComplete,
  onPostpone,
}) => {
  const assigneeUser = task.expand?.assignee || allUsers.find((u) => u.id === task.assignee)
  const deadlineInfo = formatDeadline(task.deadline)

  // Checklist stats
  const checklist = Array.isArray(task.checklist) ? task.checklist : []
  const totalChecklist = checklist.length
  const completedChecklist = checklist.filter((i) => i.completed).length
  const checklistPercent =
    totalChecklist > 0 ? Math.round((completedChecklist / totalChecklist) * 100) : 0

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, task.id)}
      onClick={() => {
        if (onClick) onClick()
      }}
      className="group relative bg-white rounded-xl p-3.5 sm:p-4 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-indigo-300 transition-all duration-200 cursor-pointer select-none space-y-2.5"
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
            <span className="flex items-center gap-1 text-[10px] text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded font-semibold border border-purple-200">
              <Clock className="w-3 h-3" />
              Em Revisão
            </span>
          )}

          {task.status === 'Disponível' && (
            <span className="flex items-center gap-1 text-[10px] text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded font-semibold border border-sky-200">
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
              className="flex items-center gap-1 text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded font-semibold border border-amber-200"
              title="Solicitação ao gestor pendente"
            >
              <AlertTriangle className="w-3 h-3 text-amber-600" />
              Solicitou devolução
            </span>
          )}

          {/* Badge: Tarefa Adiada */}
          {task.is_postponed && (
            <span
              className="flex items-center gap-1 text-[10px] text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded font-semibold border border-amber-300"
              title={`Tarefa adiada ${task.postpone_count || 1}x. Motivo: "${task.postpone_reason || 'Não informado'}"`}
            >
              <RotateCcw className="w-3 h-3 text-amber-600" />
              Adiada{' '}
              {task.postpone_count && task.postpone_count > 1 ? `(${task.postpone_count}x)` : ''}
            </span>
          )}

          {/* Badge: Dependência de Terceiros */}
          {task.has_dependency && (
            <span
              className={`flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded font-semibold border ${
                task.dependency_status === 'resolvido'
                  ? 'text-emerald-700 bg-emerald-50 border-emerald-300'
                  : 'text-blue-700 bg-blue-50 border-blue-300'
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

        <div className="text-slate-300 group-hover:text-slate-400 p-0.5 transition-colors">
          <GripVertical className="w-3.5 h-3.5" />
        </div>
      </div>

      {/* Task Title */}
      <h4 className="text-sm font-semibold text-slate-800 leading-snug line-clamp-2 mb-1.5 group-hover:text-indigo-600 transition-colors">
        {task.title}
      </h4>

      {/* Task Description (if any) */}
      {task.description && (
        <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">{task.description}</p>
      )}

      {/* Checklist Progress Bar with Percentage (Regra 1: percentual e barra de progresso) */}
      {totalChecklist > 0 && (
        <div className="bg-slate-50/90 p-2 sm:p-2.5 rounded-xl border border-slate-200/80 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-700 font-medium flex items-center gap-1.5">
              <ListChecks className="w-3.5 h-3.5 text-indigo-600" />
              Pontos ({completedChecklist}/{totalChecklist})
            </span>
            <span
              className={`font-bold ${
                checklistPercent === 100 ? 'text-emerald-700' : 'text-indigo-700'
              }`}
            >
              {checklistPercent}%
            </span>
          </div>
          <Progress
            value={checklistPercent}
            className={`h-2 rounded-full bg-slate-200/80 ${
              checklistPercent === 100 ? '[&>div]:bg-emerald-600' : '[&>div]:bg-indigo-600'
            }`}
          />
        </div>
      )}

      {/* Card Footer: Assignee & Deadline */}
      <div className="flex items-center justify-between pt-2.5 mt-1 border-t border-slate-100 text-xs">
        {/* Assignee Avatar & Name */}
        <div className="flex items-center gap-2 min-w-0 pr-2">
          {assigneeUser ? (
            <>
              <UserAvatar
                user={assigneeUser}
                name={assigneeUser.name}
                className="w-6 h-6 ring-1 ring-slate-200 shrink-0"
                fallbackClassName="text-[10px] font-bold"
              />
              <span
                className="text-xs text-slate-600 font-medium truncate max-w-[110px]"
                title={assigneeUser.name}
              >
                {assigneeUser.name}
              </span>
            </>
          ) : (
            <div className="flex items-center gap-1.5 text-slate-400">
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
              className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px] font-bold px-1.5 py-0 gap-0.5"
            >
              <Award className="w-2.5 h-2.5 text-indigo-500" />
              {task.complexity_score} pts
            </Badge>
          )}

          {/* Alerta de tarefa suspeita de inchaço */}
          {task.is_suspicious && (
            <Badge
              variant="outline"
              title={`Sinalização de suspeita de inchaço: ${task.suspicion_reason || 'Requer validação do gestor'}`}
              className="bg-amber-100 text-amber-800 border-amber-300 text-[10px] font-bold px-1.5 py-0 gap-0.5"
            >
              <ShieldAlert className="w-2.5 h-2.5 text-amber-600" />
              Suspeita
            </Badge>
          )}

          {/* Deadline Badge com formato "14 Out, 09:00" e TEMPO RESTANTE COLORIDO */}
          {deadlineInfo ? (
            <div
              title={`Prazo final: ${deadlineInfo.fullDate} (${deadlineInfo.remainingText})`}
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 transition-colors ${
                task.status === 'Concluído'
                  ? 'bg-slate-100 text-slate-600'
                  : deadlineInfo.isOverdue
                    ? 'bg-rose-100 text-rose-700 font-semibold border border-rose-200'
                    : deadlineInfo.isUrgentAmber
                      ? 'bg-amber-100 text-amber-800 font-semibold border border-amber-300'
                      : 'bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              {deadlineInfo.isOverdue && task.status !== 'Concluído' ? (
                <AlertCircle className="w-3 h-3 text-rose-600 animate-pulse shrink-0" />
              ) : deadlineInfo.isUrgentAmber && task.status !== 'Concluído' ? (
                <CalendarClock className="w-3 h-3 text-amber-600 shrink-0" />
              ) : (
                <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
              )}
              <div className="flex flex-col sm:flex-row sm:items-center sm:gap-1 text-left leading-tight">
                <span>{deadlineInfo.formatted}</span>
                {task.status !== 'Concluído' && (
                  <span
                    className={`text-[10px] font-bold ${
                      deadlineInfo.isOverdue
                        ? 'text-rose-700'
                        : deadlineInfo.isUrgentAmber
                          ? 'text-amber-700'
                          : 'text-slate-500'
                    }`}
                  >
                    • {deadlineInfo.remainingText}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <span className="text-[11px] text-slate-400">Sem prazo</span>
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
              className="p-1 rounded-md text-slate-400 hover:text-amber-700 hover:bg-amber-50 transition-colors"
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
              className="p-1 rounded-md text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors ml-0.5"
            >
              <CheckCircle2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
