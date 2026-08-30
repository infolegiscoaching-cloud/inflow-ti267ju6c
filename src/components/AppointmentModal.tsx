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
import type { AppointmentRecord, AppointmentUrgency } from '@/types'
import { Loader2 } from 'lucide-react'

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
import { Trash2 } from 'lucide-react'

interface AppointmentModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  initialUrgency?: AppointmentUrgency
  appointmentToEdit?: AppointmentRecord | null
}

export const AppointmentModal: React.FC<AppointmentModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialUrgency = 'Pouco Urgente',
  appointmentToEdit = null,
}) => {
  const { currentUser, allUsers } = useAuth()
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
  const [sector, setSector] = useState<string>(currentUser?.sector || 'Marketing')

  const eligibleAssignees = allUsers.filter((u) => {
    if (currentUser?.role === 'gestor') return true
    if (appointmentToEdit && u.id === appointmentToEdit.assignee) return true
    return u.sector === currentUser?.sector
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
        setSector(appointmentToEdit.sector || currentUser?.sector || 'Marketing')

        if (appointmentToEdit.date) {
          const cleanDate = appointmentToEdit.date.replace(' ', 'T').substring(0, 10)
          setDate(cleanDate)
        } else {
          setDate(new Date().toISOString().substring(0, 10))
        }
      } else {
        setTitle('')
        setDescription('')
        setUrgency(initialUrgency)
        const defaultAssignee = currentUser?.id || (eligibleAssignees[0]?.id ?? '')
        setAssigneeId(defaultAssignee)
        setSector(currentUser?.sector || 'Marketing')

        // Default date to today
        const today = new Date().toISOString().substring(0, 10)
        setDate(today)
        setTime('10:00')
      }
    }
  }, [isOpen, initialUrgency, appointmentToEdit, currentUser])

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
        <DialogContent className="sm:max-w-[540px] bg-white border-slate-200">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-slate-900">
              {isEditing ? 'Editar Compromisso' : 'Novo Compromisso'}
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-500">
              {isEditing
                ? 'Edite os dados do compromisso abaixo ou remova-o da agenda.'
                : 'Agende uma reunião ou compromisso classificado por nível de urgência.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="app-title" className="text-slate-700 font-medium">
                Título do Compromisso <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="app-title"
                placeholder="Ex: Reunião de Alinhamento com Cliente..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="border-slate-300 focus-visible:ring-indigo-500"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="app-desc" className="text-slate-700 font-medium">
                Descrição ou Pauta
              </Label>
              <Textarea
                id="app-desc"
                placeholder="Descreva o objetivo do compromisso, link da sala ou pauta..."
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="border-slate-300 focus-visible:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="app-assignee" className="text-slate-700 font-medium">
                  Responsável
                </Label>
                <Select value={assigneeId} onValueChange={handleAssigneeChange}>
                  <SelectTrigger id="app-assignee" className="border-slate-300">
                    <SelectValue placeholder="Selecione um responsável" />
                  </SelectTrigger>
                  <SelectContent>
                    {eligibleAssignees.map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.name} ({user.sector})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="app-sector" className="text-slate-700 font-medium">
                  Setor
                </Label>
                {currentUser?.role === 'gestor' ? (
                  <Select value={sector} onValueChange={setSector}>
                    <SelectTrigger id="app-sector" className="border-slate-300">
                      <SelectValue placeholder="Selecione o setor" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Marketing">Marketing</SelectItem>
                      <SelectItem value="TI">TI</SelectItem>
                      <SelectItem value="Gestão">Gestão</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="app-sector"
                    value={sector}
                    readOnly
                    disabled
                    className="bg-slate-100 text-slate-700 border-slate-300 cursor-not-allowed"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5 sm:col-span-1">
                <Label htmlFor="app-date" className="text-slate-700 font-medium">
                  Data <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="app-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="border-slate-300 focus-visible:ring-indigo-500"
                  required
                />
              </div>

              <div className="space-y-1.5 sm:col-span-1">
                <Label htmlFor="app-time" className="text-slate-700 font-medium">
                  Horário <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="app-time"
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="border-slate-300 focus-visible:ring-indigo-500"
                  required
                />
              </div>

              <div className="space-y-1.5 sm:col-span-1">
                <Label htmlFor="app-urgency" className="text-slate-700 font-medium">
                  Nível de Urgência
                </Label>
                <Select
                  value={urgency}
                  onValueChange={(val) => setUrgency(val as AppointmentUrgency)}
                >
                  <SelectTrigger id="app-urgency" className="border-slate-300">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Pouco Urgente">Pouco Urgente</SelectItem>
                    <SelectItem value="Urgente">Urgente</SelectItem>
                    <SelectItem value="Extremamente Urgente">Extremamente Urgente</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                {isEditing && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setShowDeleteConfirm(true)}
                    disabled={loading || deleting}
                    className="bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 hover:text-rose-700 gap-1.5 w-full sm:w-auto"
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
                  className="border-slate-300 text-slate-700"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={loading || deleting}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white gap-2"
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
        <AlertDialogContent className="bg-white border-slate-200">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-slate-900">
              Confirmar exclusão de compromisso?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-slate-600 leading-relaxed">
              Tem certeza que deseja excluir permanentemente o compromisso{' '}
              <strong className="text-slate-900">"{appointmentToEdit?.title}"</strong>? Esta ação
              não poderá ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-0">
            <AlertDialogCancel disabled={deleting} className="border-slate-300 text-slate-700">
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
