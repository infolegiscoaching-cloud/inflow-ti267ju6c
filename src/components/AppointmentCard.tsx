import React, { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu'
import {
  Calendar,
  Clock,
  AlertTriangle,
  User as UserIcon,
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock3,
  RotateCcw,
  ChevronDown,
  Loader2,
} from 'lucide-react'
import type { AppointmentRecord, AppointmentStatus, UserRecord } from '@/types'
import { formatAppointmentDate, getSectorColor, getUrgencyStyle } from '@/lib/formatters'
import { UserAvatar } from '@/components/UserAvatar'

interface AppointmentCardProps {
  appointment: AppointmentRecord
  allUsers: UserRecord[]
  canEdit?: boolean
  onStatusChange?: (appointmentId: string, newStatus: AppointmentStatus) => Promise<void> | void
  onClick?: () => void
}

export const AppointmentCard: React.FC<AppointmentCardProps> = ({
  appointment,
  allUsers,
  canEdit = true,
  onStatusChange,
  onClick,
}) => {
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)
  const isReminder = appointment.item_type === 'lembrete'
  const status: AppointmentStatus = appointment.status || 'Pendente'

  // User resolution: created_by or assignee
  const displayUser =
    appointment.expand?.created_by ||
    appointment.expand?.assignee ||
    allUsers.find((u) => u.id === (appointment.created_by || appointment.assignee))

  const dateInfo = formatAppointmentDate(appointment.date, appointment.time)
  const urgencyStyle = getUrgencyStyle(appointment.urgency)

  const handleStatusClick = async (e: React.MouseEvent, newStatus: AppointmentStatus) => {
    e.stopPropagation()
    if (!onStatusChange || !canEdit || isUpdatingStatus || status === newStatus) return

    try {
      setIsUpdatingStatus(true)
      await onStatusChange(appointment.id, newStatus)
    } finally {
      setIsUpdatingStatus(false)
    }
  }

  // Visual highlight & container theme depending on status
  // Finalizado: green card highlight, clear badge
  // Adiado: amber/orange card highlight, indicating deferred/postponed
  // Pendente: standard card with urgency styling
  let containerStatusClasses = 'bg-[#161922] border-white/10'
  if (status === 'Finalizado') {
    containerStatusClasses =
      'bg-emerald-500/10 border-emerald-500/30 ring-1 ring-emerald-500/40 shadow-emerald-500/10'
  } else if (status === 'Adiado') {
    containerStatusClasses =
      'bg-amber-500/10 border-amber-500/30 ring-1 ring-amber-500/40 shadow-amber-500/10'
  }

  return (
    <div
      onClick={onClick}
      className={`relative rounded-xl p-4 border shadow-sm hover:shadow-md transition-all duration-200 border-l-4 cursor-pointer hover:border-[#D4AF37]/50 ${
        urgencyStyle.accentBar
      } ${containerStatusClasses} ${
        isReminder && status === 'Pendente' ? 'ring-1 ring-amber-400/20' : ''
      }`}
    >
      {/* Top Header: Type badge + Urgency tag + Status Badge + Sector */}
      <div className="flex items-center justify-between gap-1.5 mb-2.5 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Item Type Badge */}
          {isReminder ? (
            <Badge
              variant="outline"
              className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border-amber-500/30 flex items-center gap-1"
            >
              <Bell className="w-3 h-3 text-amber-400" />
              Lembrete
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#0F111A] text-[#CBD5E1] border-white/10 flex items-center gap-1"
            >
              <CalendarDays className="w-3 h-3 text-[#64748B]" />
              Compromisso
            </Badge>
          )}

          {/* Urgency Badge */}
          <Badge
            variant="outline"
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${urgencyStyle.badge}`}
          >
            {appointment.urgency === 'Extremamente Urgente' && (
              <AlertTriangle className="w-3 h-3 mr-1 text-rose-400 inline" />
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

      {/* Prominent Status Stamp / Badge (Selo em destaque) */}
      <div className="mb-2 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          {status === 'Finalizado' && (
            <Badge
              variant="outline"
              className="bg-emerald-600 text-white font-bold text-xs px-2.5 py-0.5 rounded-full border-emerald-600 shadow-sm flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Finalizado
            </Badge>
          )}

          {status === 'Adiado' && (
            <Badge
              variant="outline"
              className="bg-amber-500 text-white font-bold text-xs px-2.5 py-0.5 rounded-full border-amber-500 shadow-sm flex items-center gap-1.5"
            >
              <Clock3 className="w-3.5 h-3.5" />
              Adiado (Para depois)
            </Badge>
          )}

          {status === 'Pendente' && (
            <Badge
              variant="outline"
              className="bg-[#0F111A] text-[#CBD5E1] font-medium text-[11px] px-2 py-0.5 rounded-full border-white/10 flex items-center gap-1"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#64748B]" />
              Pendente
            </Badge>
          )}
        </div>

        {/* Quick status dropdown selector if user has permission to change */}
        {canEdit && (
          <div onClick={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isUpdatingStatus}
                  className="h-6 px-1.5 text-[11px] font-medium text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-[#1B1F2A] rounded gap-1"
                  title="Alterar status do compromisso"
                >
                  {isUpdatingStatus ? (
                    <Loader2 className="w-3 h-3 animate-spin text-[#D4AF37]" />
                  ) : (
                    <>
                      <span>Alterar</span>
                      <ChevronDown className="w-3 h-3 opacity-60" />
                    </>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-44 bg-[#1B1F2A] text-xs border border-white/10"
              >
                <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-[#CBD5E1]">
                  Definir Status
                </DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={(e) => handleStatusClick(e, 'Finalizado')}
                  className={`flex items-center gap-2 cursor-pointer ${
                    status === 'Finalizado'
                      ? 'bg-emerald-500/10 text-emerald-400 font-semibold'
                      : ''
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Finalizado</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={(e) => handleStatusClick(e, 'Adiado')}
                  className={`flex items-center gap-2 cursor-pointer ${
                    status === 'Adiado' ? 'bg-amber-500/10 text-amber-400 font-semibold' : ''
                  }`}
                >
                  <Clock3 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Adiado (Para depois)</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={(e) => handleStatusClick(e, 'Pendente')}
                  className={`flex items-center gap-2 cursor-pointer text-[#CBD5E1] ${
                    status === 'Pendente' ? 'bg-[#0F111A] font-semibold' : ''
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#64748B]" />
                  <span>Voltar para Pendente</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {/* Item Title / Content */}
      <h4
        className={`text-sm font-semibold leading-snug mb-1.5 line-clamp-3 ${
          status === 'Finalizado'
            ? 'text-emerald-400 line-through opacity-85'
            : status === 'Adiado'
              ? 'text-amber-400'
              : 'text-[#F8FAFC]'
        }`}
      >
        {appointment.title}
      </h4>

      {/* Description */}
      {appointment.description && (
        <p
          className={`text-xs line-clamp-2 mb-3 leading-relaxed ${
            status === 'Finalizado'
              ? 'text-emerald-400/80'
              : status === 'Adiado'
                ? 'text-amber-400/80'
                : 'text-[#CBD5E1]'
          }`}
        >
          {appointment.description}
        </p>
      )}

      {/* Quick Action Buttons for Status (Finalizado / Adiado) */}
      {canEdit && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-1.5 my-2.5 pt-2 border-t border-white/10"
        >
          <Button
            type="button"
            size="sm"
            disabled={isUpdatingStatus}
            onClick={(e) =>
              handleStatusClick(e, status === 'Finalizado' ? 'Pendente' : 'Finalizado')
            }
            className={`flex-1 h-7 text-xs font-semibold rounded-lg gap-1.5 transition-all shadow-xs ${
              status === 'Finalizado'
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-1 ring-emerald-500'
                : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 hover:text-emerald-300'
            }`}
            title={
              status === 'Finalizado'
                ? 'Clique para desmarcar e voltar para pendente'
                : 'Marcar como Finalizado'
            }
          >
            {isUpdatingStatus && status !== 'Finalizado' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            <span>{status === 'Finalizado' ? 'Finalizado' : 'Finalizar'}</span>
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={isUpdatingStatus}
            onClick={(e) => handleStatusClick(e, status === 'Adiado' ? 'Pendente' : 'Adiado')}
            className={`flex-1 h-7 text-xs font-semibold rounded-lg gap-1.5 transition-all shadow-xs ${
              status === 'Adiado'
                ? 'bg-amber-600 hover:bg-amber-700 text-white ring-1 ring-amber-500'
                : 'bg-amber-500/10 text-amber-400 border border-amber-500/30 hover:bg-amber-500/20 hover:text-amber-300'
            }`}
            title={
              status === 'Adiado'
                ? 'Clique para desmarcar e voltar para pendente'
                : 'Marcar como Adiado (ficou para depois)'
            }
          >
            {isUpdatingStatus && status !== 'Adiado' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Clock3 className="w-3.5 h-3.5" />
            )}
            <span>{status === 'Adiado' ? 'Adiado' : 'Adiar'}</span>
          </Button>

          {status !== 'Pendente' && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isUpdatingStatus}
              onClick={(e) => handleStatusClick(e, 'Pendente')}
              className="h-7 w-7 text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-[#1B1F2A] rounded-lg shrink-0"
              title="Voltar para status Pendente"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      )}

      {/* Footer Info: Creator / Assignee + Date & Time */}
      <div
        className={`flex items-center justify-between pt-2.5 mt-1 border-t text-xs ${
          status === 'Finalizado'
            ? 'border-emerald-500/20'
            : status === 'Adiado'
              ? 'border-amber-500/20'
              : 'border-white/10'
        }`}
      >
        {/* User identification */}
        <div className="flex items-center gap-2 min-w-0 pr-2">
          {displayUser ? (
            <>
              <UserAvatar
                user={displayUser}
                name={displayUser.name}
                className="w-6 h-6 ring-1 ring-white/10 shrink-0"
                fallbackClassName="text-[10px] font-bold"
              />
              <div className="flex flex-col min-w-0">
                <span
                  className="text-xs text-[#F8FAFC] font-medium truncate max-w-[110px]"
                  title={displayUser.name}
                >
                  {displayUser.name}
                </span>
                {isReminder && (
                  <span className="text-[9px] text-[#64748B] leading-none">Criador</span>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-1 text-[#64748B]">
              <UserIcon className="w-3.5 h-3.5" />
              <span className="text-[11px]">Sem responsável</span>
            </div>
          )}
        </div>

        {/* Date & Time pill */}
        <div
          className={`flex items-center gap-2 font-medium shrink-0 px-2 py-1 rounded-md border ${
            status === 'Finalizado'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
              : status === 'Adiado'
                ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                : 'bg-[#0F111A] border-white/10 text-[#CBD5E1]'
          }`}
        >
          <div className="flex items-center gap-1 text-[11px]">
            <Calendar className="w-3 h-3 opacity-60" />
            <span>{dateInfo.dateText}</span>
          </div>
          <span className="opacity-40">•</span>
          <div className="flex items-center gap-1 text-[11px] font-semibold">
            <Clock className="w-3 h-3 text-[#D4AF37]" />
            <span>{dateInfo.timeText}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
