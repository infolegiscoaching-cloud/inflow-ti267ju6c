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
import { taskService } from '@/services/dataService'
import { toast } from '@/hooks/use-toast'
import type { TaskStatus, UserRecord } from '@/types'
import { Loader2 } from 'lucide-react'

interface TaskModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  initialStatus?: TaskStatus
}

export const TaskModal: React.FC<TaskModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialStatus = 'A Fazer',
}) => {
  const { currentUser, allUsers } = useAuth()
  const [loading, setLoading] = useState(false)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [assigneeId, setAssigneeId] = useState<string>(currentUser?.id || '')
  const [deadline, setDeadline] = useState('')
  const [status, setStatus] = useState<TaskStatus>(initialStatus)
  const [sector, setSector] = useState<string>(currentUser?.sector || 'Marketing')

  // Available assignees based on current user's role
  // Gestores can assign anyone. Colaboradores assign within their sector.
  const eligibleAssignees = allUsers.filter((u) => {
    if (currentUser?.role === 'gestor') return true
    return u.sector === currentUser?.sector
  })

  // Whenever assignee changes, sync sector
  const handleAssigneeChange = (userId: string) => {
    setAssigneeId(userId)
    const selected = allUsers.find((u) => u.id === userId)
    if (selected && selected.sector) {
      setSector(selected.sector)
    }
  }

  // Reset form when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setTitle('')
      setDescription('')
      setStatus(initialStatus)
      const defaultAssignee = currentUser?.id || (eligibleAssignees[0]?.id ?? '')
      setAssigneeId(defaultAssignee)
      setSector(currentUser?.sector || 'Marketing')

      // Default deadline to 3 days from now
      const d = new Date()
      d.setDate(d.getDate() + 3)
      setDeadline(d.toISOString().substring(0, 10))
    }
  }, [isOpen, initialStatus, currentUser])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast({
        title: 'Campo obrigatório',
        description: 'Por favor, informe o título da tarefa.',
        variant: 'destructive',
      })
      return
    }

    setLoading(true)
    try {
      let deadlineIso = ''
      if (deadline) {
        deadlineIso =
          new Date(deadline + 'T12:00:00Z').toISOString().replace('T', ' ').substring(0, 19) + 'Z'
      }

      await taskService.create({
        title: title.trim(),
        description: description.trim(),
        assignee: assigneeId || undefined,
        deadline: deadlineIso || undefined,
        status,
        sector: sector || currentUser?.sector || 'Marketing',
        order: Date.now(),
      })

      toast({
        title: 'Tarefa criada com sucesso!',
        description: `"${title}" foi adicionada à coluna "${status}".`,
      })
      onSuccess()
      onClose()
    } catch (err: any) {
      console.error('Error creating task:', err)
      toast({
        title: 'Erro ao criar tarefa',
        description: err?.message || 'Ocorreu um erro ao salvar a tarefa.',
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
          <DialogTitle className="text-xl font-bold text-slate-900">Nova Tarefa</DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            Preencha os dados abaixo para criar um novo cartão no quadro de tarefas.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="task-title" className="text-slate-700 font-medium">
              Título da Tarefa <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="task-title"
              placeholder="Ex: Planejar campanha de Black Friday..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="border-slate-300 focus-visible:ring-indigo-500"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-desc" className="text-slate-700 font-medium">
              Descrição detalhada
            </Label>
            <Textarea
              id="task-desc"
              placeholder="Descreva o escopo, critérios de aceite ou detalhes relevantes..."
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="border-slate-300 focus-visible:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="task-assignee" className="text-slate-700 font-medium">
                Responsável
              </Label>
              <Select value={assigneeId} onValueChange={handleAssigneeChange}>
                <SelectTrigger id="task-assignee" className="border-slate-300">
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
              <Label htmlFor="task-sector" className="text-slate-700 font-medium">
                Setor
              </Label>
              {currentUser?.role === 'gestor' ? (
                <Select value={sector} onValueChange={setSector}>
                  <SelectTrigger id="task-sector" className="border-slate-300">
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
                  id="task-sector"
                  value={sector}
                  readOnly
                  disabled
                  className="bg-slate-100 text-slate-700 border-slate-300 cursor-not-allowed"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="task-deadline" className="text-slate-700 font-medium">
                Prazo de Entrega
              </Label>
              <Input
                id="task-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="border-slate-300 focus-visible:ring-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="task-status" className="text-slate-700 font-medium">
                Coluna Inicial
              </Label>
              <Select value={status} onValueChange={(val) => setStatus(val as TaskStatus)}>
                <SelectTrigger id="task-status" className="border-slate-300">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="A Fazer">A Fazer</SelectItem>
                  <SelectItem value="Em Andamento">Em Andamento</SelectItem>
                  <SelectItem value="Concluído">Concluído</SelectItem>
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
              Criar Tarefa
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
