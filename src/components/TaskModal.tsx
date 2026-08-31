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
import type { TaskRecord, TaskStatus, UserRecord } from '@/types'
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

interface TaskModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  initialStatus?: TaskStatus
  taskToEdit?: TaskRecord | null
}

export const TaskModal: React.FC<TaskModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialStatus = 'A Fazer',
  taskToEdit = null,
}) => {
  const { currentUser, allUsers } = useAuth()
  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const isEditing = !!taskToEdit

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [assigneeId, setAssigneeId] = useState<string>(currentUser?.id || '')
  const [deadline, setDeadline] = useState('')
  const [status, setStatus] = useState<TaskStatus>(initialStatus)
  const [sector, setSector] = useState<string>(currentUser?.sector || 'Marketing')

  // Available assignees based on current user's role
  // Gestores can assign anyone. Colaboradores assign within their sector.
  // In edit mode, also ensure currently assigned user is included if already set.
  const eligibleAssignees = allUsers.filter((u) => {
    if (currentUser?.role === 'gestor') return true
    if (taskToEdit && u.id === taskToEdit.assignee) return true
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

  // Reset form when modal opens or taskToEdit changes
  React.useEffect(() => {
    if (isOpen) {
      if (taskToEdit) {
        setTitle(taskToEdit.title || '')
        setDescription(taskToEdit.description || '')
        setAssigneeId(taskToEdit.assignee || '')
        setStatus(taskToEdit.status || 'A Fazer')
        setSector(taskToEdit.sector || currentUser?.sector || 'Marketing')

        if (taskToEdit.deadline) {
          const cleanDate = taskToEdit.deadline.replace(' ', 'T').substring(0, 10)
          setDeadline(cleanDate)
        } else {
          setDeadline('')
        }
      } else {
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
    }
  }, [isOpen, initialStatus, taskToEdit, currentUser])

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

      if (isEditing && taskToEdit) {
        await taskService.update(taskToEdit.id, {
          title: title.trim(),
          description: description.trim(),
          assignee: assigneeId || undefined,
          deadline: deadlineIso || undefined,
          status,
          sector: sector || currentUser?.sector || 'Marketing',
        })

        toast({
          title: 'Tarefa atualizada!',
          description: `As alterações em "${title}" foram salvas.`,
        })
      } else {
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
      }

      onSuccess()
      onClose()
    } catch (err: any) {
      console.error('Error saving task:', err)
      toast({
        title: isEditing ? 'Erro ao atualizar tarefa' : 'Erro ao criar tarefa',
        description: err?.message || 'Ocorreu um erro ao salvar a tarefa.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async () => {
    if (!taskToEdit) return
    setDeleting(true)
    try {
      await taskService.delete(taskToEdit.id)
      toast({
        title: 'Tarefa excluída',
        description: `"${taskToEdit.title}" foi removida com sucesso.`,
      })
      setShowDeleteConfirm(false)
      onSuccess()
      onClose()
    } catch (err: any) {
      console.error('Error deleting task:', err)
      toast({
        title: 'Erro ao excluir tarefa',
        description: err?.message || 'Ocorreu um erro ao excluir a tarefa.',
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
              {isEditing ? 'Editar Tarefa' : 'Nova Tarefa'}
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-500">
              {isEditing
                ? 'Edite os dados da tarefa abaixo ou remova-a do quadro.'
                : 'Preencha os dados abaixo para criar um novo cartão no quadro de tarefas.'}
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
                      <SelectItem value="Fiscal">Fiscal</SelectItem>
                      <SelectItem value="Contábil">Contábil</SelectItem>
                      <SelectItem value="RH">RH</SelectItem>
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
                  Coluna / Status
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
                  {isEditing ? 'Salvar' : 'Criar Tarefa'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog for Task Deletion */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent className="bg-white border-slate-200">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-slate-900">
              Confirmar exclusão de tarefa?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-slate-600 leading-relaxed">
              Tem certeza que deseja excluir permanentemente a tarefa{' '}
              <strong className="text-slate-900">"{taskToEdit?.title}"</strong>? Esta ação não
              poderá ser desfeita.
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
