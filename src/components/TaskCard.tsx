import React from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  Calendar,
  AlertCircle,
  GripVertical,
  User as UserIcon,
  CheckCircle2,
  Clock,
} from 'lucide-react'
import type { TaskRecord, UserRecord } from '@/types'
import { formatDeadline, getAvatarUrl, getInitials, getSectorColor } from '@/lib/formatters'

interface TaskCardProps {
  task: TaskRecord
  allUsers: UserRecord[]
  onDragStart: (e: React.DragEvent, taskId: string) => void
  onClick?: () => void
}

export const TaskCard: React.FC<TaskCardProps> = ({ task, allUsers, onDragStart, onClick }) => {
  const assigneeUser = task.expand?.assignee || allUsers.find((u) => u.id === task.assignee)
  const deadlineInfo = formatDeadline(task.deadline)

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, task.id)}
      onClick={(e) => {
        // Only trigger edit modal if not currently starting a drag
        if (onClick) onClick()
      }}
      className="group relative bg-white rounded-xl p-4 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-indigo-300 transition-all duration-200 cursor-pointer select-none"
    >
      {/* Top row: Sector badge and Drag Handle */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Badge
            variant="outline"
            className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${getSectorColor(
              task.sector,
            )}`}
          >
            {task.sector}
          </Badge>
          {task.status === 'Concluído' && (
            <span className="flex items-center gap-1 text-[11px] text-emerald-600 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Finalizado
            </span>
          )}
        </div>
        <div className="text-slate-300 group-hover:text-slate-400 p-0.5 transition-colors">
          <GripVertical className="w-4 h-4" />
        </div>
      </div>

      {/* Task Title */}
      <h4 className="text-sm font-semibold text-slate-800 leading-snug line-clamp-2 mb-1.5 group-hover:text-indigo-600 transition-colors">
        {task.title}
      </h4>

      {/* Task Description (if any) */}
      {task.description && (
        <p className="text-xs text-slate-500 line-clamp-2 mb-3 leading-relaxed">
          {task.description}
        </p>
      )}

      {/* Card Footer: Assignee & Deadline */}
      <div className="flex items-center justify-between pt-2.5 mt-1 border-t border-slate-100 text-xs">
        {/* Assignee Avatar & Name */}
        <div className="flex items-center gap-2 min-w-0 pr-2">
          {assigneeUser ? (
            <>
              <Avatar className="w-6 h-6 ring-1 ring-slate-200 shrink-0">
                <AvatarImage
                  src={getAvatarUrl(assigneeUser.name, assigneeUser.name)}
                  alt={assigneeUser.name}
                />
                <AvatarFallback className="text-[10px] bg-indigo-50 text-indigo-700 font-bold">
                  {getInitials(assigneeUser.name)}
                </AvatarFallback>
              </Avatar>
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

        {/* Deadline Badge */}
        {deadlineInfo ? (
          <div
            title={`Prazo: ${deadlineInfo.fullDate}`}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium shrink-0 transition-colors ${
              task.status === 'Concluído'
                ? 'bg-slate-100 text-slate-600'
                : deadlineInfo.isOverdue
                  ? 'bg-rose-100 text-rose-700 font-semibold'
                  : deadlineInfo.isToday
                    ? 'bg-amber-100 text-amber-800 font-semibold'
                    : 'bg-slate-100 text-slate-600'
            }`}
          >
            {deadlineInfo.isOverdue && task.status !== 'Concluído' ? (
              <AlertCircle className="w-3 h-3 text-rose-600 animate-pulse" />
            ) : (
              <Calendar className="w-3 h-3" />
            )}
            <span>
              {deadlineInfo.isOverdue && task.status !== 'Concluído'
                ? `Atrasado (${deadlineInfo.formatted})`
                : deadlineInfo.formatted}
            </span>
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">Sem prazo</span>
        )}
      </div>
    </div>
  )
}
