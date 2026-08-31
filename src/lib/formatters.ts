import React from 'react'
import { format, isPast, isToday, isTomorrow, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Calendar, User, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react'
import type { TaskRecord, AppointmentRecord, UserRecord } from '@/types'

// Generate avatar url with Curling CDN as per instructions
export function getAvatarUrl(name?: string, seed?: string) {
  const safeSeed = seed || name || 'default'
  return `https://img.usecurling.com/ppl/128?seed=${encodeURIComponent(safeSeed)}`
}

export function getInitials(name?: string) {
  if (!name) return 'U'
  const parts = name.trim().split(' ')
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function formatDeadline(dateStr?: string) {
  if (!dateStr) return null
  try {
    const cleanStr = dateStr.replace(' ', 'T')
    const date = parseISO(cleanStr)
    const isOverdue = isPast(date) && !isToday(date)

    let relativeLabel = format(date, "dd 'de' MMM", { locale: ptBR })
    if (isToday(date)) relativeLabel = 'Hoje'
    else if (isTomorrow(date)) relativeLabel = 'Amanhã'

    return {
      formatted: relativeLabel,
      fullDate: format(date, 'dd/MM/yyyy', { locale: ptBR }),
      isOverdue,
      isToday: isToday(date),
    }
  } catch (e) {
    return { formatted: dateStr, fullDate: dateStr, isOverdue: false, isToday: false }
  }
}

export function formatAppointmentDate(dateStr?: string, timeStr?: string) {
  if (!dateStr) return { dateText: '', timeText: timeStr || '' }
  try {
    const cleanStr = dateStr.replace(' ', 'T')
    const date = parseISO(cleanStr)
    let dateText = format(date, "dd 'de' MMM", { locale: ptBR })
    if (isToday(date)) dateText = 'Hoje'
    else if (isTomorrow(date)) dateText = 'Amanhã'

    return {
      dateText,
      fullDate: format(date, 'dd/MM/yyyy', { locale: ptBR }),
      timeText: timeStr || '09:00',
      isToday: isToday(date),
    }
  } catch (e) {
    return { dateText: dateStr, fullDate: dateStr, timeText: timeStr || '' }
  }
}

export function getSectorColor(sector: string) {
  switch (sector) {
    case 'Marketing':
      return 'bg-purple-100 text-purple-700 border-purple-200'
    case 'TI':
      return 'bg-emerald-100 text-emerald-700 border-emerald-200'
    case 'Gestão':
      return 'bg-indigo-100 text-indigo-700 border-indigo-200'
    case 'Fiscal':
      return 'bg-amber-100 text-amber-700 border-amber-200'
    case 'Contábil':
      return 'bg-blue-100 text-blue-700 border-blue-200'
    case 'RH':
      return 'bg-rose-100 text-rose-700 border-rose-200'
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200'
  }
}

export function getUrgencyStyle(urgency: string) {
  switch (urgency) {
    case 'Pouco Urgente':
      return {
        bg: 'bg-sky-50/70 hover:bg-sky-50',
        border: 'border-sky-200 hover:border-sky-300',
        badge: 'bg-sky-100 text-sky-800 border-sky-300',
        indicator: 'bg-sky-500',
        text: 'text-sky-700',
        accentBar: 'border-l-sky-500',
      }
    case 'Urgente':
      return {
        bg: 'bg-amber-50/70 hover:bg-amber-50',
        border: 'border-amber-200 hover:border-amber-300',
        badge: 'bg-amber-100 text-amber-800 border-amber-300',
        indicator: 'bg-amber-500',
        text: 'text-amber-700',
        accentBar: 'border-l-amber-500',
      }
    case 'Extremamente Urgente':
      return {
        bg: 'bg-rose-50/70 hover:bg-rose-50',
        border: 'border-rose-200 hover:border-rose-300',
        badge: 'bg-rose-100 text-rose-800 border-rose-300',
        indicator: 'bg-rose-600',
        text: 'text-rose-700',
        accentBar: 'border-l-rose-600',
      }
    default:
      return {
        bg: 'bg-white hover:bg-slate-50',
        border: 'border-slate-200 hover:border-slate-300',
        badge: 'bg-slate-100 text-slate-800 border-slate-300',
        indicator: 'bg-slate-400',
        text: 'text-slate-700',
        accentBar: 'border-l-slate-400',
      }
  }
}
