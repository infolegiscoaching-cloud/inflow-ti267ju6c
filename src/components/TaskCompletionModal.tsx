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
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { taskService } from '@/services/dataService'
import { toast } from '@/hooks/use-toast'
import type { TaskRecord } from '@/types'
import {
  CheckCircle2,
  Sparkles,
  Loader2,
  FileText,
  AlertTriangle,
  Info,
  ShieldCheck,
} from 'lucide-react'

interface TaskCompletionModalProps {
  isOpen: boolean
  onClose: () => void
  task: TaskRecord | null
  onSuccess: (updatedTask?: any) => void
}

const MIN_CHARACTERS = 25

export const TaskCompletionModal: React.FC<TaskCompletionModalProps> = ({
  isOpen,
  onClose,
  task,
  onSuccess,
}) => {
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(false)

  // Reset ao abrir
  React.useEffect(() => {
    if (isOpen) {
      setDescription(task?.completion_description || '')
    }
  }, [isOpen, task])

  if (!task) return null

  const charCount = description.trim().length
  const isValid = charCount >= MIN_CHARACTERS

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!isValid) {
      toast({
        title: 'Descrição insuficiente',
        description: `Por favor, forneça pelo menos ${MIN_CHARACTERS} caracteres detalhando o que foi feito e o resultado obtido.`,
        variant: 'destructive',
      })
      return
    }

    setLoading(true)
    try {
      const res = await taskService.completeWithComplexity({
        taskId: task.id,
        completionDescription: description.trim(),
      })

      const scoredTask = res?.task

      toast({
        title: 'Tarefa concluída com sucesso!',
        description: scoredTask?.complexity_score
          ? `Agente de IA avaliou a complexidade: ${scoredTask.complexity_score} pontos (${scoredTask.complexity_level || 'regular'}).`
          : 'A conclusão foi registrada no histórico para acompanhamento do gestor.',
      })

      onSuccess(scoredTask)
      onClose()
    } catch (err: any) {
      console.error('Erro ao concluir tarefa com complexidade:', err)
      toast({
        title: 'Erro ao concluir tarefa',
        description: err?.message || 'Não foi possível registrar a conclusão da tarefa.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[560px] bg-white border-slate-200">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200">
              <CheckCircle2 className="w-5 h-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-900">
                Concluir Tarefa com Avaliação de Complexidade
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Para evitar inchaço de tarefas e garantir pontuação justa, descreva o que foi feito.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Informações da tarefa */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-500">Tarefa a ser concluída:</span>
            {task.sector && (
              <Badge variant="outline" className="text-[10px] bg-white">
                {task.sector}
              </Badge>
            )}
          </div>
          <p className="text-sm font-bold text-slate-900">{task.title}</p>
          {task.description && (
            <p className="text-xs text-slate-600 line-clamp-2">{task.description}</p>
          )}
        </div>

        {/* Informação sobre o agente de IA */}
        <div className="p-3 bg-indigo-50/70 border border-indigo-200/80 rounded-xl flex items-start gap-2.5 text-xs text-indigo-950">
          <Sparkles className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5 leading-snug">
            <span className="font-bold">Agente de IA avaliador de complexidade ativo:</span>
            <p className="text-indigo-800 text-[11px]">
              Seu relato será analisado pelo agente do Inflow para atribuir pontos (1 a 10) baseados
              na complexidade real do trabalho, evitando tarefas infladas ou fragmentadas.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label
                htmlFor="completion-desc"
                className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5 text-indigo-600" />
                O que foi feito e resultado obtido <span className="text-rose-500">*</span>
              </Label>
              <span
                className={`text-[11px] font-semibold ${
                  charCount >= MIN_CHARACTERS ? 'text-emerald-600' : 'text-amber-600'
                }`}
              >
                {charCount}/{MIN_CHARACTERS} caracteres mín.
              </span>
            </div>

            <Textarea
              id="completion-desc"
              rows={4}
              placeholder="Ex: Concluí a conciliação bancária das contas de março da empresa X, identifiquei divergência de R$ 340 que foi retificada e emiti o extrato auditado aprovado..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={`text-xs border-slate-300 focus-visible:ring-indigo-500 ${
                charCount > 0 && !isValid ? 'border-amber-400 bg-amber-50/20' : ''
              }`}
              required
            />

            {!isValid && charCount > 0 && (
              <p className="text-[11px] text-amber-700 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-amber-500" />
                Faltam {MIN_CHARACTERS - charCount} caracteres para atingir o mínimo exigido.
              </p>
            )}

            <p className="text-[11px] text-slate-400">
              Essa descrição fica registrada no histórico permanente da tarefa para consulta do
              gestor.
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
              disabled={loading || !isValid}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1.5 shadow-xs"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Avaliando com IA...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Concluir e Avaliar Complexidade
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
