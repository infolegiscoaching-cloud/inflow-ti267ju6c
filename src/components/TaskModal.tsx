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
import { taskService, chatService } from '@/services/dataService'
import pb from '@/lib/pocketbase/client'
import { toast } from '@/hooks/use-toast'
import type { TaskRecord, TaskStatus, TaskChecklistItem, TaskAttachmentRecord } from '@/types'
import { UnifiedChecklistView, type UnifiedChecklistItem } from '@/components/UnifiedChecklistView'
import { TaskCompletionModal } from '@/components/TaskCompletionModal'
import { TaskPostponeModal } from '@/components/TaskPostponeModal'
import { InfolegisHelpModal } from '@/components/InfolegisHelpModal'
import {
  Loader2,
  Trash2,
  Plus,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  CheckCheck,
  Paperclip,
  Download,
  FileIcon,
  X,
  Sparkles,
  ShieldAlert,
  Clock,
  History,
  HelpCircle,
  Award,
  CalendarClock,
  MessageCircle,
  Send,
  Users2,
  UserCheck,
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
  const isAssignee = !!(taskToEdit && currentUser?.id && taskToEdit.assignee === currentUser.id)
  const canEditTaskFields = isGestor || !isEditing || isAssignee

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [assigneeId, setAssigneeId] = useState<string>('')
  const [deadlineDate, setDeadlineDate] = useState('')
  const [deadlineTime, setDeadlineTime] = useState('18:00')
  const [status, setStatus] = useState<TaskStatus>(initialStatus)
  const [sector, setSector] = useState<string>(
    currentUser?.sector || (allSectors[0]?.name ?? 'Gestão'),
  )

  // Dependência de terceiros
  const [hasDependency, setHasDependency] = useState(false)
  const [dependencyUserId, setDependencyUserId] = useState('')
  const [dependencyMessage, setDependencyMessage] = useState('')
  const [dependencyStatus, setDependencyStatus] = useState<'pendente' | 'resolvido'>('pendente')

  // Modal de adiamento
  const [isPostponeModalOpen, setIsPostponeModalOpen] = useState(false)

  // Checklist items
  const [checklist, setChecklist] = useState<TaskChecklistItem[]>([])

  // Attachments state
  // Anexos salvos no backend (para tarefas já existentes)
  const [savedAttachments, setSavedAttachments] = useState<TaskAttachmentRecord[]>([])
  // Arquivos pendentes para envio na criação de nova tarefa
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [isUploadingFiles, setIsUploadingFiles] = useState(false)

  // Action note state (e.g. solicitação de devolução pelo colaborador)
  const [requestNote, setRequestNote] = useState('')
  const [showRequestActionInput, setShowRequestActionInput] = useState(false)

  // Completion modal state
  const [isCompletionModalOpen, setIsCompletionModalOpen] = useState(false)

  // Help Modal state
  const [helpModalOpen, setHelpModalOpen] = useState(false)
  const [helpActivity, setHelpActivity] = useState<{
    title: string
    description?: string
    sector?: string
  } | null>(null)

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

  // Observação / Questionamento direto do gestor
  const [managerReviewNote, setManagerReviewNote] = useState('')
  const [managerQuestionText, setManagerQuestionText] = useState('')
  const [managerQuestionTarget, setManagerQuestionTarget] = useState<
    'description' | 'postpone' | 'dependency' | 'score'
  >('description')
  const [showQuestionInput, setShowQuestionInput] = useState(false)
  const [isSubmittingReview, setIsSubmittingReview] = useState(false)
  const [isStartingChat, setIsStartingChat] = useState(false)

  const { openChatConversation } = useAuth()

  // Função para o gestor conversar sobre a tarefa na conversa 1:1 com o responsável
  const handleChatAboutTask = async () => {
    if (!currentUser || !taskToEdit || !taskToEdit.assignee) return
    const targetUserId = taskToEdit.assignee
    if (targetUserId === currentUser.id) return

    setIsStartingChat(true)
    try {
      // 1. Obter ou criar a conversa 1:1
      const conv = await chatService.getOrCreateDirectConversation(currentUser.id, targetUserId)

      // 2. Enviar mensagem inicial citando o título da tarefa
      const initialText = `💬 Sobre a tarefa "${taskToEdit.title}" — tenho uma observação/comentário.`
      await chatService.sendMessage({
        conversationId: conv.id,
        senderId: currentUser.id,
        text: initialText,
      })

      // 3. Fechar modal e navegar ao chat com openChatConversation(conv.id)
      onClose()
      openChatConversation(conv.id)
    } catch (err: any) {
      console.error('Erro ao iniciar chat sobre tarefa:', err)
      toast({
        title: 'Erro ao abrir chat',
        description: err?.message || 'Não foi possível iniciar a conversa sobre a tarefa.',
        variant: 'destructive',
      })
    } finally {
      setIsStartingChat(false)
    }
  }

  // Enviar questionamento / observação direta do gestor nos estados de revisão/concluído
  const handleSendManagerReview = async (action: 'question' | 'maintain') => {
    if (!taskToEdit) return

    if (action === 'question' && !managerQuestionText.trim()) {
      toast({
        title: 'Campo obrigatório',
        description: 'Digite o questionamento a ser enviado ao colaborador.',
        variant: 'destructive',
      })
      return
    }

    setIsSubmittingReview(true)
    try {
      await taskService.reviewTaskComplexity({
        taskId: taskToEdit.id,
        action,
        questionTarget: action === 'question' ? managerQuestionTarget : undefined,
        notes: managerReviewNote.trim(),
        question: action === 'question' ? managerQuestionText.trim() : undefined,
      })

      toast({
        title:
          action === 'question' ? 'Questionamento enviado!' : 'Observação/Validação registrada!',
        description:
          action === 'question'
            ? 'O colaborador foi notificado via alerta sonoro e radar.'
            : 'A homologação da tarefa foi salva com sucesso.',
      })

      setShowQuestionInput(false)
      setManagerQuestionText('')
      setManagerReviewNote('')
      onSuccess()
    } catch (err: any) {
      console.error('Erro ao enviar revisão de gestor:', err)
      toast({
        title: 'Erro ao registrar revisão',
        description: err?.message || 'Não foi possível registrar a ação do gestor.',
        variant: 'destructive',
      })
    } finally {
      setIsSubmittingReview(false)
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
          try {
            const clean = taskToEdit.deadline.replace(' ', 'T')
            const parsed = new Date(clean)
            if (!isNaN(parsed.getTime())) {
              const yyyy = parsed.getFullYear()
              const mm = String(parsed.getMonth() + 1).padStart(2, '0')
              const dd = String(parsed.getDate()).padStart(2, '0')
              const hh = String(parsed.getHours()).padStart(2, '0')
              const min = String(parsed.getMinutes()).padStart(2, '0')
              setDeadlineDate(`${yyyy}-${mm}-${dd}`)
              setDeadlineTime(`${hh}:${min}`)
            } else {
              setDeadlineDate(taskToEdit.deadline.substring(0, 10))
              setDeadlineTime('18:00')
            }
          } catch (_) {
            setDeadlineDate('')
            setDeadlineTime('18:00')
          }
        } else {
          setDeadlineDate('')
          setDeadlineTime('18:00')
        }

        setHasDependency(!!taskToEdit.has_dependency)
        setDependencyUserId(taskToEdit.dependency_user || '')
        setDependencyMessage(taskToEdit.dependency_message || '')
        setDependencyStatus(taskToEdit.dependency_status || 'pendente')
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
        setSavedAttachments([])
        setPendingFiles([])
        setHasDependency(false)
        setDependencyUserId('')
        setDependencyMessage('')
        setDependencyStatus('pendente')

        // Default deadline: 3 days from now at 18:00
        const d = new Date()
        d.setDate(d.getDate() + 3)
        const yyyy = d.getFullYear()
        const mm = String(d.getMonth() + 1).padStart(2, '0')
        const dd = String(d.getDate()).padStart(2, '0')
        setDeadlineDate(`${yyyy}-${mm}-${dd}`)
        setDeadlineTime('18:00')
      }
      setShowRequestActionInput(false)
      setRequestNote('')
    }
  }, [isOpen, initialStatus, initialAssigneeId, taskToEdit, currentUser])

  // Carregar anexos existentes da tarefa ao abrir
  const loadAttachments = React.useCallback(async (taskId: string) => {
    try {
      const atts = await taskService.getAttachments(taskId)
      setSavedAttachments(atts)
    } catch (err) {
      console.error('Error loading task attachments:', err)
    }
  }, [])

  React.useEffect(() => {
    if (isOpen && taskToEdit?.id) {
      loadAttachments(taskToEdit.id)
    }
  }, [isOpen, taskToEdit?.id, loadAttachments])

  // Upload de arquivos na descrição da tarefa
  const handleUploadDescriptionFiles = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return
    const fileArray = Array.from(files)

    // Se a tarefa já existe, salva direto no backend
    if (taskToEdit) {
      setIsUploadingFiles(true)
      try {
        const uploaded = await taskService.uploadAttachments({
          taskId: taskToEdit.id,
          files: fileArray,
          uploadedBy: currentUser?.id,
        })
        setSavedAttachments((prev) => [...prev, ...uploaded])
        toast({
          title: 'Arquivo(s) anexado(s)!',
          description: `${fileArray.length} arquivo(s) adicionado(s) à tarefa.`,
        })
      } catch (err: any) {
        console.error('Error uploading description attachments:', err)
        toast({
          title: 'Erro ao anexar arquivo',
          description: err?.message || 'Não foi possível enviar o arquivo.',
          variant: 'destructive',
        })
      } finally {
        setIsUploadingFiles(false)
      }
    } else {
      // Nova tarefa ainda não salva: armazena na fila pendente
      setPendingFiles((prev) => [...prev, ...fileArray])
      toast({
        title: 'Arquivo selecionado',
        description: `${fileArray.length} arquivo(s) serão salvos ao criar a tarefa.`,
      })
    }
  }

  // Upload de arquivos em um item específico do checklist
  const handleUploadChecklistFiles = async (checklistItemId: string, files: FileList | File[]) => {
    if (!files || files.length === 0) return
    const fileArray = Array.from(files)

    if (taskToEdit) {
      setIsUploadingFiles(true)
      try {
        const uploaded = await taskService.uploadAttachments({
          taskId: taskToEdit.id,
          files: fileArray,
          checklistItemId,
          uploadedBy: currentUser?.id,
        })
        setSavedAttachments((prev) => [...prev, ...uploaded])
        toast({
          title: 'Arquivo anexado ao item!',
          description: `${fileArray.length} arquivo(s) adicionado(s) ao item do checklist.`,
        })
      } catch (err: any) {
        console.error('Error uploading checklist item attachment:', err)
        toast({
          title: 'Erro ao anexar ao item',
          description: err?.message || 'Não foi possível enviar o anexo.',
          variant: 'destructive',
        })
      } finally {
        setIsUploadingFiles(false)
      }
    } else {
      toast({
        title: 'Aviso',
        description:
          'Salve a nova tarefa primeiro para anexar arquivos diretamente aos itens do checklist.',
      })
    }
  }

  // Remover anexo salvo no backend
  const handleDeleteAttachment = async (attachmentId: string) => {
    try {
      await taskService.deleteAttachment(attachmentId)
      setSavedAttachments((prev) => prev.filter((a) => a.id !== attachmentId))
      toast({
        title: 'Anexo removido',
        description: 'O arquivo foi excluído com sucesso.',
      })
    } catch (err: any) {
      console.error('Error deleting attachment:', err)
      toast({
        title: 'Erro ao remover anexo',
        description: err?.message || 'Não foi possível remover o anexo.',
        variant: 'destructive',
      })
    }
  }

  // Remover arquivo pendente (antes de salvar tarefa nova)
  const handleRemovePendingFile = (index: number) => {
    setPendingFiles((prev) => prev.filter((_, idx) => idx !== index))
  }

  // Gestor adds item to checklist
  const handleAddChecklistItem = (text: string) => {
    if (!text.trim()) return
    const newItem: TaskChecklistItem = {
      id: 'chk_' + Math.random().toString(36).substring(2, 9),
      text: text.trim(),
      completed: false,
    }
    setChecklist((prev) => [...prev, newItem])
  }

  // Gestor removes item from checklist
  const handleRemoveChecklistItem = (id: string) => {
    setChecklist((prev) => prev.filter((i) => i.id !== id))
  }

  // Colaborador or gestor marks/unmarks checklist item with immediate strike-through and persistence
  const handleToggleChecklistItem = async (item: UnifiedChecklistItem) => {
    const nowIso = new Date().toISOString()
    const willBeCompleted = !item.completed

    const updated = checklist.map((i) =>
      i.id === item.id
        ? {
            ...i,
            completed: willBeCompleted,
            completed_at: willBeCompleted ? nowIso : undefined,
            completed_by: willBeCompleted ? currentUser?.id : undefined,
            completed_by_name: willBeCompleted ? currentUser?.name : undefined,
          }
        : i,
    )
    setChecklist(updated)

    // If editing existing task, sync directly to backend
    if (taskToEdit) {
      try {
        await taskService.update(taskToEdit.id, {
          checklist: updated,
        })
      } catch (err: any) {
        console.error('Error saving checklist toggle:', err)
        toast({
          title: 'Erro ao salvar ponto do checklist',
          description: err?.message || 'Não foi possível salvar a alteração.',
          variant: 'destructive',
        })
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

    // 1. PRAZO OBRIGATÓRIO (data E horário)
    if (!deadlineDate || !deadlineTime) {
      toast({
        title: 'Prazo obrigatório',
        description: 'É obrigatório informar o prazo com dia e horário para salvar a tarefa.',
        variant: 'destructive',
      })
      return
    }

    // Validação de dependência se estiver marcada
    if (hasDependency) {
      if (!dependencyUserId) {
        toast({
          title: 'Responsável da dependência',
          description: 'Selecione o colaborador responsável pela liberação desta tarefa.',
          variant: 'destructive',
        })
        return
      }
      if (!dependencyMessage.trim() || dependencyMessage.trim().length < 5) {
        toast({
          title: 'Mensagem de dependência necessária',
          description:
            'Descreva em detalhes o que o colaborador precisa liberar/fazer (mín. 5 caracteres).',
          variant: 'destructive',
        })
        return
      }
    }

    setLoading(true)
    try {
      // Montar prazo ISO formatado (UTC)
      const combinedDateTime = `${deadlineDate}T${deadlineTime}:00Z`
      const deadlineIso =
        new Date(combinedDateTime).toISOString().replace('T', ' ').substring(0, 19) + 'Z'

      const finalAssignee = assigneeId && assigneeId !== '__none__' ? assigneeId : undefined
      const finalStatus = !finalAssignee && status === 'Disponível' ? 'Disponível' : status

      if (isEditing && taskToEdit) {
        if (!isGestor && !isAssignee) {
          toast({
            title: 'Permissão negada',
            description: 'Você só pode editar tarefas que estejam atribuídas a você.',
            variant: 'destructive',
          })
          return
        }

        const updatePayload: Partial<TaskRecord> = {
          title: title.trim(),
          description: description.trim(),
          deadline: deadlineIso,
          checklist,
        }

        if (isGestor) {
          updatePayload.status = finalStatus
          updatePayload.assignee = finalAssignee || (null as any)
          updatePayload.sector = sector || currentUser?.sector || 'Fiscal'
        }

        // Atualizar dependência se alterada
        if (hasDependency) {
          updatePayload.has_dependency = true
          updatePayload.dependency_user = dependencyUserId
          updatePayload.dependency_message = dependencyMessage.trim()
          updatePayload.dependency_status = dependencyStatus
          if (!taskToEdit.dependency_communicated_at) {
            updatePayload.dependency_communicated_at = new Date().toISOString()
          }
        } else if (taskToEdit.has_dependency) {
          updatePayload.has_dependency = false
          updatePayload.dependency_status = 'resolvido'
        }

        await taskService.update(taskToEdit.id, updatePayload)

        // Se ativou dependência ou trocou colaborador de dependência, disparar endpoint de alerta
        if (
          hasDependency &&
          (taskToEdit.dependency_user !== dependencyUserId || !taskToEdit.has_dependency)
        ) {
          try {
            await taskService.setTaskDependency({
              taskId: taskToEdit.id,
              action: 'set',
              dependencyUserId,
              message: dependencyMessage.trim(),
            })
          } catch (depErr) {
            console.warn('Erro ao disparar alerta de dependência via endpoint:', depErr)
          }
        }

        toast({
          title: 'Tarefa atualizada!',
          description: `As alterações em "${title}" foram salvas.`,
        })
      } else {
        // Criação de nova tarefa com checagem do radar de similaridade
        // Se for gestor, forceRelease garante que o cadastro entre direto no quadro sem pendência
        const radarResult = await taskService.saveWithRadar({
          title: title.trim(),
          description: description.trim(),
          assignee: finalAssignee,
          deadline: deadlineIso,
          status: finalStatus,
          sector: sector || currentUser?.sector || 'Fiscal',
          order: Date.now(),
          checklist,
          forceRelease: isGestor,
          has_dependency: hasDependency,
          dependency_user: hasDependency ? dependencyUserId : undefined,
          dependency_message: hasDependency ? dependencyMessage.trim() : undefined,
          dependency_status: hasDependency ? 'pendente' : undefined,
          dependency_communicated_at: hasDependency ? new Date().toISOString() : undefined,
        } as any)

        // Se cadastrou com dependência, disparar alerta em tempo real para a pessoa marcada
        if (hasDependency && radarResult?.task?.id && dependencyUserId) {
          try {
            await taskService.setTaskDependency({
              taskId: radarResult.task.id,
              action: 'set',
              dependencyUserId,
              message: dependencyMessage.trim(),
            })
          } catch (depErr) {
            console.warn('Erro ao registrar alerta de dependência inicial:', depErr)
          }
        }

        if (radarResult.heldForReview) {
          // A tarefa foi retida para liberação do gestor por duplicata/similaridade
          toast({
            title: 'Tarefa enviada para análise de liberação!',
            description:
              radarResult.message ||
              'Foi detectada similaridade com outra tarefa existente. A tarefa aguarda aprovação de um gestor.',
            duration: 8000,
          })

          // Se tiver arquivos pendentes, anexar à coleção pending_tasks
          if (pendingFiles.length > 0 && radarResult.pendingTaskId) {
            try {
              const formData = new FormData()
              for (const file of pendingFiles) {
                formData.append('attachments', file)
              }
              await pb.collection('pending_tasks').update(radarResult.pendingTaskId, formData)
            } catch (pErr) {
              console.warn('Erro ao anexar arquivos na tarefa pendente:', pErr)
            }
          }
        } else {
          // Cadastrada diretamente
          const createdTask = radarResult.task

          if (pendingFiles.length > 0 && createdTask?.id) {
            try {
              await taskService.uploadAttachments({
                taskId: createdTask.id,
                files: pendingFiles,
                uploadedBy: currentUser?.id,
              })
            } catch (uploadErr) {
              console.error('Error uploading pending files after creation:', uploadErr)
            }
          }

          toast({
            title: 'Tarefa criada com sucesso!',
            description: `"${title}" foi adicionada ao sistema.`,
          })
        }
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
              <div className="flex items-center gap-2">
                {/* Botão para o Gestor conversar sobre a tarefa na conversa 1:1 com o responsável */}
                {isGestor &&
                  isEditing &&
                  taskToEdit &&
                  taskToEdit.assignee &&
                  taskToEdit.assignee !== currentUser?.id && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isStartingChat}
                      onClick={handleChatAboutTask}
                      className="h-8 px-2.5 text-xs font-semibold border-indigo-300 text-indigo-700 hover:bg-indigo-50 hover:text-indigo-800 gap-1.5 shadow-2xs"
                      title="Conversar sobre a tarefa com o responsável via Chat 1:1"
                    >
                      {isStartingChat ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <MessageCircle className="w-3.5 h-3.5 text-indigo-600" />
                      )}
                      <span>Conversar sobre a tarefa</span>
                    </Button>
                  )}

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
            </div>
            <DialogDescription className="text-xs text-slate-500">
              {isEditing
                ? isGestor
                  ? 'Controle total da tarefa: editar campos, reatribuir, alterar status e auditoria de complexidade.'
                  : isAssignee
                    ? 'Você é o responsável por esta tarefa: execute os pontos e descreva a entrega para conclusão com pontuação justa.'
                    : 'Modo somente leitura: tarefa atribuída a outro membro da equipe.'
                : 'Preencha os dados e anexe os passos do checklist predefinidos pelo gestor.'}
            </DialogDescription>
          </DialogHeader>

          {/* PAINEL DE COMPLEXIDADE E AUDITORIA (Se a tarefa foi concluída ou avaliada) */}
          {taskToEdit && (taskToEdit.status === 'Concluído' || taskToEdit.complexity_score) && (
            <div className="rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50/70 via-white to-purple-50/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-indigo-600 text-white shadow-2xs">
                    <Sparkles className="w-4 h-4" />
                  </span>
                  <div>
                    <h5 className="text-xs font-bold text-slate-900">
                      Avaliação de Complexidade (Agente IA)
                    </h5>
                    <span className="text-[10px] text-slate-500">
                      Ponderação inteligente e combate a inchaço de atividades
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className="bg-indigo-600 text-white font-black text-xs px-2.5 py-0.5 border-none shadow-xs"
                  >
                    <Award className="w-3.5 h-3.5 mr-1 text-amber-300" />
                    {taskToEdit.complexity_score ?? 0} PONTOS
                  </Badge>

                  {taskToEdit.complexity_level && (
                    <Badge
                      variant="outline"
                      className="text-[10px] font-semibold uppercase bg-white text-indigo-700 border-indigo-300"
                    >
                      Nível {taskToEdit.complexity_level.replace('_', ' ')}
                    </Badge>
                  )}
                </div>
              </div>

              {/* Justificativa transparente da IA */}
              {taskToEdit.complexity_reason && (
                <div className="bg-white/90 border border-indigo-100 rounded-lg p-2.5 text-xs text-slate-700">
                  <span className="font-bold text-indigo-950 block text-[11px] mb-0.5">
                    Por que valeu estes pontos:
                  </span>
                  <p className="leading-relaxed text-slate-600">{taskToEdit.complexity_reason}</p>
                </div>
              )}

              {/* Alerta de tarefa suspeita de inchaço */}
              {taskToEdit.is_suspicious && (
                <div className="bg-amber-50 border border-amber-300 rounded-lg p-2.5 flex items-start gap-2 text-xs text-amber-900">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block">Sinalização de Suspeita de Inchaço:</span>
                    <p className="mt-0.5 text-amber-800">
                      {taskToEdit.suspicion_reason ||
                        'Tarefa com indício de tempo curto, fragmentação ou similaridade que requer validação do gestor.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Questionamento do Gestor */}
              {taskToEdit.manager_question && (
                <div className="bg-purple-50 border border-purple-200 rounded-lg p-2.5 text-xs text-purple-950 space-y-1">
                  <span className="font-bold flex items-center gap-1.5 text-purple-900">
                    <HelpCircle className="w-3.5 h-3.5 text-purple-600" />
                    Questionamento do Gestor:
                  </span>
                  <p className="text-purple-800 italic">"{taskToEdit.manager_question}"</p>
                  {taskToEdit.manager_review_notes && (
                    <p className="text-[11px] text-slate-600">
                      Obs: {taskToEdit.manager_review_notes}
                    </p>
                  )}
                </div>
              )}

              {/* Descrição obrigatória da entrega realizada */}
              {taskToEdit.completion_description && (
                <div className="pt-1 border-t border-indigo-100/80">
                  <span className="text-[11px] font-bold text-slate-700 block">
                    O que foi feito e resultado obtido (Relatado pelo colaborador):
                  </span>
                  <p className="text-xs text-slate-700 bg-white/70 p-2 rounded-md border border-slate-200 mt-1">
                    {taskToEdit.completion_description}
                  </p>
                </div>
              )}

              {/* Histórico transparente */}
              {(() => {
                let historyList: any[] = []
                const rawHist = (taskToEdit as any).completion_history
                if (Array.isArray(rawHist)) {
                  historyList = rawHist
                } else if (typeof rawHist === 'string' && rawHist.trim().length > 0) {
                  try {
                    const parsed = JSON.parse(rawHist)
                    if (Array.isArray(parsed)) historyList = parsed
                  } catch {
                    /* intentionally ignored */
                  }
                }

                if (historyList.length === 0) return null

                return (
                  <div className="pt-1 text-[10px] text-slate-500">
                    <span className="font-semibold text-slate-600 flex items-center gap-1 mb-1">
                      <History className="w-3 h-3 text-slate-400" />
                      Histórico de Conclusão e Auditoria:
                    </span>
                    <div className="space-y-1 max-h-24 overflow-y-auto">
                      {historyList.map((hist, idx) => (
                        <div
                          key={idx}
                          className="bg-white/80 p-1.5 rounded border border-slate-100 flex items-center justify-between"
                        >
                          <span>
                            <strong className="text-slate-700">
                              {hist.user_name || 'Usuário'}
                            </strong>
                            :{' '}
                            {hist.action === 'completed'
                              ? 'Concluiu a tarefa'
                              : hist.action === 'manager_maintain'
                                ? 'Manteve pontuação'
                                : hist.action === 'manager_adjust'
                                  ? `Ajustou pontos para ${hist.new_score} pts`
                                  : hist.action === 'manager_question'
                                    ? 'Questionou descrição'
                                    : hist.action === 'postponed'
                                      ? `Adiou prazo (${hist.postpone_number || 1}ª vez)`
                                      : hist.action}
                          </span>
                          <span className="text-slate-400 ml-2">
                            {hist.timestamp
                              ? hist.timestamp.substring(0, 16).replace('T', ' ')
                              : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })()}
            </div>
          )}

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
                disabled={!canEditTaskFields}
                className={`border-slate-300 focus-visible:ring-indigo-500 text-sm ${
                  !canEditTaskFields ? 'bg-slate-100 text-slate-700 cursor-not-allowed' : ''
                }`}
                required
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="task-desc" className="text-slate-700 font-medium text-xs">
                  Descrição detalhada
                </Label>
                {/* Botão de Anexar Arquivo na área da Descrição */}
                {canEditTaskFields && (
                  <label
                    className="cursor-pointer inline-flex items-center gap-1.5 text-xs text-indigo-600 hover:text-indigo-700 font-medium px-2 py-0.5 rounded-md hover:bg-indigo-50 border border-indigo-200 transition-colors"
                    title="Anexar arquivos à descrição da tarefa"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>Anexar Arquivo</span>
                    <input
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          handleUploadDescriptionFiles(e.target.files)
                          e.target.value = ''
                        }
                      }}
                    />
                  </label>
                )}
              </div>
              <Textarea
                id="task-desc"
                placeholder="Descreva o escopo, orientações ou links para execução..."
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={!canEditTaskFields}
                className={`border-slate-300 focus-visible:ring-indigo-500 text-xs ${
                  !canEditTaskFields ? 'bg-slate-100 text-slate-700 cursor-not-allowed' : ''
                }`}
              />

              {/* LISTAGEM DOS ARQUIVOS ANEXADOS NA DESCRIÇÃO DA TAREFA */}
              {/* 1. Arquivos já salvos no backend (sem checklist_item_id) */}
              {savedAttachments.filter((a) => !a.checklist_item_id).length > 0 && (
                <div className="mt-2 space-y-1 bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 mb-1">
                    <span className="flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5 text-indigo-600" />
                      Arquivos Anexados (
                      {savedAttachments.filter((a) => !a.checklist_item_id).length}):
                    </span>
                    {isUploadingFiles && (
                      <span className="text-indigo-600 flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" /> Enviando...
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {savedAttachments
                      .filter((a) => !a.checklist_item_id)
                      .map((att) => {
                        const fileUrl = taskService.getAttachmentUrl(att)
                        const fileName = att.name || att.file || 'Arquivo'

                        return (
                          <div
                            key={att.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 transition-colors shadow-2xs group"
                          >
                            <a
                              href={fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              download={fileName}
                              className="flex items-center gap-2 flex-1 min-w-0 text-slate-800 hover:text-indigo-600"
                              title={`Baixar ou abrir ${fileName}`}
                            >
                              <FileIcon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              <span className="text-xs truncate font-medium">{fileName}</span>
                            </a>
                            <div className="flex items-center gap-1 shrink-0">
                              <a
                                href={fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                download={fileName}
                                className="p-1 text-slate-400 hover:text-indigo-600 transition-colors"
                                title="Baixar arquivo"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </a>
                              {canEditTaskFields && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAttachment(att.id)}
                                  className="p-1 text-slate-400 hover:text-rose-600 transition-colors"
                                  title="Remover anexo"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                  </div>
                </div>
              )}

              {/* 2. Arquivos pendentes para nova tarefa ainda não criada */}
              {pendingFiles.length > 0 && (
                <div className="mt-2 space-y-1 bg-amber-50/60 border border-amber-200 rounded-xl p-2.5">
                  <div className="text-[11px] font-semibold text-amber-900 mb-1 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-amber-600" />
                    Arquivos selecionados para salvar ({pendingFiles.length}):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {pendingFiles.map((file, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-amber-200 text-slate-800 text-xs shadow-2xs"
                      >
                        <div className="flex items-center gap-1.5 truncate flex-1 min-w-0">
                          <FileIcon className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span className="truncate font-medium">{file.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemovePendingFile(idx)}
                          className="text-slate-400 hover:text-rose-600 p-1"
                          title="Remover"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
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

            {/* PRAZO OBRIGATÓRIO (DIA + HORÁRIO) */}
            <div className="p-3 bg-indigo-50/40 border border-indigo-100 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-slate-800 font-bold text-xs flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-indigo-600" />
                  Prazo de Entrega (Obrigatório) <span className="text-rose-500">*</span>
                </Label>
                {isEditing && (isGestor || isAssignee) && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsPostponeModalOpen(true)}
                    className="h-6 text-[11px] font-semibold border-amber-300 text-amber-800 hover:bg-amber-100/60 gap-1"
                  >
                    <RotateCcw className="w-3 h-3 text-amber-600" />
                    Adiar com Justificativa
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="task-deadline-date" className="text-slate-600 text-[11px]">
                    Data da entrega <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="task-deadline-date"
                    type="date"
                    value={deadlineDate}
                    onChange={(e) => setDeadlineDate(e.target.value)}
                    disabled={!canEditTaskFields}
                    className={`border-slate-300 focus-visible:ring-indigo-500 text-xs bg-white ${
                      !canEditTaskFields ? 'bg-slate-100 text-slate-700 cursor-not-allowed' : ''
                    }`}
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="task-deadline-time" className="text-slate-600 text-[11px]">
                    Horário limite <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="task-deadline-time"
                    type="time"
                    value={deadlineTime}
                    onChange={(e) => setDeadlineTime(e.target.value)}
                    disabled={!canEditTaskFields}
                    className={`border-slate-300 focus-visible:ring-indigo-500 text-xs bg-white ${
                      !canEditTaskFields ? 'bg-slate-100 text-slate-700 cursor-not-allowed' : ''
                    }`}
                    required
                  />
                </div>
              </div>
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

            {/* DEPENDÊNCIA DE TERCEIROS (OPCIONAL NO CADASTRO / EDIÇÃO) */}
            <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/50 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hasDependency}
                    onChange={(e) => setHasDependency(e.target.checked)}
                    disabled={!canEditTaskFields}
                    className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500"
                  />
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Users2 className="w-3.5 h-3.5 text-blue-600" />
                    Esta tarefa depende de outra pessoa para fluir
                  </span>
                </label>

                {hasDependency && isEditing && (
                  <Badge
                    variant="outline"
                    className={`text-[10px] font-semibold ${
                      dependencyStatus === 'resolvido'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-amber-100 text-amber-800 border-amber-300'
                    }`}
                  >
                    {dependencyStatus === 'resolvido' ? 'Liberado' : 'Pendente de liberação'}
                  </Badge>
                )}
              </div>

              {hasDependency && (
                <div className="space-y-2 pt-1 border-t border-blue-100">
                  <p className="text-[11px] text-slate-600">
                    O colaborador selecionado receberá um{' '}
                    <strong>alerta sonoro em tempo real</strong> com a sua solicitação.
                  </p>

                  <div className="space-y-1">
                    <Label htmlFor="dep-user" className="text-[11px] font-semibold text-slate-700">
                      Colaborador responsável pela dependência{' '}
                      <span className="text-rose-500">*</span>
                    </Label>
                    <Select
                      value={dependencyUserId}
                      onValueChange={setDependencyUserId}
                      disabled={!canEditTaskFields}
                    >
                      <SelectTrigger id="dep-user" className="border-slate-300 text-xs bg-white">
                        <SelectValue placeholder="Selecione quem precisa liberar algo..." />
                      </SelectTrigger>
                      <SelectContent>
                        {allUsers
                          .filter((u) => u.id !== currentUser?.id)
                          .map((u) => (
                            <SelectItem key={u.id} value={u.id} className="text-xs">
                              {u.name} ({u.sector} -{' '}
                              {u.role === 'gestor' ? 'Gestor' : 'Colaborador'})
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dep-msg" className="text-[11px] font-semibold text-slate-700">
                      O que essa pessoa precisa liberar/fazer?{' '}
                      <span className="text-rose-500">*</span>
                    </Label>
                    <Textarea
                      id="dep-msg"
                      rows={2}
                      placeholder="Ex: Liberar acesso ao banco X, assinar documento Y, enviar planilha de conciliação..."
                      value={dependencyMessage}
                      onChange={(e) => setDependencyMessage(e.target.value)}
                      disabled={!canEditTaskFields}
                      className="text-xs border-slate-300 bg-white focus-visible:ring-blue-500"
                    />
                  </div>

                  {/* Botão de resolver dependência se usuário for o responsável pela pendência ou gestor */}
                  {isEditing && taskToEdit?.has_dependency && dependencyStatus !== 'resolvido' && (
                    <div className="pt-1 flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        onClick={async () => {
                          try {
                            await taskService.setTaskDependency({
                              taskId: taskToEdit.id,
                              action: 'resolve',
                            })
                            setDependencyStatus('resolvido')
                            toast({
                              title: 'Dependência resolvida!',
                              description: 'A pendência foi marcada como liberada.',
                            })
                            onSuccess()
                          } catch (err: any) {
                            toast({
                              title: 'Erro ao resolver dependência',
                              description: err?.message,
                              variant: 'destructive',
                            })
                          }
                        }}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 font-semibold gap-1.5"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Marcar Dependência como Liberada
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* CHECKLIST DA TAREFA: UNIFICADO COM TÍTULO, BARRA E RISCO IMEDIATO */}
            <UnifiedChecklistView
              title="Pontos a Serem Feitos"
              subtitle={
                isGestor
                  ? 'Gestor: cadastre os pontos e anexe arquivos se necessário. Colaborador pode anexar comprovantes ao executar.'
                  : 'Colaborador: marque cada ponto à medida que concluir e anexe arquivos quando necessário.'
              }
              items={checklist.map((c) => ({
                id: c.id,
                text: c.text,
                sector: sector,
                completed: c.completed,
                completed_at: c.completed_at,
                completed_by: c.completed_by,
                completed_by_name: c.completed_by_name,
                attachments: savedAttachments.filter((a) => a.checklist_item_id === c.id),
              }))}
              isGestor={isGestor}
              canAttach={canEditTaskFields}
              onToggleItem={handleToggleChecklistItem}
              onAddItem={isGestor ? handleAddChecklistItem : undefined}
              onRemoveItem={isGestor ? handleRemoveChecklistItem : undefined}
              onAttachFiles={handleUploadChecklistFiles}
              onRemoveAttachment={handleDeleteAttachment}
              onGetAttachmentUrl={taskService.getAttachmentUrl}
              onOpenHelp={(unifiedItem) => {
                setHelpActivity({
                  title: unifiedItem.text,
                  description: `Atividade parte da tarefa "${title}": ${description || ''}`,
                  sector: sector,
                })
                setHelpModalOpen(true)
              }}
              emptyMessage="Nenhum ponto adicionado ao checklist desta tarefa."
            />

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
                  {taskToEdit.status !== 'Concluído' && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setIsCompletionModalOpen(true)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 shadow-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Concluir Tarefa com Avaliação de Complexidade
                    </Button>
                  )}

                  {taskToEdit.status !== 'Em Revisão' && taskToEdit.status !== 'Concluído' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleSendForReview}
                      disabled={actionLoading}
                      className="text-xs border-indigo-200 text-indigo-700 hover:bg-indigo-50 gap-1.5"
                    >
                      <CheckCheck className="w-3.5 h-3.5 text-indigo-600" />
                      Enviar para Revisão do Gestor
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

            {/* GESTOR REVIEW / QUESTIONING AREA (Para tarefas em revisão ou já concluídas) */}
            {isGestor &&
              isEditing &&
              taskToEdit &&
              (taskToEdit.status === 'Em Revisão' || taskToEdit.status === 'Concluído') && (
                <div className="rounded-2xl border border-purple-200 bg-purple-50/70 p-3.5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs text-purple-950">
                      <span className="font-bold flex items-center gap-1.5 text-purple-900">
                        <HelpCircle className="w-4 h-4 text-purple-600" />
                        {taskToEdit.status === 'Em Revisão'
                          ? 'Auditoria da Entrega (Aguardando Aprovação)'
                          : 'Revisão / Observação de Gestão'}
                      </span>
                      <span className="text-[11px] text-purple-800">
                        {taskToEdit.status === 'Em Revisão'
                          ? 'Avalie os itens executados. Você pode aprovar diretamente ou questionar o colaborador.'
                          : 'Você pode registrar questionamentos ou observações que notificam o colaborador via radar e som.'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      {taskToEdit.status === 'Em Revisão' && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleApprove}
                          disabled={actionLoading || isSubmittingReview}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1 shrink-0 h-8"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          Aprovar e Concluir
                        </Button>
                      )}

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setShowQuestionInput((prev) => !prev)}
                        className="border-purple-300 text-purple-800 hover:bg-purple-100 text-xs font-semibold gap-1 h-8"
                      >
                        <HelpCircle className="w-3.5 h-3.5 text-purple-600" />
                        {showQuestionInput ? 'Ocultar Questionamento' : 'Questionar / Observar'}
                      </Button>
                    </div>
                  </div>

                  {showQuestionInput && (
                    <div className="pt-2 border-t border-purple-200/80 space-y-3 animate-in fade-in-50">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold text-purple-900">
                            Alvo do Questionamento
                          </Label>
                          <Select
                            value={managerQuestionTarget}
                            onValueChange={(val: any) => setManagerQuestionTarget(val)}
                          >
                            <SelectTrigger className="bg-white border-purple-200 text-xs h-8">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="description" className="text-xs">
                                Descrição / Execução da Entrega
                              </SelectItem>
                              <SelectItem value="score" className="text-xs">
                                Pontuação / Complexidade
                              </SelectItem>
                              <SelectItem value="postpone" className="text-xs">
                                Motivo do Adiamento
                              </SelectItem>
                              <SelectItem value="dependency" className="text-xs">
                                Dependência de Terceiros
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold text-purple-900">
                            Nota interna do gestor (opcional)
                          </Label>
                          <Input
                            placeholder="Ex: Alinhado em reunião..."
                            value={managerReviewNote}
                            onChange={(e) => setManagerReviewNote(e.target.value)}
                            className="bg-white border-purple-200 text-xs h-8"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold text-purple-900">
                          Pergunta / Questionamento ao Colaborador{' '}
                          <span className="text-rose-500">*</span>
                        </Label>
                        <Textarea
                          placeholder="Ex: Por favor detalhe como foi realizado o procedimento e anexe o comprovante..."
                          rows={2}
                          value={managerQuestionText}
                          onChange={(e) => setManagerQuestionText(e.target.value)}
                          className="bg-white border-purple-200 text-xs"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[10px] text-purple-700 italic">
                          Gera notificação sonora imediata e popup com botão "Ver Tarefa" para o
                          colaborador.
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setShowQuestionInput(false)
                              setManagerQuestionText('')
                            }}
                            disabled={isSubmittingReview}
                            className="text-xs h-8 text-purple-800"
                          >
                            Cancelar
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleSendManagerReview('question')}
                            disabled={isSubmittingReview || !managerQuestionText.trim()}
                            className="bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold gap-1.5 h-8 shadow-xs"
                          >
                            {isSubmittingReview ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            Enviar Questionamento
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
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
                {isEditing &&
                  taskToEdit &&
                  taskToEdit.status !== 'Concluído' &&
                  (isGestor || isAssignee) && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setIsCompletionModalOpen(true)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Concluir Tarefa
                    </Button>
                  )}

                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  disabled={loading || deleting}
                  className="border-slate-300 text-slate-700 text-xs"
                >
                  Fechar
                </Button>
                {canEditTaskFields && (
                  <Button
                    type="submit"
                    disabled={loading || deleting}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white gap-2 text-xs font-semibold"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    {isEditing ? 'Salvar Alterações' : 'Criar Tarefa'}
                  </Button>
                )}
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

      {/* Modal de Conclusão Obrigatória com Avaliação do Agente de IA */}
      <TaskCompletionModal
        isOpen={isCompletionModalOpen}
        onClose={() => setIsCompletionModalOpen(false)}
        task={taskToEdit}
        onSuccess={() => {
          setIsCompletionModalOpen(false)
          onSuccess()
          onClose()
        }}
      />

      {/* Modal de Adiamento de Tarefa com Justificativa e Novo Prazo */}
      <TaskPostponeModal
        isOpen={isPostponeModalOpen}
        onClose={() => setIsPostponeModalOpen(false)}
        task={taskToEdit}
        onSuccess={(updated) => {
          setIsPostponeModalOpen(false)
          if (updated?.deadline) {
            try {
              const clean = updated.deadline.replace(' ', 'T')
              const parsed = new Date(clean)
              if (!isNaN(parsed.getTime())) {
                const yyyy = parsed.getFullYear()
                const mm = String(parsed.getMonth() + 1).padStart(2, '0')
                const dd = String(parsed.getDate()).padStart(2, '0')
                const hh = String(parsed.getHours()).padStart(2, '0')
                const min = String(parsed.getMinutes()).padStart(2, '0')
                setDeadlineDate(`${yyyy}-${mm}-${dd}`)
                setDeadlineTime(`${hh}:${min}`)
              }
            } catch {
              /* intentionally ignored */
            }
          }
          onSuccess()
        }}
      />

      {/* Modal de Ajuda Infolegis para os pontos do checklist da tarefa */}
      {helpActivity && (
        <InfolegisHelpModal
          isOpen={helpModalOpen}
          onClose={() => {
            setHelpModalOpen(false)
            setHelpActivity(null)
          }}
          activityTitle={helpActivity.title}
          activityDescription={helpActivity.description}
          activitySector={helpActivity.sector}
        />
      )}
    </>
  )
}
