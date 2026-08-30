import React from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  Calendar,
  Clock,
  AlertTriangle,
  User as UserIcon,
  Flag,
  Bell,
  CalendarDays,
} from 'lucide-react'
import type { AppointmentRecord, UserRecord } from '@/types'
import {
  formatAppointmentDate,
  getAvatarUrl,
  getInitials,
  getSectorColor,
  getUrgencyStyle,
} from '@/lib/formatters'

interface AppointmentCardProps {
  appointment: AppointmentRecord
  allUsers: UserRecord[]
  onClick?: () => void
}

export const AppointmentCard: React.FC<AppointmentCardProps> = ({
  appointment,
  allUsers,
  onClick,
}) => {
  const isReminder = appointment.item_type === 'lembrete'

  // User resolution: created_by or assignee
  const displayUser =
    appointment.expand?.created_by ||
    appointment.expand?.assignee ||
    allUsers.find((u) => u.id === (appointment.created_by || appointment.assignee))

  const dateInfo = formatAppointmentDate(appointment.date, appointment.time)
  const urgencyStyle = getUrgencyStyle(appointment.urgency)

  return (
    <div
      onClick={onClick}
      className={`relative rounded-xl p-4 border bg-white shadow-sm hover:shadow-md transition-all duration-200 border-l-4 cursor-pointer hover:border-indigo-300 ${
        urgencyStyle.border
      } ${urgencyStyle.accentBar} ${isReminder ? 'ring-1 ring-amber-400/20' : ''}`}
    >
      {/* Top Header: Type badge + Urgency tag + Sector */}
      <div className="flex items-center justify-between gap-1.5 mb-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Item Type Badge */}
          {isReminder ? (
            <Badge
              variant="outline"
              className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-800 border-amber-300 flex items-center gap-1"
            >
              <Bell className="w-3 h-3 text-amber-600" />
              Lembrete
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border-slate-200 flex items-center gap-1"
            >
              <CalendarDays className="w-3 h-3 text-slate-500" />
              Compromisso
            </Badge>
          )}

          {/* Urgency Badge */}
          <Badge
            variant="outline"
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${urgencyStyle.badge}`}
          >
            {appointment.urgency === 'Extremamente Urgente' && (
              <AlertTriangle className="w-3 h-3 mr-1 text-rose-600 inline" />
            )}
            {appointment.urgency}
          </Badge>
        </div>

        {/* Sector Badge */}
        <Badge
          variant="outline"
          className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${getSectorColor(
            appointment.sector,
          )}`}
        >
          {appointment.sector}
        </Badge>
      </div>

      {/* Item Title / Content */}
      <h4 className="text-sm font-semibold text-slate-900 leading-snug mb-1.5 line-clamp-3">
        {appointment.title}
      </h4>

      {/* Description (for full appointments) */}
      {appointment.description && (
        <p className="text-xs text-slate-500 line-clamp-2 mb-3 leading-relaxed">
          {appointment.description}
        </p>
      )}

      {/* Footer Info: Creator / Assignee + Date & Time */}
      <div className="flex items-center justify-between pt-2.5 mt-1 border-t border-slate-100 text-xs">
        {/* User identification */}
        <div className="flex items-center gap-2 min-w-0 pr-2">
          {displayUser ? (
            <>
              <Avatar className="w-6 h-6 ring-1 ring-slate-200 shrink-0">
                <AvatarImage
                  src={getAvatarUrl(displayUser.name, displayUser.name)}
                  alt={displayUser.name}
                />
                <AvatarFallback className="text-[10px] bg-slate-100 text-slate-700 font-bold">
                  {getInitials(displayUser.name)}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col min-w-0">
                <span
                  className="text-xs text-slate-700 font-medium truncate max-w-[110px]"
                  title={displayUser.name}
                >
                  {displayUser.name}
                </span>
                {isReminder && (
                  <span className="text-[9px] text-slate-400 leading-none">Criador</span>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-1 text-slate-400">
              <UserIcon className="w-3.5 h-3.5" />
              <span className="text-[11px]">Sem responsável</span>
            </div>
          )}
        </div>

        {/* Date & Time pill */}
        <div className="flex items-center gap-2 text-slate-700 font-medium shrink-0 bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
          <div className="flex items-center gap-1 text-[11px]">
            <Calendar className="w-3 h-3 text-slate-400" />
            <span>{dateInfo.dateText}</span>
          </div>
          <span className="text-slate-300">•</span>
          <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-800">
            <Clock className="w-3 h-3 text-indigo-500" />
            <span>{dateInfo.timeText}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
