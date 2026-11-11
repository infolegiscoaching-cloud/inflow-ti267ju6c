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

    // Montar nova data e hora no FUSO LOCAL do usuário (o backend armazena em UTC).
    // Sem sufixo "Z": antes, o horário digitado era tratado como UTC e a hora real se perdia.
    const combinedLocal = `${newDate}T${newTime}:00`
    const parsedLocal = new Date(combinedLocal)
    const combinedIso = isNaN(parsedLocal.getTime())
      ? ''
      : parsedLocal.toISOString().replace('T', ' ').substring(0, 19) + 'Z'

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
      <DialogContent className="sm:max-w-[540px] bg-[#161922] border border-white/10">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/30">
              <CalendarClock className="w-5 h-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-bold text-[#F8FAFC]">
                Adiar Tarefa com Justificativa
              </DialogTitle>
              <DialogDescription className="text-xs text-[#CBD5E1]">
                O motivo e o novo prazo ficarão registrados no histórico da tarefa para o gestor.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Resumo da tarefa atual */}
        <div className="bg-[#0B0C11] border border-white/10 rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="font-semibold text-[#CBD5E1]">Tarefa:</span>
            {task.sector && (
              <Badge
                variant="outline"
                className="text-[10px] bg-[#1B1F2A] border-white/10 text-[#CBD5E1]"
              >
                {task.sector}
              </Badge>
            )}
          </div>
          <p className="text-sm font-bold text-[#F8FAFC]">{task.title}</p>
          <div className="flex items-center justify-between text-xs pt-1 border-t border-white/10 gap-2 flex-wrap">
            <span className="text-[#CBD5E1] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#475569]" />
              Prazo atual:
            </span>
            {deadlineInfo ? (
              <span
                className={`font-semibold flex items-center gap-1 ${
                  deadlineInfo.isOverdue
                    ? 'text-rose-400'
                    : deadlineInfo.isUrgentAmber
                      ? 'text-amber-400'
                      : 'text-[#F8FAFC]'
                }`}
              >
                {deadlineInfo.formatted} ({deadlineInfo.remainingText})
              </span>
            ) : (
              <span className="text-[#475569]">Sem prazo</span>
            )}
          </div>

          {task.is_postponed && (
            <div className="flex items-center gap-1.5 text-[11px] text-amber-300 bg-amber-500/10 px-2 py-1 rounded-md">
              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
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
                className="text-xs font-semibold text-[#CBD5E1] flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5 text-amber-400" />
                Nova Data <span className="text-rose-400">*</span>
              </Label>
              <Input
                id="postpone-date"
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="text-xs border-white/10 bg-[#0B0C11] text-[#F8FAFC] focus-visible:ring-[#D4AF37]/60"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="postpone-time"
                className="text-xs font-semibold text-[#CBD5E1] flex items-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                Novo Horário <span className="text-rose-400">*</span>
              </Label>
              <Input
                id="postpone-time"
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                className="text-xs border-white/10 bg-[#0B0C11] text-[#F8FAFC] focus-visible:ring-[#D4AF37]/60"
                required
              />
            </div>
          </div>
          {/* Motivo do adiamento com contagem */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label
                htmlFor="postpone-reason"
                className="text-xs font-semibold text-[#CBD5E1] flex items-center gap-1.5"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                Motivo do Adiamento <span className="text-rose-400">*</span>
              </Label>
              <span
                className={`text-[11px] font-semibold ${
                  isValidReason ? 'text-emerald-400' : 'text-amber-400'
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
              className={`text-xs border-white/10 bg-[#0B0C11] text-[#F8FAFC] focus-visible:ring-[#D4AF37]/60 ${
                charCount > 0 && !isValidReason ? 'border-amber-500/50 bg-amber-500/5' : ''
              }`}
              required
            />

            {!isValidReason && charCount > 0 && (
              <p className="text-[11px] text-amber-400 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-amber-400" />
                Faltam {MIN_REASON_CHARS - charCount} caracteres para atingir o mínimo.
              </p>
            )}

            <p className="text-[11px] text-[#64748B] flex items-center gap-1">
              <History className="w-3 h-3 text-[#475569]" />
              O gestor terá acesso ao motivo e poderá questionar ou aprovar o adiamento na
              auditoria.
            </p>
          </div>
          <DialogFooter className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={loading}
              className="text-xs border-white/10 bg-[#0B0C11] text-[#CBD5E1] hover:text-[#F8FAFC]"
            >
              Cancelar
            </Button>

            <Button
              type="submit"
              size="sm"
              disabled={loading || !isFormValid}
              className="bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-semibold gap-1.5 shadow-xs"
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
          </DialogFooter>{' '}
        </form>
      </DialogContent>
    </Dialog>
  )
}
