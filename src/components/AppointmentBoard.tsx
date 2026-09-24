import React, { useState, useEffect, useCallback } from 'react'
import { appointmentService } from '@/services/dataService'
import { useAuth } from '@/context/AuthContext'
import { useRealtime } from '@/hooks/use-realtime'
import { AppointmentCard } from '@/components/AppointmentCard'
import { AppointmentModal } from '@/components/AppointmentModal'
import { ReminderModal } from '@/components/ReminderModal'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Plus,
  Flame,
  AlertCircle,
  Sparkles,
  Eye,
  Calendar,
  Clock,
  Mic,
  MicOff,
  Send,
  Sparkle,
  Radio,
  Bell,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useSpeechToText } from '@/hooks/use-speech-to-text'
import { toast } from '@/hooks/use-toast'
import type { AppointmentRecord, AppointmentStatus, AppointmentUrgency } from '@/types'
import { CheckCircle2, Clock3 } from 'lucide-react'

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
  const { currentUser, allUsers, allSectors, canViewSector, canViewItem } = useAuth()
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false)
  const [isReminderModalOpen, setIsReminderModalOpen] = useState<boolean>(false)
  const [selectedUrgencyForNew, setSelectedUrgencyForNew] =
    useState<AppointmentUrgency>('Pouco Urgente')
  const [selectedUrgencyForReminder, setSelectedUrgencyForReminder] =
    useState<AppointmentUrgency>('Pouco Urgente')
  const [appointmentToEdit, setAppointmentToEdit] = useState<AppointmentRecord | null>(null)
  const [sectorFilter, setSectorFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | AppointmentStatus>('all')

  // Quick capture states
  const [quickTitle, setQuickTitle] = useState('')
  const [quickUrgency, setQuickUrgency] = useState<AppointmentUrgency>('Pouco Urgente')
  const [quickDate, setQuickDate] = useState(() => new Date().toISOString().substring(0, 10))
  const [quickTime, setQuickTime] = useState('10:00')
  const [quickSaving, setQuickSaving] = useState(false)
  const [modalInitialDescription, setModalInitialDescription] = useState('')
  const [modalInitialTitle, setModalInitialTitle] = useState('')

  // Quick speech to text
  const {
    isListening: isQuickListening,
    isSupported: isSpeechSupported,
    startListening: startQuickListening,
    stopListening: stopQuickListening,
    toggleListening: toggleQuickListening,
    interimTranscript: quickInterimTranscript,
  } = useSpeechToText({
    lang: 'pt-BR',
    continuous: true,
    interimResults: true,
    onResult: (text, isFinal) => {
      if (isFinal) {
        setQuickTitle((prev) => {
          if (!prev.trim()) return text
          return `${prev} ${text}`
        })
      }
    },
    onError: (err) => {
      toast({
        title: 'Reconhecimento de Voz',
        description: err,
        variant: 'destructive',
      })
    },
  })

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!quickTitle.trim()) {
      toast({
        title: 'Informe o compromisso',
        description: 'Digite ou grave por voz o título ou descrição do compromisso.',
        variant: 'destructive',
      })
      return
    }

    if (isQuickListening) {
      stopQuickListening()
    }

    setQuickSaving(true)
    try {
      const dateIso =
        new Date(quickDate + 'T12:00:00Z').toISOString().replace('T', ' ').substring(0, 19) + 'Z'

      await appointmentService.create({
        title: quickTitle.trim(),
        description: '',
        assignee: currentUser?.id || undefined,
        created_by: currentUser?.id || undefined,
        item_type: 'compromisso',
        date: dateIso,
        time: quickTime || '10:00',
        urgency: quickUrgency,
        sector: currentUser?.sector || 'Marketing',
      })

      toast({
        title: 'Compromisso criado!',
        description: `"${quickTitle.trim()}" foi adicionado à coluna ${quickUrgency}.`,
      })

      setQuickTitle('')
      fetchAppointments()
    } catch (err: any) {
      console.error('Error creating quick appointment:', err)
      toast({
        title: 'Erro ao criar compromisso',
        description: err?.message || 'Falha ao salvar o compromisso rápido.',
        variant: 'destructive',
      })
    } finally {
      setQuickSaving(false)
    }
  }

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
  }, [fetchAppointments, currentUser?.id, currentUser?.sector, currentUser?.role])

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

  // Visibility Filter:
  // Gestor: vê tudo (respeitando o filtro de setor caso selecionado)
  // Colaborador: SEMPRE vê:
  //   (a) itens criados pelo próprio usuário (created_by === currentUser.id)
  //   (b) itens atribuídos a ele como responsável (assignee === currentUser.id)
  //   (c) itens de colegas do mesmo setor (canViewSector(a.sector))
  const visibleAppointments = appointments
    .filter((a) => {
      if (!currentUser) return true

      if (currentUser.role === 'gestor') {
        if (sectorFilter !== 'all' && a.sector !== sectorFilter) return false
        return true
      }

      // Regra do colaborador: criado por ele, atribuído a ele, ou do seu setor
      return canViewItem(a)
    })
    .filter((a) => {
      if (statusFilter === 'all') return true
      const currentStatus = a.status || 'Pendente'
      return currentStatus === statusFilter
    })

  // Permission helper: collaborator can only alter their own appointments (assigned to them or created by them), gestor can alter any
  const canUserEditAppointment = (appointment: AppointmentRecord): boolean => {
    if (!currentUser) return false
    if (currentUser.role === 'gestor') return true
    return appointment.assignee === currentUser.id || appointment.created_by === currentUser.id
  }

  // Handle direct status change from card buttons
  const handleStatusChange = async (appointmentId: string, newStatus: AppointmentStatus) => {
    const targetAppointment = appointments.find((a) => a.id === appointmentId)
    if (!targetAppointment) return

    if (!canUserEditAppointment(targetAppointment)) {
      toast({
        title: 'Permissão negada',
        description:
          'Você só pode alterar o status de compromissos atribuídos a você ou criados por você.',
        variant: 'destructive',
      })
      return
    }

    // Optimistic UI update
    setAppointments((prev) =>
      prev.map((a) => (a.id === appointmentId ? { ...a, status: newStatus } : a)),
    )

    try {
      await appointmentService.updateStatus(appointmentId, newStatus)
      toast({
        title:
          newStatus === 'Finalizado'
            ? 'Compromisso Finalizado'
            : newStatus === 'Adiado'
              ? 'Compromisso Adiado'
              : 'Status redefinido para Pendente',
        description: `"${targetAppointment.title}" foi marcado como ${newStatus}.`,
      })
    } catch (err: any) {
      console.error('Error updating status:', err)
      // Rollback on error
      fetchAppointments()
      toast({
        title: 'Erro ao atualizar status',
        description: err?.message || 'Não foi possível atualizar o status do compromisso.',
        variant: 'destructive',
      })
    }
  }

  const openNewAppointmentModal = (
    urgency: AppointmentUrgency = 'Pouco Urgente',
    initialDesc: string = '',
    initialTit: string = '',
  ) => {
    setAppointmentToEdit(null)
    setSelectedUrgencyForNew(urgency)
    setModalInitialDescription(initialDesc)
    setModalInitialTitle(initialTit)
    setIsModalOpen(true)
  }

  const openNewReminderModal = (urgency: AppointmentUrgency = 'Pouco Urgente') => {
    setSelectedUrgencyForReminder(urgency)
    setIsReminderModalOpen(true)
  }

  const handleEditAppointment = (appointment: AppointmentRecord) => {
    setAppointmentToEdit(appointment)
    setSelectedUrgencyForNew(appointment.urgency)
    setModalInitialDescription(appointment.description || '')
    setModalInitialTitle(appointment.title || '')
    setIsModalOpen(true)
  }

  return (
    <div className="space-y-6">
      {/* Quick Capture Bar for Voice and Text */}
      <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 rounded-2xl p-4 sm:p-5 text-white shadow-lg border border-indigo-700/50">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-indigo-500/30 text-indigo-300 border border-indigo-400/30">
                <Mic className="w-4 h-4" />
              </span>
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                Captura Rápida de Compromissos
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Voz & Texto
                </span>
              </h3>
            </div>
            <p className="text-xs text-indigo-200/90 leading-relaxed max-w-2xl">
              Fale pelo microfone ou digite rapidamente para agendar diretamente na coluna de
              urgência correspondente.
            </p>
          </div>

          {/* Quick Voice / Text Input Form */}
          <form
            onSubmit={handleQuickCreate}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto"
          >
            {/* Urgency Selector */}
            <Select
              value={quickUrgency}
              onValueChange={(val) => setQuickUrgency(val as AppointmentUrgency)}
            >
              <SelectTrigger className="w-full sm:w-44 bg-indigo-950/80 border-indigo-600/60 text-white text-xs h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Pouco Urgente">Pouco Urgente</SelectItem>
                <SelectItem value="Urgente">Urgente</SelectItem>
                <SelectItem value="Extremamente Urgente">Extremamente Urgente</SelectItem>
              </SelectContent>
            </Select>

            {/* Input with Voice Button Attached */}
            <div className="relative flex-1 sm:min-w-[280px]">
              <Input
                placeholder={
                  isQuickListening
                    ? 'Ouvindo sua fala em tempo real...'
                    : 'Título ou pauta do compromisso...'
                }
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                className={`h-10 pr-10 bg-indigo-950/80 border-indigo-600/60 text-white placeholder:text-indigo-300/60 text-sm focus-visible:ring-indigo-400 ${
                  isQuickListening
                    ? 'border-rose-400 ring-2 ring-rose-400 bg-rose-950/40 animate-pulse'
                    : ''
                }`}
              />
              {isSpeechSupported ? (
                <button
                  type="button"
                  onClick={toggleQuickListening}
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center transition-all ${
                    isQuickListening
                      ? 'bg-rose-600 text-white animate-pulse shadow-md shadow-rose-600/50'
                      : 'text-indigo-300 hover:text-white hover:bg-indigo-700/60'
                  }`}
                  title={isQuickListening ? 'Parar gravação' : 'Falar compromisso por voz'}
                >
                  {isQuickListening ? (
                    <MicOff className="w-3.5 h-3.5" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                </button>
              ) : null}
            </div>

            {/* Submit Quick Button */}
            <Button
              type="submit"
              disabled={quickSaving || !quickTitle.trim()}
              className="h-10 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs gap-1.5 px-4 shadow-sm"
            >
              <Send className="w-3.5 h-3.5" />
              Agendar Rápido
            </Button>
          </form>
        </div>

        {/* Live speech feedback if recording */}
        {isQuickListening && quickInterimTranscript && (
          <div className="mt-3 p-2 bg-indigo-950/90 rounded-lg border border-rose-500/50 text-xs flex items-center gap-2 text-rose-200 animate-fade-in">
            <Radio className="w-4 h-4 text-rose-400 animate-spin" />
            <span className="font-semibold text-rose-300">Capturando: </span>
            <span className="italic text-white">"{quickInterimTranscript}"</span>
          </div>
        )}
      </div>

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
            <span>
              Regra ativa:{' '}
              {currentUser?.role === 'gestor'
                ? 'Visão Global Completa (Gestor)'
                : `Visão Restrita ao Setor ${currentUser?.sector || 'Geral'}`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
          {currentUser?.role === 'gestor' && (
            <div className="flex items-center bg-slate-100 p-1 rounded-lg text-xs font-medium text-slate-600 flex-wrap gap-1">
              <button
                onClick={() => setSectorFilter('all')}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  sectorFilter === 'all'
                    ? 'bg-white text-indigo-700 shadow-xs font-semibold'
                    : 'hover:text-slate-900'
                }`}
              >
                Todos Setores
              </button>
              {allSectors.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSectorFilter(s.name)}
                  className={`px-2.5 py-1 rounded-md transition-all ${
                    sectorFilter === s.name
                      ? 'bg-white text-indigo-700 shadow-xs font-semibold'
                      : 'hover:text-slate-900'
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}

          {/* Quick Status Filter Pill Selector */}
          <div className="flex items-center bg-slate-100 p-1 rounded-lg text-xs font-medium text-slate-600 flex-wrap gap-1">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1 rounded-md transition-all ${
                statusFilter === 'all'
                  ? 'bg-white text-indigo-700 shadow-xs font-semibold'
                  : 'hover:text-slate-900'
              }`}
            >
              Todos Status
            </button>
            <button
              onClick={() => setStatusFilter('Pendente')}
              className={`px-2.5 py-1 rounded-md transition-all ${
                statusFilter === 'Pendente'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'hover:text-slate-900'
              }`}
            >
              Pendentes
            </button>
            <button
              onClick={() => setStatusFilter('Finalizado')}
              className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1 ${
                statusFilter === 'Finalizado'
                  ? 'bg-white text-emerald-700 shadow-xs font-semibold'
                  : 'hover:text-emerald-700'
              }`}
            >
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              Finalizados
            </button>
            <button
              onClick={() => setStatusFilter('Adiado')}
              className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1 ${
                statusFilter === 'Adiado'
                  ? 'bg-white text-amber-700 shadow-xs font-semibold'
                  : 'hover:text-amber-700'
              }`}
            >
              <Clock3 className="w-3 h-3 text-amber-600" />
              Adiados
            </button>
          </div>

          {/* Novo Lembrete Button (Fast, minimal capture) */}
          <Button
            onClick={() => openNewReminderModal('Pouco Urgente')}
            className="bg-amber-600 hover:bg-amber-700 text-white shadow-sm gap-1.5 font-semibold text-sm transition-all hover:shadow"
          >
            <Bell className="w-4 h-4" />
            Novo Lembrete
          </Button>

          {/* Novo Compromisso Button (Full schedule form) */}
          <Button
            onClick={() => openNewAppointmentModal('Pouco Urgente')}
            className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm gap-1.5 font-semibold text-sm transition-all hover:shadow"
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
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openNewReminderModal(col.urgency)}
                      className="h-7 w-7 text-amber-700 hover:text-amber-900 hover:bg-amber-100/70 rounded-lg"
                      title={`Novo Lembrete em ${col.label}`}
                    >
                      <Bell className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openNewAppointmentModal(col.urgency)}
                      className="h-7 w-7 text-slate-600 hover:text-slate-900 hover:bg-white/80 rounded-lg"
                      title={`Novo Compromisso em ${col.label}`}
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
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
                      canEdit={canUserEditAppointment(app)}
                      onStatusChange={handleStatusChange}
                      onClick={() => handleEditAppointment(app)}
                    />
                  ))
                ) : (
                  <div
                    onClick={() => openNewReminderModal(col.urgency)}
                    className="flex flex-col items-center justify-center py-12 px-4 border-2 border-dashed border-slate-200 rounded-xl text-center text-slate-400 hover:border-amber-300 hover:text-amber-700 hover:bg-white/40 cursor-pointer transition-all"
                  >
                    <div className="flex items-center gap-1.5 mb-1 opacity-60">
                      <Bell className="w-4 h-4 text-amber-600" />
                      <Plus className="w-4 h-4 text-indigo-600" />
                    </div>
                    <p className="text-xs font-medium">Nenhum compromisso ou lembrete</p>
                    <span className="text-[11px] text-slate-400">
                      Clique para criar um lembrete
                    </span>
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
          setModalInitialDescription('')
          setModalInitialTitle('')
        }}
        onSuccess={fetchAppointments}
        initialUrgency={selectedUrgencyForNew}
        appointmentToEdit={appointmentToEdit}
        initialDescription={modalInitialDescription}
        initialTitle={modalInitialTitle}
      />

      {/* Quick Reminder Modal */}
      <ReminderModal
        isOpen={isReminderModalOpen}
        onClose={() => setIsReminderModalOpen(false)}
        onSuccess={fetchAppointments}
        initialUrgency={selectedUrgencyForReminder}
      />
    </div>
  )
}
