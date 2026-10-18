import React, { useState, useEffect, useCallback, useMemo } from 'react'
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
    color: 'text-sky-400',
    bgHeader: 'bg-sky-500/10 text-sky-300 border-sky-500/20',
    dotColor: 'bg-sky-500',
  },
  {
    urgency: 'Urgente',
    label: 'Urgente',
    icon: AlertCircle,
    description: 'Prazos próximos e reuniões de alinhamento prioritário',
    color: 'text-amber-400',
    bgHeader: 'bg-amber-500/10 text-amber-300 border-amber-500/20',
    dotColor: 'bg-amber-500',
  },
  {
    urgency: 'Extremamente Urgente',
    label: 'Extremamente Urgente',
    icon: Flame,
    description: 'Incidentes, war rooms e decisões imediatas da diretoria',
    color: 'text-rose-400',
    bgHeader: 'bg-rose-500/10 text-rose-300 border-rose-500/20',
    dotColor: 'bg-rose-500',
  },
]

export const AppointmentBoard: React.FC = () => {
  const { currentUser, allUsers, allSectors, getUserSectors, canViewSector, canViewItem } =
    useAuth()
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

  const isGestor = currentUser?.role === 'gestor'
  const mySectors = useMemo(() => getUserSectors(currentUser), [currentUser, getUserSectors])
  const mySectorsNorm = useMemo(() => mySectors.map((s) => s.trim().toLowerCase()), [mySectors])

  // Visibility Filter:
  // Gestor: vê tudo (respeitando o filtro de setor caso selecionado)
  // Colaborador: SEMPRE vê:
  //   (a) itens criados pelo próprio usuário (created_by === currentUser.id)
  //   (b) itens atribuídos a ele como responsável (assignee === currentUser.id)
  //   (c) itens de colegas de qualquer um dos seus setores (canViewSector(a.sector))
  // Além disso, se o filtro de setor estiver selecionado, filtra pelo setor específico
  const visibleAppointments = appointments
    .filter((a) => {
      if (!currentUser) return true

      const itemSectorNorm = (a.sector || '').trim().toLowerCase()

      if (sectorFilter !== 'all') {
        if (itemSectorNorm !== sectorFilter.trim().toLowerCase()) return false
      }

      if (isGestor) {
        return true
      }

      // Regra do colaborador: criado por ele, atribuído a ele, ou dos seus setores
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
      <div className="bg-gradient-to-r from-[#0F111A] via-[#1B1F2A] to-[#0F111A] rounded-xl p-4 sm:p-5 text-[#F8FAFC] shadow-lg border border-white/10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30">
                <Mic className="w-4 h-4" />
              </span>
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                Captura Rápida de Compromissos
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Voz & Texto
                </span>
              </h3>
            </div>
            <p className="text-xs text-[#94A3B8] leading-relaxed max-w-2xl">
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
              <SelectTrigger className="w-full sm:w-44 bg-[#0B0C11] border-white/10 text-[#F8FAFC] text-xs h-10">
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
                className={`h-10 pr-10 bg-[#0B0C11] border-white/10 text-[#F8FAFC] placeholder:text-[#94A3B8]/60 text-sm focus-visible:ring-[#D4AF37]/50 ${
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
                      : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1B1F2A]'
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
              className="h-10 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs gap-1.5 px-4 shadow-sm shimmer-sheen"
            >
              <Send className="w-3.5 h-3.5" />
              Agendar Rápido
            </Button>
          </form>
        </div>

        {/* Live speech feedback if recording */}
        {isQuickListening && quickInterimTranscript && (
          <div className="mt-3 p-2 bg-[#0B0C11] rounded-lg border border-rose-500/50 text-xs flex items-center gap-2 text-rose-300 animate-fade-in">
            <Radio className="w-4 h-4 text-rose-400 animate-spin" />
            <span className="font-semibold text-rose-300">Capturando: </span>
            <span className="italic text-[#F8FAFC]">"{quickInterimTranscript}"</span>{' '}
          </div>
        )}
      </div>

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#161922] p-3 sm:p-4 rounded-xl border border-white/10 shadow-sm">
        <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
          <Eye className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
          <span>
            Regra ativa:{' '}
            <strong className="text-[#F8FAFC]">
              {isGestor
                ? 'Visão Global Completa (Gestor)'
                : mySectors.length > 1
                  ? `Visão Restrita aos Setores: ${mySectors.join(', ')}`
                  : `Visão Restrita ao Setor ${mySectors[0] || currentUser?.sector || 'Geral'}`}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
          {(isGestor || mySectors.length > 1) && (
            <div className="flex items-center bg-[#0F111A] p-1 rounded-lg text-xs font-medium text-[#94A3B8] border border-white/10 flex-wrap gap-1">
              <button
                onClick={() => setSectorFilter('all')}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  sectorFilter === 'all'
                    ? 'bg-[#1B1F2A] text-[#F8FAFC] shadow-xs font-semibold'
                    : 'hover:text-[#F8FAFC]'
                }`}
              >
                {isGestor ? 'Todos Setores' : 'Todos os meus setores'}
              </button>
              {(isGestor ? allSectors.map((s) => s.name) : mySectors).map((secName) => (
                <button
                  key={secName}
                  onClick={() => setSectorFilter(secName)}
                  className={`px-2.5 py-1 rounded-md transition-all ${
                    sectorFilter.trim().toLowerCase() === secName.trim().toLowerCase()
                      ? 'bg-[#1B1F2A] text-[#F8FAFC] shadow-xs font-semibold'
                      : 'hover:text-[#F8FAFC]'
                  }`}
                >
                  {secName}
                </button>
              ))}
            </div>
          )}

          {/* Quick Status Filter Pill Selector */}
          <div className="flex items-center bg-[#0F111A] p-1 rounded-lg text-xs font-medium text-[#94A3B8] border border-white/10 flex-wrap gap-1">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1 rounded-md transition-all ${
                statusFilter === 'all'
                  ? 'bg-[#1B1F2A] text-[#F8FAFC] shadow-xs font-semibold'
                  : 'hover:text-[#F8FAFC]'
              }`}
            >
              Todos Status
            </button>
            <button
              onClick={() => setStatusFilter('Pendente')}
              className={`px-2.5 py-1 rounded-md transition-all ${
                statusFilter === 'Pendente'
                  ? 'bg-[#1B1F2A] text-[#F8FAFC] shadow-xs font-semibold'
                  : 'hover:text-[#F8FAFC]'
              }`}
            >
              Pendentes
            </button>
            <button
              onClick={() => setStatusFilter('Finalizado')}
              className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1 ${
                statusFilter === 'Finalizado'
                  ? 'bg-[#1B1F2A] text-emerald-400 shadow-xs font-semibold'
                  : 'hover:text-emerald-400'
              }`}
            >
              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
              Finalizados
            </button>
            <button
              onClick={() => setStatusFilter('Adiado')}
              className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1 ${
                statusFilter === 'Adiado'
                  ? 'bg-[#1B1F2A] text-amber-400 shadow-xs font-semibold'
                  : 'hover:text-amber-400'
              }`}
            >
              <Clock3 className="w-3 h-3 text-amber-400" />
              Adiados
            </button>
          </div>

          {/* Novo Lembrete Button (Fast, minimal capture) */}
          <Button
            onClick={() => openNewReminderModal('Pouco Urgente')}
            className="bg-[#161922] hover:bg-[#1B1F2A] border border-white/10 hover:border-amber-500/40 text-[#F8FAFC] shadow-sm gap-1.5 font-semibold text-sm transition-all hover:shadow shrink-0 min-w-fit whitespace-nowrap"
            title="Criar novo lembrete rápido (+ Novo Lembrete)"
          >
            <Bell className="w-4 h-4 shrink-0" />
            <span className="shrink-0 whitespace-nowrap">Novo Lembrete</span>
          </Button>

          {/* Novo Compromisso Button (Full schedule form) */}
          <Button
            onClick={() => openNewAppointmentModal('Pouco Urgente')}
            className="shimmer-sheen bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] shadow-sm gap-1.5 font-semibold text-sm transition-all hover:shadow shrink-0 min-w-fit whitespace-nowrap"
            title="Criar novo compromisso na agenda (+ Novo Compromisso)"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="shrink-0 whitespace-nowrap">Novo Compromisso</span>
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
              className="flex flex-col rounded-xl bg-[#161922] border border-white/10 shadow-xs min-h-[550px] p-3.5 transition-all"
            >
              {/* Column Header */}
              <div className={`p-3.5 rounded-xl border mb-3 shadow-sm ${col.bgHeader}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <span className={`w-2.5 h-2.5 rounded-full ${col.dotColor}`} />
                    <Icon className={`w-4 h-4 ${col.color}`} />
                    <span>{col.label}</span>
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-[#0F111A] text-xs font-semibold text-[#F8FAFC] shadow-xs">
                      {colAppointments.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openNewReminderModal(col.urgency)}
                      className="h-7 w-7 text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 rounded-lg"
                      title={`Novo Lembrete em ${col.label}`}
                    >
                      <Bell className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openNewAppointmentModal(col.urgency)}
                      className="h-7 w-7 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1B1F2A] rounded-lg"
                      title={`Novo Compromisso em ${col.label}`}
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
                <p className="text-[11px] text-[#94A3B8] mt-1 opacity-90 leading-tight">
                  {col.description}
                </p>
              </div>

              {/* Cards List */}
              <div className="flex-1 space-y-3 overflow-y-auto max-h-[calc(100vh-300px)] pr-0.5">
                {loading ? (
                  <div className="space-y-3 py-4">
                    <div className="h-28 bg-[#0F111A] rounded-xl animate-pulse" />
                    <div className="h-28 bg-[#0F111A] rounded-xl animate-pulse" />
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
                    className="flex flex-col items-center justify-center py-12 px-4 border-2 border-dashed border-white/10 rounded-xl text-center text-[#94A3B8] hover:border-[#D4AF37]/50 hover:text-[#D4AF37] hover:bg-[#0F111A]/60 cursor-pointer transition-all"
                  >
                    <div className="flex items-center gap-1.5 mb-1 opacity-60">
                      <Bell className="w-4 h-4 text-amber-400" />
                      <Plus className="w-4 h-4 text-[#D4AF37]" />
                    </div>
                    <p className="text-xs font-medium">Nenhum compromisso ou lembrete</p>
                    <span className="text-[11px] text-[#64748B]">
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
