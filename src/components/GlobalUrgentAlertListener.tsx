import React, { useState, useEffect } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useRealtime } from '@/hooks/use-realtime'
import { soundNotifier } from '@/lib/soundNotifier'
import { getAvatarUrl, getInitials, getSectorColor } from '@/lib/formatters'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Flame,
  AlertTriangle,
  X,
  Volume2,
  BellRing,
  Building2,
  Clock,
  Sparkles,
} from 'lucide-react'
import type { AppointmentRecord } from '@/types'

interface UrgentAlertItem {
  id: string
  title: string
  authorName: string
  sector: string
  createdTime: string
  itemType: 'compromisso' | 'lembrete'
}

export const GlobalUrgentAlertListener: React.FC = () => {
  const { currentUser, canViewSector, allUsers } = useAuth()
  const [activeAlerts, setActiveAlerts] = useState<UrgentAlertItem[]>([])

  // Listen to realtime creations or updates on appointments collection
  useRealtime<AppointmentRecord>('appointments', (event) => {
    if (event.action === 'create' || event.action === 'update') {
      const rec = event.record
      if (rec.urgency === 'Extremamente Urgente') {
        // Check visibility: Manager sees everything; collaborator sees only their sector
        if (!canViewSector(rec.sector)) {
          return
        }

        // Determine who created/is assigned
        const authorId = rec.created_by || rec.assignee
        const userObj = allUsers.find((u) => u.id === authorId)
        const authorName =
          userObj?.name ||
          (rec.expand?.created_by?.name ?? rec.expand?.assignee?.name) ||
          (currentUser?.id === authorId ? currentUser.name : 'Equipe')

        const isReminder = rec.item_type === 'lembrete'

        const newAlert: UrgentAlertItem = {
          id: `${rec.id}-${Date.now()}`,
          title: rec.title,
          authorName,
          sector: rec.sector,
          createdTime: new Date().toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          itemType: isReminder ? 'lembrete' : 'compromisso',
        }

        // Play audio alert
        soundNotifier.playUrgentAlert()

        // Push to active alerts banner
        setActiveAlerts((prev) => {
          // Avoid exact duplicates in banner list
          if (prev.some((a) => a.title === newAlert.title && a.sector === newAlert.sector)) {
            return prev
          }
          return [newAlert, ...prev.slice(0, 2)]
        })
      }
    }
  })

  const dismissAlert = (id: string) => {
    setActiveAlerts((prev) => prev.filter((a) => a.id !== id))
  }

  if (activeAlerts.length === 0) return null

  return (
    <aside
      aria-label="Notificações de urgência crítica"
      className="fixed top-4 right-4 z-50 flex flex-col gap-3 max-w-md w-[calc(100vw-2rem)] pointer-events-auto"
    >
      {activeAlerts.map((alert) => (
        <div
          key={alert.id}
          className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-rose-950 via-rose-900 to-slate-950 text-white p-4 shadow-2xl border-2 border-rose-500/80 animate-in slide-in-from-top-4 duration-300 ring-4 ring-rose-500/20"
        >
          {/* Top pulse light effect */}
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 via-rose-500 to-red-600 animate-pulse" />

          <div className="flex items-start gap-3">
            {/* Alarm Icon */}
            <div className="p-2.5 rounded-xl bg-rose-600/30 text-rose-300 border border-rose-500/40 shrink-0 animate-bounce">
              <Flame className="w-5 h-5 text-rose-400" />
            </div>

            <div className="flex-1 min-w-0 pr-6">
              {/* Header Badges */}
              <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-500 text-white shadow-xs animate-pulse">
                  <AlertTriangle className="w-3 h-3" />
                  {alert.itemType === 'lembrete' ? 'Lembrete Crítico' : 'Compromisso Crítico'}
                </span>

                <Badge
                  variant="outline"
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-white/10 text-rose-200 border-rose-400/30`}
                >
                  Setor {alert.sector}
                </Badge>

                <span className="text-[10px] text-rose-300/80 flex items-center gap-1 ml-auto">
                  <Clock className="w-3 h-3" />
                  {alert.createdTime}
                </span>
              </div>

              {/* Title / Content */}
              <p className="text-sm font-bold text-white leading-snug line-clamp-3 mb-2">
                "{alert.title}"
              </p>

              {/* Creator Info */}
              <div className="flex items-center justify-between text-xs pt-2 border-t border-rose-800/60">
                <div className="flex items-center gap-1.5 text-rose-200">
                  <Avatar className="w-5 h-5 ring-1 ring-rose-400">
                    <AvatarImage src={getAvatarUrl(alert.authorName, alert.authorName)} />
                    <AvatarFallback className="text-[9px] bg-rose-900 text-white font-bold">
                      {getInitials(alert.authorName)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="font-semibold text-white truncate max-w-[140px]">
                    {alert.authorName}
                  </span>
                  <span className="text-[11px] text-rose-300/80">(Criador)</span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => soundNotifier.playUrgentAlert()}
                    className="p-1 rounded-md text-rose-300 hover:text-white hover:bg-rose-800/40 transition-colors"
                    title="Tocar aviso sonoro novamente"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => dismissAlert(alert.id)}
                    className="h-6 px-2 text-[11px] font-semibold text-rose-200 hover:text-white hover:bg-rose-800/50 rounded-md"
                  >
                    Ciente
                  </Button>
                </div>
              </div>
            </div>

            {/* Dismiss X button */}
            <button
              onClick={() => dismissAlert(alert.id)}
              className="absolute top-2.5 right-2.5 p-1 rounded-lg text-rose-300/70 hover:text-white hover:bg-rose-800/60 transition-colors"
              title="Fechar alerta"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ))}
    </aside>
  )
}
