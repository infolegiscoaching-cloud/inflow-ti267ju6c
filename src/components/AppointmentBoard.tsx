import React, { useState, useEffect, useCallback } from 'react'
import { appointmentService } from '@/services/dataService'
import { useAuth } from '@/context/AuthContext'
import { useRealtime } from '@/hooks/use-realtime'
import { AppointmentCard } from '@/components/AppointmentCard'
import { AppointmentModal } from '@/components/AppointmentModal'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Plus, Flame, AlertCircle, Sparkles, Eye, Calendar, Clock } from 'lucide-react'
import type { AppointmentRecord, AppointmentUrgency } from '@/types'

const URGENCY_COLUMNS: {
  urgency: AppointmentUrgency
  label: string
  icon: any
  description: string
  color: string
  bgHeader: string
  dotColor: string
}[] = [
  {
    urgency: 'Pouco Urgente',
    label: 'Pouco Urgente',
    icon: Sparkles,
    description: 'Demandas rotineiras, alinhamentos e planejamento',
    color: 'text-sky-700',
    bgHeader: 'bg-sky-50 text-sky-900 border-sky-200',
    dotColor: 'bg-sky-500',
  },
  {
    urgency: 'Urgente',
    label: 'Urgente',
    icon: AlertCircle,
    description: 'Prazos próximos e reuniões de alinhamento prioritário',
    color: 'text-amber-700',
    bgHeader: 'bg-amber-50 text-amber-900 border-amber-200',
    dotColor: 'bg-amber-500',
  },
  {
    urgency: 'Extremamente Urgente',
    label: 'Extremamente Urgente',
    icon: Flame,
    description: 'Incidentes, war rooms e decisões imediatas da diretoria',
    color: 'text-rose-700',
    bgHeader: 'bg-rose-50 text-rose-900 border-rose-200',
    dotColor: 'bg-rose-600',
  },
]

