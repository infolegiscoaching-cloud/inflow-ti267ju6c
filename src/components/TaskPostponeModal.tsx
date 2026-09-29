import React, { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { taskService } from '@/services/dataService'
import { toast } from '@/hooks/use-toast'
import type { TaskRecord } from '@/types'
import { formatDeadline } from '@/lib/formatters'
import {
  CalendarClock,
  Clock,
  AlertTriangle,
  Loader2,
  Calendar,
  History,
  RotateCcw,
} from 'lucide-react'

interface TaskPostponeModalProps {
  isOpen: boolean
  onClose: () => void
  task: TaskRecord | null
  onSuccess: (updatedTask?: any) => void
}

const MIN_REASON_CHARS = 15

export const TaskPostponeModal: React.FC<TaskPostponeModalProps> = ({
  isOpen,
  onClose,
  task,
  onSuccess,
}) => {
  const [reason, setReason] = useState('')
  const [newDate, setNewDate] = useState('')
  const [newTime, setNewTime] = useState('18:00')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (isOpen && task) {
      setReason('')
      // Sugerir prazo de amanhã às 18:00 por padrão
      const tomorrow = new Date()
      tomorrow.setDate(tomorrow.getDate() + 1)
      const yyyy = tomorrow.getFullYear()
      const mm = String(tomorrow.getMonth() + 1).padStart(2, '0')
      const dd = String(tomorrow.getDate()).padStart(2, '0')
      setNewDate(`${yyyy}-${mm}-${dd}`)
      setNewTime('18:00')
    }
  }, [isOpen, task])

  if (!task) return null

  const charCount = reason.trim().length
  const isValidReason = charCount >= MIN_REASON_CHARS
  const isValidDate = Boolean(newDate && newTime)
  const isFormValid = isValidReason && isValidDate

  const deadlineInfo = formatDeadline(task.deadline)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!isValidReason) {
      toast({
        title: 'Motivo insuficiente',
        description: `Por favor, detalhe o motivo do adiamento com pelo menos ${MIN_REASON_CHARS} caracteres.`,
        variant: 'destructive',
      })
      return
    }

    if (!isValidDate) {
      toast({
        title: 'Novo prazo obrigatório',
        description: 'Informe a nova data e o novo horário para entrega.',
        variant: 'destructive',
      })
      return
    }

    // Montar nova data e hora
    const combinedIso = `${newDate}T${newTime}:00Z`

    setLoading(true)
    try {
      const res = await taskService.postponeTask({
        taskId: task.id,
        reason: reason.trim(),
        newDeadline: combinedIso,
      })

      toast({
        title: 'Tarefa adiada com sucesso',
        description: `O novo prazo e a justificativa foram registrados no histórico para consulta do gestor.`,
      })

      onSuccess(res?.task)
      onClose()
    } catch (err: any) {
      console.error('Erro ao adiar tarefa:', err)
      toast({
        title: 'Erro ao adiar tarefa',
        description: err?.message || 'Não foi possível registrar o adiamento da tarefa.',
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
          <div className="flex items-center gap-2 mb-1">
            <span className="p-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
              <CalendarClock className="w-5 h-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-900">
                Adiar Tarefa com Justificativa
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                O motivo e o novo prazo ficarão registrados no histórico da tarefa para o gestor.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Resumo da tarefa atual */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-500">Tarefa:</span>
            {task.sector && (
              <Badge variant="outline" className="text-[10px] bg-white">
                {task.sector}
              </Badge>
            )}
          </div>
          <p className="text-sm font-bold text-slate-900">{task.title}</p>
          <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/60">
            <span className="text-slate-500 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              Prazo atual:
            </span>
            {deadlineInfo ? (
              <span
                className={`font-semibold flex items-center gap-1 ${
                  deadlineInfo.isOverdue
                    ? 'text-rose-600'
                    : deadlineInfo.isUrgentAmber
                      ? 'text-amber-700'
                      : 'text-slate-700'
                }`}
              >
                {deadlineInfo.formatted} ({deadlineInfo.remainingText})
              </span>
            ) : (
              <span className="text-slate-400">Sem prazo</span>
            )}
          </div>

          {task.is_postponed && (
            <div className="flex items-center gap-1.5 text-[11px] text-amber-800 bg-amber-100/70 px-2 py-1 rounded-md">
              <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
              <span>
                Esta tarefa já foi adiada <strong>{task.postpone_count || 1}x</strong>{' '}
                anteriormente.
              </span>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-1">
          {/* Novo Prazo: Data + Horário (Obrigatórios) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label
                htmlFor="postpone-date"
                className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                Nova Data <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="postpone-date"
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="text-xs border-slate-300"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="postpone-time"
                className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                Novo Horário <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="postpone-time"
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                className="text-xs border-slate-300"
                required
              />
            </div>
          </div>

          {/* Motivo do adiamento com contagem */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label
                htmlFor="postpone-reason"
                className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                Motivo do Adiamento <span className="text-rose-500">*</span>
              </Label>
              <span
                className={`text-[11px] font-semibold ${
                  isValidReason ? 'text-emerald-600' : 'text-amber-600'
                }`}
              >
                {charCount}/{MIN_REASON_CHARS} caracteres mín.
              </span>
            </div>

            <Textarea
              id="postpone-reason"
              rows={3}
              placeholder="Ex: Aguardando retorno da documentação pelo cliente X para validar as guias; reunião remarcada para amanhã cedo..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={`text-xs border-slate-300 focus-visible:ring-amber-500 ${
                charCount > 0 && !isValidReason ? 'border-amber-400 bg-amber-50/20' : ''
              }`}
              required
            />

            {!isValidReason && charCount > 0 && (
              <p className="text-[11px] text-amber-700 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-amber-500" />
                Faltam {MIN_REASON_CHARS - charCount} caracteres para atingir o mínimo.
              </p>
            )}

            <p className="text-[11px] text-slate-400 flex items-center gap-1">
              <History className="w-3 h-3 text-slate-400" />
              O gestor terá acesso ao motivo e poderá questionar ou aprovar o adiamento na
              auditoria.
            </p>
          </div>

          <DialogFooter className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={loading}
              className="text-xs border-slate-300"
            >
              Cancelar
            </Button>

            <Button
              type="submit"
              size="sm"
              disabled={loading || !isFormValid}
              className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold gap-1.5 shadow-xs"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Salvando adiamento...
                </>
              ) : (
                <>
                  <CalendarClock className="w-3.5 h-3.5" />
                  Confirmar Novo Prazo
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
