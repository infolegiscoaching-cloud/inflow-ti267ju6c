import React, { useState } from 'react'
import type { TaskRecord } from '@/types'
import { taskService } from '@/services/dataService'
import { toast } from '@/hooks/use-toast'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  ShieldAlert,
  CheckCircle2,
  SlidersHorizontal,
  HelpCircle,
  Sparkles,
  Award,
  Loader2,
  Clock,
  History,
  AlertTriangle,
} from 'lucide-react'

interface SuspiciousTasksReviewViewProps {
  tasks: TaskRecord[]
  isGestor: boolean
  onTaskUpdated: () => void
  onOpenTaskDetails?: (task: TaskRecord) => void
}

export const SuspiciousTasksReviewView: React.FC<SuspiciousTasksReviewViewProps> = ({
  tasks,
  isGestor,
  onTaskUpdated,
  onOpenTaskDetails,
}) => {
  const [selectedTask, setSelectedTask] = useState<TaskRecord | null>(null)
  const [reviewAction, setReviewAction] = useState<'maintain' | 'adjust' | 'question' | null>(null)
  const [newScore, setNewScore] = useState<number>(3)
  const [reviewNotes, setReviewNotes] = useState<string>('')
  const [questionText, setQuestionText] = useState<string>('')
  const [loading, setLoading] = useState<boolean>(false)

  // Filtrar tarefas suspeitas ou que estejam sob questionamento/auditoria
  const suspiciousTasks = tasks.filter(
    (t) =>
      t.is_suspicious === true ||
      t.manager_review_status === 'questionado' ||
      (t.status === 'Concluído' &&
        Array.isArray(t.suspicion_flags) &&
        t.suspicion_flags.length > 0),
  )

  const openActionModal = (task: TaskRecord, action: 'maintain' | 'adjust' | 'question') => {
    setSelectedTask(task)
    setReviewAction(action)
    setNewScore(task.complexity_score || 3)
    setReviewNotes('')
    setQuestionText(task.manager_question || '')
  }

  const handleConfirmReview = async () => {
    if (!selectedTask || !reviewAction) return

    if (reviewAction === 'question' && !questionText.trim()) {
      toast({
        title: 'Pergunta obrigatória',
        description: 'Digite o questionamento a ser enviado ao colaborador.',
        variant: 'destructive',
      })
      return
    }

    if (reviewAction === 'adjust' && (newScore < 1 || newScore > 10)) {
      toast({
        title: 'Pontuação inválida',
        description: 'A pontuação deve estar entre 1 e 10.',
        variant: 'destructive',
      })
      return
    }

    setLoading(true)
    try {
      await taskService.reviewTaskComplexity({
        taskId: selectedTask.id,
        action: reviewAction,
        newScore: reviewAction === 'adjust' ? newScore : undefined,
        notes: reviewNotes.trim(),
        question: reviewAction === 'question' ? questionText.trim() : undefined,
      })

      toast({
        title:
          reviewAction === 'maintain'
            ? 'Pontuação homologada!'
            : reviewAction === 'adjust'
              ? 'Pontuação ajustada com sucesso!'
              : 'Questionamento enviado ao colaborador!',
        description:
          reviewAction === 'maintain'
            ? `A tarefa foi validada e mantida com ${selectedTask.complexity_score} pontos.`
            : reviewAction === 'adjust'
              ? `Nova pontuação de ${newScore} pontos registrada com sucesso.`
              : 'O colaborador foi notificado para prestar esclarecimentos.',
      })

      setSelectedTask(null)
      setReviewAction(null)
      onTaskUpdated()
    } catch (err: any) {
      console.error('Erro na auditoria do gestor:', err)
      toast({
        title: 'Erro na revisão',
        description: err?.message || 'Não foi possível processar a revisão da tarefa.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Banner explicativo */}
      <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-200/80 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="p-2.5 rounded-xl bg-amber-500 text-white shadow-xs shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Auditoria de Tarefas Suspeitas e Anti-Inchaço
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                O Agente de IA sinaliza tarefas fragmentadas, triviais ou concluídas em tempo
                irreal. Como gestor, você tem a palavra final para validar, questionar ou calibrar a
                pontuação de forma transparente.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className="bg-white text-amber-700 border-amber-300 font-bold text-xs px-3 py-1"
            >
              {suspiciousTasks.length} {suspiciousTasks.length === 1 ? 'sinalizada' : 'sinalizadas'}
            </Badge>
          </div>
        </div>
      </div>

      {/* Lista de tarefas suspeitas */}
      {suspiciousTasks.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-slate-800">
            Nenhuma tarefa suspeita de inchaço pendente
          </h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            O fluxo de pontuações está equilibrado e nenhuma anomalia de fragmentação foi detectada
            nas últimas conclusões.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {suspiciousTasks.map((task) => (
            <div
              key={task.id}
              className="bg-white rounded-2xl border border-slate-200 hover:border-amber-300 transition-all shadow-xs p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {task.sector || 'Geral'}
                    </span>
                    <span className="text-xs text-slate-400">
                      Colaborador:{' '}
                      <strong className="text-slate-700">
                        {task.expand?.assignee?.name || 'Não atribuído'}
                      </strong>
                    </span>
                    {task.manager_review_status && (
                      <Badge
                        variant="outline"
                        className={`text-[10px] uppercase font-bold ${
                          task.manager_review_status === 'pendente'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : task.manager_review_status === 'questionado'
                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {task.manager_review_status}
                      </Badge>
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">{task.title}</h4>
                </div>

                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <div className="text-xs text-slate-500">Pontuação IA:</div>
                    <Badge
                      variant="outline"
                      className="bg-indigo-50 text-indigo-700 border-indigo-300 font-extrabold text-xs px-2.5 py-0.5"
                    >
                      <Award className="w-3.5 h-3.5 mr-1 text-indigo-500" />
                      {task.complexity_score ?? 0} pts
                    </Badge>
                  </div>
                </div>
              </div>

              {/* Justificativa da IA e flags de suspeita */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    Avaliação do Agente de IA:
                  </span>
                  <p className="text-slate-600 leading-relaxed text-[11px]">
                    {task.complexity_reason || 'Pontuação atribuída conforme análise do escopo.'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5 text-xs text-amber-950">
                  <span className="font-bold flex items-center gap-1.5 text-amber-900">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    Motivo da Sinalização Anti-Inchaço:
                  </span>
                  <p className="text-amber-800 leading-relaxed text-[11px]">
                    {task.suspicion_reason ||
                      'Indícios de fragmentação de tarefa ou conclusão em intervalo rápido.'}
                  </p>
                  {Array.isArray(task.suspicion_flags) && task.suspicion_flags.length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap pt-1">
                      {task.suspicion_flags.map((flag, idx) => (
                        <span
                          key={idx}
                          className="bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold"
                        >
                          #{flag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* O que foi feito (Relato obrigatório do colaborador) */}
              {task.completion_description && (
                <div className="p-3 rounded-xl bg-indigo-50/40 border border-indigo-100 text-xs">
                  <span className="font-bold text-slate-700 block text-[11px] mb-1">
                    Relato do que foi feito e resultado:
                  </span>
                  <p className="text-slate-600 italic leading-relaxed text-[11px]">
                    "{task.completion_description}"
                  </p>
                </div>
              )}

              {/* Questionamento ativo, se houver */}
              {task.manager_question && (
                <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 text-xs text-purple-950">
                  <span className="font-bold flex items-center gap-1.5 text-purple-900 mb-1">
                    <HelpCircle className="w-3.5 h-3.5 text-purple-600" />
                    Questionamento enviado pelo gestor:
                  </span>
                  <p className="text-purple-800 text-[11px]">"{task.manager_question}"</p>
                </div>
              )}

              {/* Ações do Gestor */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 flex-wrap gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onOpenTaskDetails && onOpenTaskDetails(task)}
                  className="text-xs text-slate-600 hover:text-slate-900"
                >
                  Ver Tarefa Completa
                </Button>

                {isGestor && (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openActionModal(task, 'question')}
                      className="text-xs border-purple-200 text-purple-700 hover:bg-purple-50 gap-1.5"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-purple-600" />
                      Questionar Descrição
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openActionModal(task, 'adjust')}
                      className="text-xs border-indigo-200 text-indigo-700 hover:bg-indigo-50 gap-1.5"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
                      Ajustar Pontos
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openActionModal(task, 'maintain')}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Homologar / Manter
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL DE AUDITORIA DO GESTOR */}
      <Dialog
        open={Boolean(selectedTask && reviewAction)}
        onOpenChange={() => setSelectedTask(null)}
      >
        <DialogContent className="sm:max-w-[500px] bg-white border-slate-200">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              {reviewAction === 'maintain'
                ? 'Homologar Pontuação da Tarefa'
                : reviewAction === 'adjust'
                  ? 'Ajustar Pontuação de Complexidade'
                  : 'Questionar Relato da Tarefa'}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              {reviewAction === 'maintain'
                ? 'Confirma que a tarefa está correta e remove a sinalização de suspeita.'
                : reviewAction === 'adjust'
                  ? 'Defina a pontuação justa de acordo com a entrega real observada.'
                  : 'Envie um pedido de esclarecimento para o colaborador complementar o relato.'}
            </DialogDescription>
          </DialogHeader>

          {selectedTask && (
            <div className="space-y-3.5 pt-2">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                <span className="font-semibold text-slate-500 block">Tarefa:</span>
                <p className="font-bold text-slate-900 text-sm mt-0.5">{selectedTask.title}</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-slate-500">Pontuação atual:</span>
                  <Badge variant="outline" className="font-bold text-indigo-700 bg-white">
                    {selectedTask.complexity_score ?? 0} pts (
                    {selectedTask.complexity_level || 'regular'})
                  </Badge>
                </div>
              </div>

              {reviewAction === 'adjust' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Nova Pontuação de Complexidade (1 a 10 pontos):
                  </label>
                  <div className="flex items-center gap-3">
                    <Input
                      type="number"
                      min={1}
                      max={10}
                      value={newScore}
                      onChange={(e) => setNewScore(parseInt(e.target.value) || 1)}
                      className="w-24 text-center font-bold text-sm"
                    />
                    <span className="text-xs text-slate-500">
                      {newScore <= 3
                        ? 'Baixa complexidade (1 a 3)'
                        : newScore <= 6
                          ? 'Média complexidade (4 a 6)'
                          : newScore <= 8
                            ? 'Alta complexidade (7 a 8)'
                            : 'Muito alta (9 a 10)'}
                    </span>
                  </div>
                </div>
              )}

              {reviewAction === 'question' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-purple-900 flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 text-purple-600" />
                    Pergunta ou questionamento ao colaborador:
                  </label>
                  <Textarea
                    rows={3}
                    placeholder="Ex: Por favor, detalhe melhor como foi calculada a diferença e anexe o relatório correspondente..."
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    className="text-xs border-purple-200 focus-visible:ring-purple-500"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Observações da auditoria (opcional):
                </label>
                <Textarea
                  rows={2}
                  placeholder="Justificativa ou anotação para o registro interno..."
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>
          )}

          <DialogFooter className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelectedTask(null)}
              disabled={loading}
              className="text-xs border-slate-300"
            >
              Cancelar
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={handleConfirmReview}
              disabled={loading}
              className={`text-xs font-semibold gap-1.5 ${
                reviewAction === 'maintain'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : reviewAction === 'adjust'
                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                    : 'bg-purple-600 hover:bg-purple-700 text-white'
              }`}
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Salvando auditoria...
                </>
              ) : (
                'Confirmar Decisão'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
