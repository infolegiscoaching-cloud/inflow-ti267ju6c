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
import type { AppointmentUrgency } from '@/types'
import { Loader2 } from 'lucide-react'

interface AppointmentModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  initialUrgency?: AppointmentUrgency
}

export const AppointmentModal: React.FC<AppointmentModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialUrgency = 'Pouco Urgente',
}) => {
  const { currentUser, allUsers } = useAuth()
  const [loading, setLoading] = useState(false)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [assigneeId, setAssigneeId] = useState<string>(currentUser?.id || '')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('09:00')
  const [urgency, setUrgency] = useState<AppointmentUrgency>(initialUrgency)
  const [sector, setSector] = useState<string>(currentUser?.sector || 'Marketing')

  const eligibleAssignees = allUsers.filter((u) => {
    if (currentUser?.role === 'gestor') return true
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
  }, [isOpen, initialUrgency, currentUser])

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
      onSuccess()
      onClose()
    } catch (err: any) {
      console.error('Error creating appointment:', err)
      toast({
        title: 'Erro ao criar compromisso',
        description: err?.message || 'Ocorreu um erro ao salvar o compromisso.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[540px] bg-white border-slate-200">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-slate-900">Novo Compromisso</DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            Agende uma reunião ou compromisso classificado por nível de urgência.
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

          <DialogFooter className="pt-4 border-t border-slate-100 sm:justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={loading}
              className="border-slate-300 text-slate-700"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="bg-indigo-600 hover:bg-indigo-700 text-white gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Salvar Compromisso
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
