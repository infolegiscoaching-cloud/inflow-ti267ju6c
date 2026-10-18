import React, { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuth } from '@/context/AuthContext'
import { appointmentService } from '@/services/dataService'
import { toast } from '@/hooks/use-toast'
import type { AppointmentRecord, AppointmentStatus, AppointmentUrgency } from '@/types'
import {
  Loader2,
  Mic,
  MicOff,
  Volume2,
  AlertTriangle,
  Sparkles,
  Trash2,
  CheckCircle2,
  Clock3,
  RotateCcw,
} from 'lucide-react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useSpeechToText } from '@/hooks/use-speech-to-text'

interface AppointmentModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  initialUrgency?: AppointmentUrgency
  appointmentToEdit?: AppointmentRecord | null
  initialDescription?: string
  initialTitle?: string
}

export const AppointmentModal: React.FC<AppointmentModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialUrgency = 'Pouco Urgente',
  appointmentToEdit = null,
  initialDescription = '',
  initialTitle = '',
}) => {
  const { currentUser, allUsers, allSectors, getUserSectors } = useAuth()
  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const isEditing = !!appointmentToEdit

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [assigneeId, setAssigneeId] = useState<string>(currentUser?.id || '')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('09:00')
  const [urgency, setUrgency] = useState<AppointmentUrgency>(initialUrgency)
  const [status, setStatus] = useState<AppointmentStatus>('Pendente')
  const [sector, setSector] = useState<string>(
    currentUser?.sector || (allSectors[0]?.name ?? 'Gestão'),
  )

  const isGestor = currentUser?.role === 'gestor'
  const isOwner =
    Boolean(appointmentToEdit) &&
    (appointmentToEdit?.assignee === currentUser?.id ||
      appointmentToEdit?.created_by === currentUser?.id)
  const canEditAppointment = !isEditing || isGestor || isOwner

  // Speech to text hook for description capture
  const {
    isListening,
    isSupported,
    startListening,
    stopListening,
    toggleListening,
    error: speechError,
    interimTranscript,
  } = useSpeechToText({
    lang: 'pt-BR',
    continuous: true,
    interimResults: true,
    onResult: (text, isFinal) => {
      if (isFinal) {
        setDescription((prev) => {
          if (!prev.trim()) {
            return text
          }
          const separator = prev.endsWith('.') || prev.endsWith('\n') ? ' ' : '. '
          return `${prev}${separator}${text}`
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

  const mySectorsNorm = React.useMemo(() => {
    const list = getUserSectors(currentUser)
    return list.map((s) => s.trim().toLowerCase())
  }, [currentUser, getUserSectors])

  const eligibleAssignees = allUsers.filter((u) => {
    if (currentUser?.role === 'gestor') return true
    if (appointmentToEdit && u.id === appointmentToEdit.assignee) return true
    const uSectorsNorm = getUserSectors(u).map((s) => s.trim().toLowerCase())
    return uSectorsNorm.some((s) => mySectorsNorm.includes(s))
  })

  const handleAssigneeChange = (userId: string) => {
    setAssigneeId(userId)
    const selected = allUsers.find((u) => u.id === userId)
    if (selected && selected.sector) {
      setSector(selected.sector)
    }
  }

  React.useEffect(() => {
    if (isOpen) {
      if (appointmentToEdit) {
        setTitle(appointmentToEdit.title || '')
        setDescription(appointmentToEdit.description || '')
        setAssigneeId(appointmentToEdit.assignee || '')
        setTime(appointmentToEdit.time || '09:00')
        setUrgency(appointmentToEdit.urgency || initialUrgency)
        setStatus(appointmentToEdit.status || 'Pendente')
        setSector(
          appointmentToEdit.sector || currentUser?.sector || (allSectors[0]?.name ?? 'Gestão'),
        )

        if (appointmentToEdit.date) {
          const cleanDate = appointmentToEdit.date.replace(' ', 'T').substring(0, 10)
          setDate(cleanDate)
        } else {
          setDate(new Date().toISOString().substring(0, 10))
        }
      } else {
        setTitle(initialTitle || '')
        setDescription(initialDescription || '')
        setUrgency(initialUrgency)
        setStatus('Pendente')
        const defaultAssignee = currentUser?.id || (eligibleAssignees[0]?.id ?? '')
        setAssigneeId(defaultAssignee)
        setSector(currentUser?.sector || (allSectors[0]?.name ?? 'Gestão'))

        // Default date to today
        const today = new Date().toISOString().substring(0, 10)
        setDate(today)
        setTime('10:00')
      }
    } else {
      if (isListening) {
        stopListening()
      }
    }
  }, [isOpen, initialUrgency, appointmentToEdit, currentUser, initialDescription, initialTitle])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast({
        title: 'Campo obrigatório',
        description: 'Por favor, informe o título do compromisso.',
        variant: 'destructive',
      })
      return
    }

    if (!date) {
      toast({
        title: 'Campo obrigatório',
        description: 'Por favor, selecione a data do compromisso.',
        variant: 'destructive',
      })
      return
    }

    setLoading(true)
    try {
      const dateIso =
        new Date(date + 'T12:00:00Z').toISOString().replace('T', ' ').substring(0, 19) + 'Z'

      if (isEditing && appointmentToEdit) {
        await appointmentService.update(appointmentToEdit.id, {
          title: title.trim(),
          description: description.trim(),
          assignee: assigneeId || undefined,
          date: dateIso,
          time: time || '09:00',
          urgency,
          status,
          sector: sector || currentUser?.sector || 'Marketing',
        })

        toast({
          title: 'Compromisso atualizado!',
          description: `As alterações em "${title}" foram salvas.`,
        })
      } else {
        await appointmentService.create({
          title: title.trim(),
          description: description.trim(),
          assignee: assigneeId || undefined,
          created_by: currentUser?.id || undefined,
          item_type: 'compromisso',
          status,
          date: dateIso,
          time: time || '09:00',
          urgency,
          sector: sector || currentUser?.sector || 'Marketing',
        })

        toast({
          title: 'Compromisso agendado!',
          description: `"${title}" foi adicionado com urgência "${urgency}".`,
        })
      }

      onSuccess()
      onClose()
    } catch (err: any) {
      console.error('Error saving appointment:', err)
      toast({
        title: isEditing ? 'Erro ao atualizar compromisso' : 'Erro ao criar compromisso',
        description: err?.message || 'Ocorreu um erro ao salvar o compromisso.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async () => {
    if (!appointmentToEdit) return
    setDeleting(true)
    try {
      await appointmentService.delete(appointmentToEdit.id)
      toast({
        title: 'Compromisso excluído',
        description: `"${appointmentToEdit.title}" foi removido com sucesso.`,
      })
      setShowDeleteConfirm(false)
      onSuccess()
      onClose()
    } catch (err: any) {
      console.error('Error deleting appointment:', err)
      toast({
        title: 'Erro ao excluir compromisso',
        description: err?.message || 'Ocorreu um erro ao excluir o compromisso.',
        variant: 'destructive',
      })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-[540px] bg-[#161922] border border-white/10">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-[#F8FAFC]">
              {isEditing ? 'Editar Compromisso' : 'Novo Compromisso'}
            </DialogTitle>
            <DialogDescription className="text-sm text-[#94A3B8]">
              {isEditing
                ? 'Edite os dados do compromisso abaixo ou remova-o da agenda.'
                : 'Agende uma reunião ou compromisso classificado por nível de urgência.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="app-title" className="text-[#94A3B8] font-medium">
                Título do Compromisso <span className="text-rose-400">*</span>
              </Label>
              <Input
                id="app-title"
                placeholder="Ex: Reunião de Alinhamento com Cliente..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="border-white/10 bg-[#0B0C11] text-[#F8FAFC] focus-visible:ring-[#D4AF37]/50"
                required
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="app-desc"
                  className="text-[#94A3B8] font-medium flex items-center gap-1.5"
                >
                  <span>Descrição ou Pauta</span>
                </Label>

                {/* Voice capture button & status */}
                {isSupported ? (
                  <div className="flex items-center gap-1.5">
                    {isListening && (
                      <span className="flex items-center gap-1.5 text-xs text-rose-400 font-medium animate-pulse bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/30">
                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                        Ouvindo sua voz...
                      </span>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant={isListening ? 'destructive' : 'outline'}
                      onClick={toggleListening}
                      className={`h-7 px-2.5 text-xs gap-1.5 transition-all shadow-xs ${
                        isListening
                          ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
                          : 'border-white/10 text-[#94A3B8] hover:bg-[#1B1F2A] hover:text-[#F8FAFC]'
                      }`}
                      title={
                        isListening
                          ? 'Clique para parar a gravação por voz'
                          : 'Clique para ditar a descrição por voz'
                      }
                    >
                      {isListening ? (
                        <>
                          <MicOff className="w-3.5 h-3.5" />
                          <span>Parar gravação</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5 text-[#D4AF37]" />
                          <span>Gravar por Voz</span>
                        </>
                      )}
                    </Button>
                  </div>
                ) : (
                  <span
                    className="flex items-center gap-1 text-[11px] text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded"
                    title="Seu navegador não possui suporte à API de Reconhecimento de Fala (Web Speech API). Recomendamos o Google Chrome ou Microsoft Edge."
                  >
                    <AlertTriangle className="w-3 h-3" />
                    Voz não suportada neste navegador
                  </span>
                )}
              </div>

              <div className="relative">
                <Textarea
                  id="app-desc"
                  placeholder={
                    isListening
                      ? 'Fale agora no microfone... o texto será transcrito automaticamente aqui.'
                      : 'Descreva o objetivo do compromisso, link da sala ou pauta (digite ou use o botão de voz)...'
                  }
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={`border-white/10 bg-[#0B0C11] text-[#F8FAFC] focus-visible:ring-[#D4AF37]/50 transition-colors ${
                    isListening ? 'border-rose-400/60 bg-rose-500/10 ring-1 ring-rose-400' : ''
                  }`}
                />
              </div>

              {/* Realtime speech interim feedback banner */}
              {isListening && interimTranscript && (
                <div className="flex items-start gap-1.5 p-2 rounded-lg bg-[#0B0C11] border border-white/10 text-xs text-[#94A3B8] animate-fade-in">
                  <Volume2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5 animate-pulse" />
                  <div className="flex-1">
                    <span className="font-medium text-[#D4AF37]">Detectando: </span>
                    <span className="italic text-[#F8FAFC]">"{interimTranscript}"</span>
                  </div>
                </div>
              )}

              <p className="text-[11px] text-[#94A3B8]">
                Você pode ditar por voz e editar o texto livremente com o teclado a qualquer momento
                antes de salvar.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="app-assignee" className="text-[#94A3B8] font-medium">
                  Responsável
                </Label>
                <Select value={assigneeId} onValueChange={handleAssigneeChange}>
                  <SelectTrigger
                    id="app-assignee"
                    className="border-white/10 bg-[#0B0C11] text-[#F8FAFC]"
                  >
                    <SelectValue placeholder="Selecione um responsável" />
                  </SelectTrigger>
                  <SelectContent>
                    {eligibleAssignees.map((user) => {
                      const userSecs = getUserSectors(user)
                      const secLabel =
                        userSecs.length > 0 ? userSecs.join(', ') : user.sector || 'Geral'
                      return (
                        <SelectItem key={user.id} value={user.id}>
                          {user.name} ({secLabel})
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="app-sector" className="text-[#94A3B8] font-medium">
                  Setor
                </Label>
                {currentUser?.role === 'gestor' ? (
                  <Select value={sector} onValueChange={setSector}>
                    <SelectTrigger
                      id="app-sector"
                      className="border-white/10 bg-[#0B0C11] text-[#F8FAFC]"
                    >
                      <SelectValue placeholder="Selecione o setor" />
                    </SelectTrigger>
                    <SelectContent>
                      {allSectors.map((s) => (
                        <SelectItem key={s.id} value={s.name}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="app-sector"
                    value={sector}
                    readOnly
                    disabled
                    className="bg-[#0F111A] text-[#94A3B8] border-white/10 cursor-not-allowed"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="app-date" className="text-[#94A3B8] font-medium">
                  Data <span className="text-rose-400">*</span>
                </Label>
                <Input
                  id="app-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="border-white/10 bg-[#0B0C11] text-[#F8FAFC] focus-visible:ring-[#D4AF37]/50 [color-scheme:dark]"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="app-time" className="text-[#94A3B8] font-medium">
                  Horário <span className="text-rose-400">*</span>
                </Label>
                <Input
                  id="app-time"
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="border-white/10 bg-[#0B0C11] text-[#F8FAFC] focus-visible:ring-[#D4AF37]/50 [color-scheme:dark]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="app-urgency" className="text-[#94A3B8] font-medium">
                  Nível de Urgência
                </Label>
                <Select
                  value={urgency}
                  onValueChange={(val) => setUrgency(val as AppointmentUrgency)}
                >
                  <SelectTrigger
                    id="app-urgency"
                    className="border-white/10 bg-[#0B0C11] text-[#F8FAFC]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Pouco Urgente">Pouco Urgente</SelectItem>
                    <SelectItem value="Urgente">Urgente</SelectItem>
                    <SelectItem value="Extremamente Urgente">Extremamente Urgente</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="app-status" className="text-[#94A3B8] font-medium">
                  Status do Compromisso
                </Label>
                <Select value={status} onValueChange={(val) => setStatus(val as AppointmentStatus)}>
                  <SelectTrigger
                    id="app-status"
                    className="border-white/10 bg-[#0B0C11] text-[#F8FAFC]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Pendente" className="flex items-center gap-2">
                      Pendente
                    </SelectItem>
                    <SelectItem
                      value="Finalizado"
                      className="flex items-center gap-2 text-emerald-400 font-medium"
                    >
                      Finalizado
                    </SelectItem>
                    <SelectItem
                      value="Adiado"
                      className="flex items-center gap-2 text-amber-400 font-medium"
                    >
                      Adiado (Para depois)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {!canEditAppointment && isEditing && (
              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                <span>
                  Você só pode visualizar este compromisso. Apenas o responsável atribuído, o
                  criador ou o gestor podem alterá-lo.
                </span>
              </div>
            )}

            <DialogFooter className="pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                {isEditing && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setShowDeleteConfirm(true)}
                    disabled={loading || deleting}
                    className="bg-rose-500/10 text-rose-400 border border-rose-500/30 hover:bg-rose-500/20 hover:text-rose-300 gap-1.5 w-full sm:w-auto"
                  >
                    <Trash2 className="w-4 h-4" />
                    Excluir
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2 justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  disabled={loading || deleting}
                  className="border-white/10 bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC] hover:border-white/20"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={loading || deleting || !canEditAppointment}
                  className="shimmer-sheen bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] gap-2 font-semibold"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isEditing ? 'Salvar' : 'Salvar Compromisso'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog for Appointment Deletion */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent className="bg-[#161922] border border-white/10">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-[#F8FAFC]">
              Confirmar exclusão de compromisso?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-[#94A3B8] leading-relaxed">
              Tem certeza que deseja excluir permanentemente o compromisso{' '}
              <strong className="text-[#F8FAFC]">"{appointmentToEdit?.title}"</strong>? Esta ação
              não poderá ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-0">
            <AlertDialogCancel
              disabled={deleting}
              className="border-white/10 bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                handleDelete()
              }}
              disabled={deleting}
              className="bg-rose-600 hover:bg-rose-700 text-white gap-2 font-semibold"
            >
              {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
              Sim, Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