export const AppointmentBoard: React.FC = () => {
  const { currentUser, activePersona, allUsers, canViewSector } = useAuth()
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false)
  const [selectedUrgencyForNew, setSelectedUrgencyForNew] =
    useState<AppointmentUrgency>('Pouco Urgente')
  const [appointmentToEdit, setAppointmentToEdit] = useState<AppointmentRecord | null>(null)
  const [sectorFilter, setSectorFilter] = useState<string>('all')

  const fetchAppointments = useCallback(async () => {
    try {
      const records = await appointmentService.getAll()
      setAppointments(records)
    } catch (err) {
      console.error('Failed to load appointments:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAppointments()
  }, [fetchAppointments, activePersona])

  // Real-time synchronization
  useRealtime<AppointmentRecord>('appointments', (event) => {
    if (event.action === 'create') {
      setAppointments((prev) => {
        if (prev.some((a) => a.id === event.record.id)) return prev
        return [...prev, event.record]
      })
    } else if (event.action === 'update') {
      setAppointments((prev) =>
        prev.map((a) => (a.id === event.record.id ? { ...a, ...event.record } : a)),
      )
    } else if (event.action === 'delete') {
      setAppointments((prev) => prev.filter((a) => a.id !== event.record.id))
    }
  })

  // Visibility Filter (Role + Sector)
  const visibleAppointments = appointments.filter((a) => {
    if (!canViewSector(a.sector)) return false
    if (sectorFilter !== 'all' && a.sector !== sectorFilter) return false
    return true
  })

  const openNewAppointmentModal = (urgency: AppointmentUrgency = 'Pouco Urgente') => {
    setAppointmentToEdit(null)
    setSelectedUrgencyForNew(urgency)
    setIsModalOpen(true)
  }

  const handleEditAppointment = (appointment: AppointmentRecord) => {
    setAppointmentToEdit(appointment)
    setSelectedUrgencyForNew(appointment.urgency)
    setIsModalOpen(true)
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Agenda de Compromissos
            </h2>
            <Badge variant="outline" className="bg-sky-50 text-sky-700 border-sky-200 font-medium">
              Por Urgência
            </Badge>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Eye className="w-3.5 h-3.5 text-slate-400" />
            <span>Regra ativa: {activePersona.visibilityDescription}</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
          {currentUser?.role === 'gestor' && (
            <div className="flex items-center bg-slate-100 p-1 rounded-lg text-xs font-medium text-slate-600">
              <button
                onClick={() => setSectorFilter('all')}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  sectorFilter === 'all'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'hover:text-slate-900'
                }`}
              >
                Todos Setores
              </button>
              <button
                onClick={() => setSectorFilter('Marketing')}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  sectorFilter === 'Marketing'
                    ? 'bg-white text-purple-700 shadow-sm font-semibold'
                    : 'hover:text-slate-900'
                }`}
              >
                Marketing
              </button>
              <button
                onClick={() => setSectorFilter('TI')}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  sectorFilter === 'TI'
                    ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                    : 'hover:text-slate-900'
                }`}
              >
                TI
              </button>
              <button
                onClick={() => setSectorFilter('Gestão')}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  sectorFilter === 'Gestão'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'hover:text-slate-900'
                }`}
              >
                Gestão
              </button>
            </div>
          )}

          <Button
            onClick={() => openNewAppointmentModal('Pouco Urgente')}
            className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm gap-2 font-semibold text-sm transition-all hover:shadow"
          >
            <Plus className="w-4 h-4" />
            Novo Compromisso
          </Button>
        </div>
      </div>

      {/* 3 Urgency Columns */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
        {URGENCY_COLUMNS.map((col) => {
          const colAppointments = visibleAppointments.filter((a) => a.urgency === col.urgency)
          const Icon = col.icon

          return (
            <div
              key={col.urgency}
              className="flex flex-col rounded-2xl bg-slate-100/70 border border-slate-200/80 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)] min-h-[550px] p-3.5 transition-all"
            >
              {/* Column Header */}
              <div className={`p-3.5 rounded-xl border mb-3 shadow-sm ${col.bgHeader}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <span className={`w-2.5 h-2.5 rounded-full ${col.dotColor}`} />
                    <Icon className={`w-4 h-4 ${col.color}`} />
                    <span>{col.label}</span>
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-white/90 text-xs font-semibold text-slate-700 shadow-xs">
                      {colAppointments.length}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => openNewAppointmentModal(col.urgency)}
                    className="h-7 w-7 text-slate-600 hover:text-slate-900 hover:bg-white/80 rounded-lg"
                    title={`Adicionar em ${col.label}`}
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 opacity-90 leading-tight">
                  {col.description}
                </p>
              </div>

              {/* Cards List */}
              <div className="flex-1 space-y-3 overflow-y-auto max-h-[calc(100vh-300px)] pr-0.5">
                {loading ? (
                  <div className="space-y-3 py-4">
                    <div className="h-28 bg-white/60 rounded-xl animate-pulse" />
                    <div className="h-28 bg-white/60 rounded-xl animate-pulse" />
                  </div>
                ) : colAppointments.length > 0 ? (
                  colAppointments.map((app) => (
                    <AppointmentCard
                      key={app.id}
                      appointment={app}
                      allUsers={allUsers}
                      onClick={() => handleEditAppointment(app)}
                    />
                  ))
                ) : (
                  <div
                    onClick={() => openNewAppointmentModal(col.urgency)}
                    className="flex flex-col items-center justify-center py-12 px-4 border-2 border-dashed border-slate-200 rounded-xl text-center text-slate-400 hover:border-indigo-300 hover:text-indigo-600 hover:bg-white/40 cursor-pointer transition-all"
                  >
                    <Plus className="w-6 h-6 mb-1 opacity-50" />
                    <p className="text-xs font-medium">Nenhum compromisso</p>
                    <span className="text-[11px] text-slate-400">Clique para agendar</span>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Appointment Creation & Edit Modal */}
      <AppointmentModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setAppointmentToEdit(null)
        }}
        onSuccess={fetchAppointments}
        initialUrgency={selectedUrgencyForNew}
        appointmentToEdit={appointmentToEdit}
      />
    </div>
  )
}
