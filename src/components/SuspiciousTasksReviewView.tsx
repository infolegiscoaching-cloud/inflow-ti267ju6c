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
  RotateCcw,
  Users2,
  CalendarClock,
  UserCheck,
} from 'lucide-react'
import { formatDeadline } from '@/lib/formatters'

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

  // Filtro de aba na revisão: 'all' | 'suspicious' | 'postponed' | 'dependency'
  const [filterType, setFilterType] = useState<'all' | 'suspicious' | 'postponed' | 'dependency'>(
    'all',
  )
  const [questionTarget, setQuestionTarget] = useState<
    'description' | 'postpone' | 'dependency' | 'score'
  >('description')

  // Fila de revisão do gestor:
  // - Tarefas sinalizadas como suspeitas pela IA
  // - Tarefas ADIADAS (com motivo exibido)
  // - Tarefas COM DEPENDÊNCIA (com mensagem e pessoa)
  const auditTasks = tasks.filter((t) => {
    const isSusp =
      t.is_suspicious === true ||
      t.manager_review_status === 'questionado' ||
      (t.status === 'Concluído' && Array.isArray(t.suspicion_flags) && t.suspicion_flags.length > 0)
    const isPostp =
      !!t.is_postponed || (typeof t.postpone_count === 'number' && t.postpone_count > 0)
    const isDep = !!t.has_dependency && t.dependency_status !== 'resolvido'

    if (filterType === 'suspicious') return isSusp
    if (filterType === 'postponed') return isPostp
    if (filterType === 'dependency') return isDep
    return isSusp || isPostp || isDep
  })

  const openActionModal = (
    task: TaskRecord,
    action: 'maintain' | 'adjust' | 'question',
    defaultTarget: 'description' | 'postpone' | 'dependency' | 'score' = 'description',
  ) => {
    setSelectedTask(task)
    setReviewAction(action)
    setQuestionTarget(defaultTarget)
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
        questionTarget: reviewAction === 'question' ? questionTarget : undefined,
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

  const countSuspicious = tasks.filter(
    (t) =>
      t.is_suspicious === true ||
      t.manager_review_status === 'questionado' ||
      (t.status === 'Concluído' &&
        Array.isArray(t.suspicion_flags) &&
        t.suspicion_flags.length > 0),
  ).length

  const countPostponed = tasks.filter(
    (t) => !!t.is_postponed || (typeof t.postpone_count === 'number' && t.postpone_count > 0),
  ).length

  const countDependency = tasks.filter(
    (t) => !!t.has_dependency && t.dependency_status !== 'resolvido',
  ).length

  return (
    <div className="space-y-4">
      {/* Banner explicativo com filtros da fila de revisão */}
      <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/20 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 shadow-xs shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#F8FAFC]">
                Auditoria de Gestão: Anti-Inchaço, Adiamentos & Dependências
              </h3>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Fila de revisão ampliada para o gestor acompanhar tarefas suspeitas de inchaço,
                tarefas adiadas (com motivo visível) e tarefas travadas em dependências de
                terceiros.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className="bg-amber-500/10 text-amber-400 border-amber-500/30 font-bold text-xs px-3 py-1"
            >
              {auditTasks.length} {auditTasks.length === 1 ? 'tarefa na fila' : 'tarefas na fila'}
            </Badge>
          </div>
        </div>

        {/* Filtros da fila */}
        <div className="flex items-center gap-2 mt-4 pt-3 border-t border-amber-500/10 flex-wrap">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              filterType === 'all'
                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/40 shadow-xs'
                : 'bg-[#1B1F2A] text-[#94A3B8] hover:bg-[#222736] hover:text-[#F8FAFC] border border-white/10'
            }`}
          >
            Todas ({countSuspicious + countPostponed + countDependency})
          </button>

          <button
            type="button"
            onClick={() => setFilterType('suspicious')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
              filterType === 'suspicious'
                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/40 shadow-xs'
                : 'bg-[#1B1F2A] text-[#94A3B8] hover:bg-[#222736] hover:text-[#F8FAFC] border border-white/10'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Suspeitas IA ({countSuspicious})
          </button>

          <button
            type="button"
            onClick={() => setFilterType('postponed')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
              filterType === 'postponed'
                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/40 shadow-xs'
                : 'bg-[#1B1F2A] text-[#94A3B8] hover:bg-[#222736] hover:text-[#F8FAFC] border border-white/10'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Adiada ({countPostponed})
          </button>

          <button
            type="button"
            onClick={() => setFilterType('dependency')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
              filterType === 'dependency'
                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/40 shadow-xs'
                : 'bg-[#1B1F2A] text-[#94A3B8] hover:bg-[#222736] hover:text-[#F8FAFC] border border-white/10'
            }`}
          >
            <Users2 className="w-3.5 h-3.5" />
            Com Dependência ({countDependency})
          </button>
        </div>
      </div>

      {/* Lista de tarefas na fila de revisão */}
      {auditTasks.length === 0 ? (
        <div className="bg-[#161922] rounded-2xl border border-white/10 p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-[#F8FAFC]">
            Nenhuma tarefa pendente nesta visualização de auditoria
          </h4>
          <p className="text-xs text-[#94A3B8] max-w-md mx-auto">
            Não há tarefas suspeitas, adiadas ou com dependência pendente correspondentes ao filtro
            selecionado.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {auditTasks.map((task) => {
            const deadlineInfo = formatDeadline(task.deadline)
            const isSusp =
              task.is_suspicious === true ||
              (Array.isArray(task.suspicion_flags) && task.suspicion_flags.length > 0)

            return (
              <div
                key={task.id}
                className="bg-[#161922] rounded-2xl border border-white/10 hover:border-[#D4AF37]/40 transition-all shadow-xs p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#1B1F2A] text-[#94A3B8] border border-white/10">
                        {task.sector || 'Geral'}
                      </span>
                      <span className="text-xs text-[#64748B]">
                        Colaborador:{' '}
                        <strong className="text-[#F8FAFC]">
                          {task.expand?.assignee?.name || 'Não atribuído'}
                        </strong>
                      </span>
                      {task.manager_review_status && (
                        <Badge
                          variant="outline"
                          className={`text-[10px] uppercase font-bold ${
                            task.manager_review_status === 'pendente'
                              ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                              : task.manager_review_status === 'questionado'
                                ? 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          }`}
                        >
                          {task.manager_review_status}
                        </Badge>
                      )}
                    </div>
                    <h4 className="text-sm font-bold text-[#F8FAFC]">{task.title}</h4>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <div className="text-xs text-[#94A3B8]">Pontuação IA:</div>
                      <Badge
                        variant="outline"
                        className="bg-indigo-500/10 text-indigo-400 border-indigo-500/30 font-extrabold text-xs px-2.5 py-0.5"
                      >
                        <Award className="w-3.5 h-3.5 mr-1 text-indigo-400" />
                        {task.complexity_score ?? 0} pts
                      </Badge>
                    </div>
                  </div>
                </div>

                {/* Informações detalhadas: Auditoria IA, Adiamento ou Dependência */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Bloco 1: IA ou Prazo */}
                  <div className="p-3 rounded-xl bg-[#0F111A] border border-white/10 space-y-1.5 text-xs">
                    <span className="font-bold text-[#F8FAFC] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                      Avaliação do Agente de IA e Prazo:
                    </span>
                    <p className="text-[#94A3B8] leading-relaxed text-[11px]">
                      {task.complexity_reason || 'Pontuação atribuída conforme análise de escopo.'}
                    </p>
                    {deadlineInfo && (
                      <div className="pt-1 border-t border-white/10 flex items-center justify-between text-[11px]">
                        <span className="text-[#94A3B8] flex items-center gap-1">
                          <Clock className="w-3 h-3 text-[#64748B]" />
                          Prazo: {deadlineInfo.formatted}
                        </span>
                        <span
                          className={`font-semibold ${
                            deadlineInfo.isOverdue
                              ? 'text-rose-400'
                              : deadlineInfo.isUrgentAmber
                                ? 'text-amber-400'
                                : 'text-[#94A3B8]'
                          }`}
                        >
                          {deadlineInfo.remainingText}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Bloco 2: Sinalização Anti-Inchaço */}
                  {isSusp ? (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5 text-xs text-amber-400">
                      <span className="font-bold flex items-center gap-1.5 text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                        Motivo da Sinalização Anti-Inchaço:
                      </span>
                      <p className="text-amber-400/90 leading-relaxed text-[11px]">
                        {task.suspicion_reason ||
                          'Indícios de fragmentação de tarefa ou conclusão em intervalo rápido.'}
                      </p>
                      {Array.isArray(task.suspicion_flags) && task.suspicion_flags.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap pt-1">
                          {task.suspicion_flags.map((flag, idx) => (
                            <span
                              key={idx}
                              className="bg-amber-500/15 text-amber-400 text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold"
                            >
                              #{flag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-[#0F111A] border border-white/10 space-y-1 text-xs text-[#94A3B8]">
                      <span className="font-semibold text-[#F8FAFC] block">
                        Status de Auditoria:
                      </span>
                      <p className="text-[11px]">
                        Nenhuma anomalia de inchaço sinalizada. Acompanhamento focado em prazo e
                        dependência.
                      </p>
                    </div>
                  )}
                </div>

                {/* BLOCO DE ADIAMENTO (se a tarefa foi adiada) */}
                {task.is_postponed && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1 text-xs text-amber-400">
                    <div className="flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5 text-amber-400">
                        <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                        Tarefa Adiada ({task.postpone_count || 1}ª vez)
                      </span>
                      {task.postponed_at && (
                        <span className="text-[10px] text-amber-400/80">
                          Adiado em {new Date(task.postponed_at).toLocaleString('pt-BR')}
                        </span>
                      )}
                    </div>
                    <p className="text-amber-400 font-medium text-[11px] mt-0.5">
                      <strong>Motivo informado:</strong> "
                      {task.postpone_reason || 'Sem justificativa informada'}"
                    </p>
                  </div>
                )}

                {/* BLOCO DE DEPENDÊNCIA DE TERCEIROS (se houver dependência) */}
                {task.has_dependency && (
                  <div
                    className={`p-3 rounded-xl border space-y-1.5 text-xs ${
                      task.dependency_status === 'resolvido'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                        : 'bg-blue-500/10 border-blue-500/30 text-blue-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5">
                        <Users2 className="w-3.5 h-3.5" />
                        Dependência de Terceiro:{' '}
                        <strong className="underline">
                          {task.expand?.dependency_user?.name || 'Colaborador marcado'}
                        </strong>
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-bold ${
                          task.dependency_status === 'resolvido'
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                        }`}
                      >
                        {task.dependency_status === 'resolvido'
                          ? 'Liberado'
                          : 'Pendente de liberação'}
                      </Badge>
                    </div>
                    <p className="text-[11px] leading-relaxed">
                      <strong>O que precisa liberar/fazer:</strong> "{task.dependency_message}"
                    </p>
                    {task.dependency_communicated_at && (
                      <span className="text-[10px] text-[#94A3B8] block">
                        Comunicado em{' '}
                        {new Date(task.dependency_communicated_at).toLocaleString('pt-BR')}
                      </span>
                    )}
                  </div>
                )}

                {/* O que foi feito (Relato obrigatório do colaborador) */}
                {task.completion_description && (
                  <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs">
                    <span className="font-bold text-[#F8FAFC] block text-[11px] mb-1">
                      Relato do que foi feito e resultado:
                    </span>
                    <p className="text-[#94A3B8] italic leading-relaxed text-[11px]">
                      "{task.completion_description}"
                    </p>
                  </div>
                )}

                {/* Questionamento ativo, se houver */}
                {task.manager_question && (
                  <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/30 text-xs text-purple-400">
                    <span className="font-bold flex items-center gap-1.5 text-purple-400 mb-1">
                      <HelpCircle className="w-3.5 h-3.5 text-purple-400" />
                      Questionamento enviado pelo gestor:
                    </span>
                    <p className="text-purple-400/90 text-[11px]">"{task.manager_question}"</p>
                  </div>
                )}

                {/* Ações do Gestor */}
                <div className="flex items-center justify-between pt-2 border-t border-white/5 flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenTaskDetails && onOpenTaskDetails(task)}
                    className="text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
                  >
                    Ver Tarefa Completa
                  </Button>

                  {isGestor && (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          openActionModal(
                            task,
                            'question',
                            task.is_postponed
                              ? 'postpone'
                              : task.has_dependency
                                ? 'dependency'
                                : 'description',
                          )
                        }
                        className="text-xs border-purple-500/30 text-purple-400 hover:bg-purple-500/10 hover:text-purple-400 gap-1.5"
                      >
                        <HelpCircle className="w-3.5 h-3.5 text-purple-400" />
                        Questionar
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openActionModal(task, 'adjust')}
                        className="text-xs border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/10 hover:text-indigo-400 gap-1.5"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-400" />
                        Ajustar Pontos
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        onClick={() => openActionModal(task, 'maintain')}
                        className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs gap-1.5 font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Homologar / Manter
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* MODAL DE AUDITORIA DO GESTOR */}
      <Dialog
        open={Boolean(selectedTask && reviewAction)}
        onOpenChange={() => setSelectedTask(null)}
      >
        <DialogContent className="sm:max-w-[500px] bg-[#161922] border-white/10">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#F8FAFC]">
              {reviewAction === 'maintain'
                ? 'Homologar Pontuação da Tarefa'
                : reviewAction === 'adjust'
                  ? 'Ajustar Pontuação de Complexidade'
                  : 'Questionar Relato da Tarefa'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#94A3B8]">
              {reviewAction === 'maintain'
                ? 'Confirma que a tarefa está correta e remove a sinalização de suspeita.'
                : reviewAction === 'adjust'
                  ? 'Defina a pontuação justa de acordo com a entrega real observada.'
                  : 'Envie um pedido de esclarecimento para o colaborador complementar o relato.'}
            </DialogDescription>
          </DialogHeader>

          {selectedTask && (
            <div className="space-y-3.5 pt-2">
              <div className="bg-[#0F111A] border border-white/10 rounded-xl p-3 text-xs">
                <span className="font-semibold text-[#94A3B8] block">Tarefa:</span>
                <p className="font-bold text-[#F8FAFC] text-sm mt-0.5">{selectedTask.title}</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-[#94A3B8]">Pontuação atual:</span>
                  <Badge
                    variant="outline"
                    className="font-bold text-indigo-400 bg-indigo-500/10 border-indigo-500/30"
                  >
                    {selectedTask.complexity_score ?? 0} pts (
                    {selectedTask.complexity_level || 'regular'})
                  </Badge>
                </div>
              </div>

              {reviewAction === 'adjust' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#94A3B8]">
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
                    <span className="text-xs text-[#94A3B8]">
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
                <div className="space-y-2">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-purple-400 flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5 text-purple-400" />
                      O que você deseja questionar?
                    </label>
                    <select
                      value={questionTarget}
                      onChange={(e) => setQuestionTarget(e.target.value as any)}
                      className="w-full text-xs rounded-md border border-purple-500/30 p-2 bg-[#161922] text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-purple-500/50"
                    >
                      <option value="description">Descrição / Entrega da tarefa</option>
                      <option value="postpone">Motivo do adiamento do prazo</option>
                      <option value="dependency">Dependência de terceiro</option>
                      <option value="score">Pontuação de complexidade</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-purple-400">
                      Mensagem de questionamento ao colaborador:
                    </label>
                    <Textarea
                      rows={3}
                      placeholder={
                        questionTarget === 'postpone'
                          ? 'Ex: O motivo apresentado para o adiamento não procede porque o sistema estava disponível...'
                          : questionTarget === 'dependency'
                            ? 'Ex: Verifique se essa dependência é realmente necessária ou pode ser contornada...'
                            : 'Ex: Por favor, detalhe melhor como foi calculada a diferença e anexe o relatório correspondente...'
                      }
                      value={questionText}
                      onChange={(e) => setQuestionText(e.target.value)}
                      className="text-xs border-purple-500/30 focus-visible:ring-purple-500/50"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#94A3B8]">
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

          <DialogFooter className="pt-3 border-t border-white/10 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelectedTask(null)}
              disabled={loading}
              className="text-xs border-white/10 text-[#94A3B8] hover:bg-[#0B0C11] hover:text-[#F8FAFC]"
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
                  ? 'bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11]'
                  : reviewAction === 'adjust'
                    ? 'bg-indigo-500 hover:bg-indigo-600 text-white'
                    : 'bg-purple-500 hover:bg-purple-600 text-white'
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
