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
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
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
import type { TaskRecord, TaskStatus, TaskChecklistItem } from '@/types'
import {
  Loader2,
  Trash2,
  Plus,
  CheckCircle2,
  Circle,
  AlertTriangle,
  RotateCcw,
  CheckCheck,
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

interface TaskModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  initialStatus?: TaskStatus
  initialAssigneeId?: string
  taskToEdit?: TaskRecord | null
}

export const TaskModal: React.FC<TaskModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialStatus = 'A Fazer',
  initialAssigneeId,
  taskToEdit = null,
}) => {
  const { currentUser, allUsers, allSectors } = useAuth()
  const isGestor = currentUser?.role === 'gestor'

  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  const isEditing = !!taskToEdit

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [assigneeId, setAssigneeId] = useState<string>('')
  const [deadline, setDeadline] = useState('')
  const [status, setStatus] = useState<TaskStatus>(initialStatus)
  const [sector, setSector] = useState<string>(
    currentUser?.sector || (allSectors[0]?.name ?? 'Gestão'),
  )

  // Checklist items
  const [checklist, setChecklist] = useState<TaskChecklistItem[]>([])
  const [newChecklistItemText, setNewChecklistItemText] = useState('')

  // Action note state (e.g. solicitação de devolução pelo colaborador)
  const [requestNote, setRequestNote] = useState('')
  const [showRequestActionInput, setShowRequestActionInput] = useState(false)

  // Available assignees based on current user's role
  const eligibleAssignees = allUsers.filter((u) => {
    if (isGestor) return true
    if (taskToEdit && u.id === taskToEdit.assignee) return true
    return u.sector === currentUser?.sector
  })

  // Whenever assignee changes, sync sector
  const handleAssigneeChange = (userId: string) => {
    setAssigneeId(userId)
    if (userId === '__none__') {
      return
    }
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
        setAssigneeId(taskToEdit.assignee || '__none__')
        setStatus(taskToEdit.status || 'A Fazer')
        setSector(taskToEdit.sector || currentUser?.sector || (allSectors[0]?.name ?? 'Gestão'))
        setChecklist(Array.isArray(taskToEdit.checklist) ? taskToEdit.checklist : [])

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
        const defaultAssignee =
          initialAssigneeId !== undefined
            ? initialAssigneeId
            : initialStatus === 'Disponível'
              ? '__none__'
              : currentUser?.id || (eligibleAssignees[0]?.id ?? '__none__')

        setAssigneeId(defaultAssignee)

        const assignedUser = allUsers.find((u) => u.id === defaultAssignee)
        setSector(assignedUser?.sector || currentUser?.sector || (allSectors[0]?.name ?? 'Gestão'))
        setChecklist([])

        // Default deadline to 3 days from now
        const d = new Date()
        d.setDate(d.getDate() + 3)
        setDeadline(d.toISOString().substring(0, 10))
      }
      setNewChecklistItemText('')
      setShowRequestActionInput(false)
      setRequestNote('')
    }
  }, [isOpen, initialStatus, initialAssigneeId, taskToEdit, currentUser])

  // Checklist calculations
  const totalChecklist = checklist.length
  const completedChecklist = checklist.filter((i) => i.completed).length
  const checklistPercent =
    totalChecklist > 0 ? Math.round((completedChecklist / totalChecklist) * 100) : 0

  // Gestor adds item to checklist
  const handleAddChecklistItem = () => {
    if (!newChecklistItemText.trim()) return
    const newItem: TaskChecklistItem = {
      id: 'chk_' + Math.random().toString(36).substring(2, 9),
      text: newChecklistItemText.trim(),
      completed: false,
    }
    setChecklist((prev) => [...prev, newItem])
    setNewChecklistItemText('')
  }

  // Gestor removes item from checklist
  const handleRemoveChecklistItem = (id: string) => {
    setChecklist((prev) => prev.filter((i) => i.id !== id))
  }

  // Colaborador or gestor marks/unmarks checklist item
  const handleToggleChecklistItem = async (item: TaskChecklistItem) => {
    const updated = checklist.map((i) =>
      i.id === item.id
        ? {
            ...i,
            completed: !i.completed,
            completed_at: !i.completed ? new Date().toISOString() : undefined,
            completed_by: !i.completed ? currentUser?.id : undefined,
            completed_by_name: !i.completed ? currentUser?.name : undefined,
          }
        : i,
    )
    setChecklist(updated)

    // If editing existing task, sync directly
    if (taskToEdit) {
      try {
        await taskService.update(taskToEdit.id, {
          checklist: updated,
        })
      } catch (err: any) {
        console.error('Error saving checklist toggle:', err)
      }
    }
  }

  // Colaborador sends task for review
  const handleSendForReview = async () => {
    if (!taskToEdit) return
    setActionLoading(true)
    try {
      await taskService.submitForReview(taskToEdit.id)
      toast({
        title: 'Enviada para revisão!',
        description: 'A tarefa foi encaminhada para a revisão do gestor.',
      })
      onSuccess()
      onClose()
    } catch (err: any) {
      toast({
        title: 'Erro ao enviar para revisão',
        description: err?.message,
        variant: 'destructive',
      })
    } finally {
      setActionLoading(false)
    }
  }

  // Gestor approves and concludes task
  const handleApprove = async () => {
    if (!taskToEdit) return
    setActionLoading(true)
    try {
      await taskService.approveAndComplete(taskToEdit.id)
      toast({
        title: 'Tarefa concluída e aprovada!',
        description: 'A tarefa foi homologada e marcada como Concluído.',
      })
      onSuccess()
      onClose()
    } catch (err: any) {
      toast({
        title: 'Erro ao aprovar',
        description: err?.message,
        variant: 'destructive',
      })
    } finally {
      setActionLoading(false)
    }
  }

  // Colaborador requests release/transfer from manager
  const handleSendRequest = async () => {
    if (!taskToEdit || !requestNote.trim()) return
    setActionLoading(true)
    try {
      await taskService.requestAction(taskToEdit.id, requestNote.trim())
      toast({
        title: 'Solicitação enviada ao gestor',
        description: 'O gestor foi notificado do seu pedido de devolução/transferência.',
      })
      setShowRequestActionInput(false)
      onSuccess()
      onClose()
    } catch (err: any) {
      toast({
        title: 'Erro ao enviar solicitação',
        description: err?.message,
        variant: 'destructive',
      })
    } finally {
      setActionLoading(false)
    }
  }

  // Gestor releases task back to "Disponível"
  const handleManagerReleaseToAvailable = async () => {
    if (!taskToEdit) return
    setActionLoading(true)
    try {
      await taskService.managerReassignOrRelease(taskToEdit.id, 'release_to_available')
      toast({
        title: 'Tarefa liberada',
        description: 'A tarefa agora está disponível para qualquer colaborador assumir.',
      })
      onSuccess()
      onClose()
    } catch (err: any) {
      toast({
        title: 'Erro ao liberar tarefa',
        description: err?.message,
        variant: 'destructive',
      })
    } finally {
      setActionLoading(false)
    }
  }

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

      const finalAssignee = assigneeId && assigneeId !== '__none__' ? assigneeId : undefined
      const finalStatus = !finalAssignee && status === 'Disponível' ? 'Disponível' : status

      if (isEditing && taskToEdit) {
        // If collaborator is editing, they cannot change assignee or delete
        const updatePayload: Partial<TaskRecord> = {
          title: title.trim(),
          description: description.trim(),
          deadline: deadlineIso || undefined,
          status: finalStatus,
          checklist,
        }

        // Only manager can change assignee or sector
        if (isGestor) {
          updatePayload.assignee = finalAssignee || (null as any)
          updatePayload.sector = sector || currentUser?.sector || 'Fiscal'
        }

        await taskService.update(taskToEdit.id, updatePayload)

        toast({
          title: 'Tarefa atualizada!',
          description: `As alterações em "${title}" foram salvas.`,
        })
      } else {
        await taskService.create({
          title: title.trim(),
          description: description.trim(),
          assignee: finalAssignee,
          deadline: deadlineIso || undefined,
          status: finalStatus,
          sector: sector || currentUser?.sector || 'Fiscal',
          order: Date.now(),
          checklist,
        })

        toast({
          title: 'Tarefa criada com sucesso!',
          description: `"${title}" foi adicionada ao sistema.`,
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
        <DialogContent className="sm:max-w-[620px] max-h-[90vh] overflow-y-auto bg-white border-slate-200">
          <DialogHeader>
            <div className="flex items-center justify-between pr-4">
              <DialogTitle className="text-xl font-bold text-slate-900">
                {isEditing ? 'Detalhes da Tarefa' : 'Nova Tarefa'}
              </DialogTitle>
              {taskToEdit?.status && (
                <Badge
                  variant="outline"
                  className={`text-xs font-semibold ${
                    taskToEdit.status === 'Concluído'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      : taskToEdit.status === 'Em Revisão'
                        ? 'bg-purple-50 text-purple-700 border-purple-300'
                        : taskToEdit.status === 'Disponível'
                          ? 'bg-sky-50 text-sky-700 border-sky-300'
                          : 'bg-indigo-50 text-indigo-700 border-indigo-300'
                  }`}
                >
                  {taskToEdit.status}
                </Badge>
              )}
            </div>
            <DialogDescription className="text-xs text-slate-500">
              {isEditing
                ? 'Visualize ou edite a tarefa, gerencie seu checklist e acompanhe o fluxo de aprovação.'
                : 'Preencha os dados e anexe os passos do checklist predefinidos pelo gestor.'}
            </DialogDescription>
          </DialogHeader>

          {/* Alert if there is a pending requested action */}
          {taskToEdit?.requested_action && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <span className="font-bold block">Solicitação do Colaborador pendente:</span>
                <p className="mt-0.5 text-slate-700">{taskToEdit.requested_action}</p>
                {isGestor && (
                  <div className="flex items-center gap-2 mt-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleManagerReleaseToAvailable}
                      disabled={actionLoading}
                      className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Aprovar Devolução (Tornar Disponível)
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="task-title" className="text-slate-700 font-medium text-xs">
                Título da Tarefa <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="task-title"
                placeholder="Ex: Conciliação Bancária ou Fechamento da Folha..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={!isGestor && isEditing}
                className="border-slate-300 focus-visible:ring-indigo-500 text-sm"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="task-desc" className="text-slate-700 font-medium text-xs">
                Descrição detalhada
              </Label>
              <Textarea
                id="task-desc"
                placeholder="Descreva o escopo, orientações ou links para execução..."
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={!isGestor && isEditing}
                className="border-slate-300 focus-visible:ring-indigo-500 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="task-assignee" className="text-slate-700 font-medium text-xs">
                  Responsável
                </Label>
                {isGestor ? (
                  <Select value={assigneeId} onValueChange={handleAssigneeChange}>
                    <SelectTrigger id="task-assignee" className="border-slate-300 text-xs">
                      <SelectValue placeholder="Selecione um responsável" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">
                        <span className="text-amber-600 font-medium">Nenhum (Disponível)</span>
                      </SelectItem>
                      {eligibleAssignees.map((user) => (
                        <SelectItem key={user.id} value={user.id} className="text-xs">
                          {user.name} ({user.sector})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="task-assignee"
                    value={
                      allUsers.find((u) => u.id === assigneeId)?.name ||
                      (assigneeId === '__none__' ? 'Nenhum (Disponível)' : 'Não atribuído')
                    }
                    readOnly
                    disabled
                    className="bg-slate-100 text-slate-700 border-slate-300 text-xs cursor-not-allowed"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="task-sector" className="text-slate-700 font-medium text-xs">
                  Setor
                </Label>
                {isGestor ? (
                  <Select value={sector} onValueChange={setSector}>
                    <SelectTrigger id="task-sector" className="border-slate-300 text-xs">
                      <SelectValue placeholder="Selecione o setor" />
                    </SelectTrigger>
                    <SelectContent>
                      {allSectors.map((s) => (
                        <SelectItem key={s.id} value={s.name} className="text-xs">
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="task-sector"
                    value={sector}
                    readOnly
                    disabled
                    className="bg-slate-100 text-slate-700 border-slate-300 text-xs cursor-not-allowed"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="task-deadline" className="text-slate-700 font-medium text-xs">
                  Prazo de Entrega
                </Label>
                <Input
                  id="task-deadline"
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  disabled={!isGestor && isEditing}
                  className="border-slate-300 focus-visible:ring-indigo-500 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="task-status" className="text-slate-700 font-medium text-xs">
                  Coluna / Status
                </Label>
                {isGestor ? (
                  <Select value={status} onValueChange={(val) => setStatus(val as TaskStatus)}>
                    <SelectTrigger id="task-status" className="border-slate-300 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Disponível">Disponível</SelectItem>
                      <SelectItem value="A Fazer">A Fazer</SelectItem>
                      <SelectItem value="Em Andamento">Em Andamento</SelectItem>
                      <SelectItem value="Em Revisão">Em Revisão</SelectItem>
                      <SelectItem value="Concluído">Concluído</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="task-status"
                    value={status}
                    readOnly
                    disabled
                    className="bg-slate-100 text-slate-700 border-slate-300 text-xs cursor-not-allowed"
                  />
                )}
              </div>
            </div>

            {/* CHECKLIST DA TAREFA COM PERCENTUAL E BARRA DE PROGRESSO */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                    Checklist da Tarefa ({completedChecklist}/{totalChecklist})
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    {isGestor
                      ? 'Gestor pode adicionar e remover itens. Colaboradores marcam progresso.'
                      : 'Marque os itens conforme concluir as etapas.'}
                  </span>
                </div>
                <Badge
                  variant="outline"
                  className={`text-xs font-bold ${
                    checklistPercent === 100
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  }`}
                >
                  {checklistPercent}% Concluído
                </Badge>
              </div>

              {/* Progress bar */}
              <Progress value={checklistPercent} className="h-2 bg-slate-200" />

              {/* Checklist items list */}
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {checklist.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-3 italic">
                    Nenhum item adicionado ao checklist desta tarefa.
                  </p>
                ) : (
                  checklist.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-2 p-2 rounded-lg border text-xs transition-colors ${
                        item.completed
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleChecklistItem(item)}
                        className="flex items-center gap-2.5 flex-1 min-w-0 text-left select-none"
                      >
                        {item.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 fill-emerald-100 shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-300 hover:text-indigo-600 shrink-0" />
                        )}
                        <span
                          className={`text-xs leading-tight truncate ${
                            item.completed ? 'line-through text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          {item.text}
                        </span>
                      </button>

                      {item.completed && item.completed_by_name && (
                        <span className="text-[10px] text-slate-400 shrink-0">
                          por {item.completed_by_name}
                        </span>
                      )}

                      {/* Delete item: APENAS GESTOR */}
                      {isGestor && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRemoveChecklistItem(item.id)}
                          className="h-6 w-6 text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                          title="Remover item (Gestor)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Add item input: APENAS GESTOR */}
              {isGestor && (
                <div className="flex items-center gap-1.5 pt-1">
                  <Input
                    placeholder="Adicionar novo passo ao checklist..."
                    value={newChecklistItemText}
                    onChange={(e) => setNewChecklistItemText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddChecklistItem()
                      }
                    }}
                    className="h-8 text-xs bg-white border-slate-300"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleAddChecklistItem}
                    className="h-8 text-xs font-semibold shrink-0 bg-white border-slate-300 hover:bg-slate-100 gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar
                  </Button>
                </div>
              )}
            </div>

            {/* COLABORADOR ACTIONS: ENVIAR PARA REVISÃO OU PEDIR DEVOLUÇÃO AO GESTOR */}
            {!isGestor && isEditing && taskToEdit?.assignee === currentUser?.id && (
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Ações do Responsável pela Tarefa
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Não é permitido sair ou transferir sem autorização
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {taskToEdit.status !== 'Em Revisão' && taskToEdit.status !== 'Concluído' && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSendForReview}
                      disabled={actionLoading}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs gap-1.5 shadow-xs"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Concluir e Enviar para Revisão do Gestor
                    </Button>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowRequestActionInput((prev) => !prev)}
                    className="text-xs border-amber-300 text-amber-800 hover:bg-amber-100/60"
                  >
                    Solicitar Devolução / Cancelamento ao Gestor
                  </Button>
                </div>

                {showRequestActionInput && (
                  <div className="pt-2 space-y-1.5">
                    <Textarea
                      placeholder="Explique o motivo para o gestor avaliar a devolução..."
                      rows={2}
                      value={requestNote}
                      onChange={(e) => setRequestNote(e.target.value)}
                      className="bg-white border-slate-300 text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setShowRequestActionInput(false)}
                        className="text-xs h-7"
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleSendRequest}
                        disabled={actionLoading || !requestNote.trim()}
                        className="bg-amber-600 hover:bg-amber-700 text-white text-xs h-7 font-semibold"
                      >
                        Enviar Solicitação
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* GESTOR REVIEW APPROVAL BAR */}
            {isGestor && isEditing && taskToEdit?.status === 'Em Revisão' && (
              <div className="rounded-xl border border-purple-200 bg-purple-50 p-3 flex items-center justify-between gap-2">
                <div className="text-xs text-purple-900">
                  <span className="font-bold block">Tarefa aguardando aprovação!</span>
                  <span>O colaborador executou os itens e enviou para conferência.</span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleApprove}
                  disabled={actionLoading}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1 shrink-0"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Aprovar e Concluir
                </Button>
              </div>
            )}

            <DialogFooter className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                {isEditing && isGestor && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setShowDeleteConfirm(true)}
                    disabled={loading || deleting}
                    className="bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 hover:text-rose-700 gap-1.5 w-full sm:w-auto text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir Tarefa
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2 justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  disabled={loading || deleting}
                  className="border-slate-300 text-slate-700 text-xs"
                >
                  Fechar
                </Button>
                <Button
                  type="submit"
                  disabled={loading || deleting}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white gap-2 text-xs font-semibold"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isEditing ? 'Salvar Alterações' : 'Criar Tarefa'}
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
