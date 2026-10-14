import React, { useState } from 'react'
import {
  ShieldAlert,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowRight,
  User,
  Calendar,
  Check,
  X,
  Loader2,
  Trash2,
  Sparkles,
  Info,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { pendingTaskService } from '@/services/dataService'
import type { PendingTaskRecord } from '@/types'

interface PendingTasksManagerViewProps {
  pendingTasks: PendingTaskRecord[]
  isGestor: boolean
  currentUserId?: string
  onRefresh: () => void
}

export const PendingTasksManagerView: React.FC<PendingTasksManagerViewProps> = ({
  pendingTasks,
  isGestor,
  currentUserId,
  onRefresh,
}) => {
  const { toast } = useToast()
  const [filter, setFilter] = useState<'all' | 'em_analise' | 'aprovada' | 'reprovada'>('all')
  const [actingId, setActingId] = useState<string | null>(null)
  const [activeRejectId, setActiveRejectId] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState<string>('')
  const [activeApproveId, setActiveApproveId] = useState<string | null>(null)
  const [approveNote, setApproveNote] = useState<string>('')

  // Filtragem conforme papel:
  // Se for gestor: vê todas as pendências da equipe.
  // Se for colaborador: vê as pendências criadas por ele próprio.
  const visibleTasks = pendingTasks.filter((t) => {
    if (!isGestor && t.created_by !== currentUserId) {
      return false
    }
    if (filter === 'all') return true
    return t.status === filter
  })

  const pendingCount = pendingTasks.filter(
    (t) => (isGestor || t.created_by === currentUserId) && t.status === 'em_analise',
  ).length

  const handleApprove = async (task: PendingTaskRecord) => {
    setActingId(task.id)
    try {
      const res = await pendingTaskService.takeAction({
        pendingTaskId: task.id,
        action: 'approve',
        reviewNote: approveNote.trim() || undefined,
      })
      toast({
        title: 'Tarefa Aprovada!',
        description: res.message || `A tarefa "${task.title}" foi inserida no quadro.`,
      })
      setActiveApproveId(null)
      setApproveNote('')
      onRefresh()
    } catch (err: any) {
      toast({
        title: 'Erro ao aprovar',
        description: err?.message || 'Não foi possível aprovar a tarefa.',
        variant: 'destructive',
      })
    } finally {
      setActingId(null)
    }
  }

  const handleReject = async (task: PendingTaskRecord) => {
    setActingId(task.id)
    try {
      const res = await pendingTaskService.takeAction({
        pendingTaskId: task.id,
        action: 'reject',
        reviewNote: rejectReason.trim() || 'Identificada como duplicada de tarefa já existente.',
      })
      toast({
        title: 'Tarefa Reprovada',
        description: res.message || `A tarefa "${task.title}" não foi cadastrada.`,
      })
      setActiveRejectId(null)
      setRejectReason('')
      onRefresh()
    } catch (err: any) {
      toast({
        title: 'Erro ao reprovar',
        description: err?.message || 'Não foi possível reprovar a tarefa.',
        variant: 'destructive',
      })
    } finally {
      setActingId(null)
    }
  }

  const handleDeleteRecord = async (id: string) => {
    try {
      await pendingTaskService.delete(id)
      toast({
        title: 'Registro removido',
        description: 'O histórico da solicitação foi removido.',
      })
      onRefresh()
    } catch (err: any) {
      toast({
        title: 'Erro ao remover',
        description: err?.message || 'Falha ao excluir registro.',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="space-y-4">
      {/* Barra de Introdução e Filtros */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#161922] p-4 rounded-xl border border-white/10 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 shrink-0">
            <ShieldAlert className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
              <span>
                {isGestor ? 'Liberação de Tarefas Pendentes' : 'Minhas Tarefas em Análise'}
              </span>
              {pendingCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950">
                  {pendingCount} {pendingCount === 1 ? 'pendência' : 'pendências'}
                </span>
              )}
            </h3>
            <p className="text-xs text-[#94A3B8] leading-snug mt-0.5">
              {isGestor
                ? 'Tarefas retidas pelo radar por serem idênticas ou similares a outras existentes. Avalie e decida pela aprovação ou reprovação.'
                : 'Acompanhe as tarefas que foram enviadas para avaliação da gestão devido ao radar de similaridade/duplicidade.'}
            </p>
          </div>
        </div>

        {/* Filtros por status */}
        <div className="flex items-center gap-1.5 self-start sm:self-auto bg-[#0F111A] border border-white/10 p-1 rounded-xl text-xs">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
              filter === 'all'
                ? 'bg-[#1B1F2A] text-[#D4AF37] shadow-xs font-bold'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Todas
          </button>
          <button
            type="button"
            onClick={() => setFilter('em_analise')}
            className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
              filter === 'em_analise'
                ? 'bg-[#1B1F2A] text-amber-400 shadow-xs font-bold'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Em Análise
          </button>
          <button
            type="button"
            onClick={() => setFilter('aprovada')}
            className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
              filter === 'aprovada'
                ? 'bg-[#1B1F2A] text-emerald-400 shadow-xs font-bold'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Aprovadas
          </button>
          <button
            type="button"
            onClick={() => setFilter('reprovada')}
            className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
              filter === 'reprovada'
                ? 'bg-[#1B1F2A] text-rose-400 shadow-xs font-bold'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Reprovadas
          </button>
        </div>
      </div>

      {/* Lista de Tarefas Pendentes */}
      {visibleTasks.length === 0 ? (
        <div className="bg-[#161922] rounded-xl border border-white/10 p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#1B1F2A] text-[#475569] mx-auto flex items-center justify-center mb-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-400" />
          </div>
          <h4 className="text-sm font-bold text-[#F8FAFC]">Nenhuma tarefa pendente</h4>
          <p className="text-xs text-[#94A3B8] max-w-md mx-auto mt-1">
            {filter === 'em_analise'
              ? 'Tudo em dia! Nenhuma tarefa aguardando análise de duplicidade no momento.'
              : 'Não há registros para os filtros selecionados.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleTasks.map((item) => {
            const isAnalyzing = item.status === 'em_analise'
            const isApproved = item.status === 'aprovada'
            const isRejected = item.status === 'reprovada'
            const isActing = actingId === item.id
            const similarList = Array.isArray(item.similar_tasks) ? item.similar_tasks : []

            const formattedCreated = item.created
              ? new Date(item.created.replace(' ', 'T')).toLocaleString('pt-BR', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })
              : ''

            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 sm:p-5 transition-all shadow-xs bg-[#161922] ${
                  isAnalyzing
                    ? 'border-amber-500/40 ring-2 ring-amber-500/10'
                    : isApproved
                      ? 'border-emerald-500/30 bg-emerald-500/5'
                      : 'border-rose-500/30 bg-rose-500/5'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    {/* Status Badge + Setor + Data */}
                    <div className="flex items-center gap-2 flex-wrap mb-1.5">
                      {isAnalyzing && (
                        <Badge
                          variant="outline"
                          className="bg-amber-500/10 text-amber-400 border-amber-500/30 gap-1 text-[11px] font-bold"
                        >
                          <Clock className="w-3 h-3 text-amber-400" />
                          Aguardando Liberação do Gestor
                        </Badge>
                      )}
                      {isApproved && (
                        <Badge
                          variant="outline"
                          className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 gap-1 text-[11px] font-bold"
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                          Aprovada & Cadastrada
                        </Badge>
                      )}
                      {isRejected && (
                        <Badge
                          variant="outline"
                          className="bg-rose-500/10 text-rose-400 border-rose-500/30 gap-1 text-[11px] font-bold"
                        >
                          <XCircle className="w-3 h-3 text-rose-400" />
                          Reprovada (Não Cadastrada)
                        </Badge>
                      )}

                      {item.sector && (
                        <Badge
                          variant="outline"
                          className="text-[10px] bg-[#1B1F2A] text-[#94A3B8] border-white/10 font-medium"
                        >
                          {item.sector}
                        </Badge>
                      )}

                      <span className="text-[11px] text-[#64748B] flex items-center gap-1 ml-auto">
                        <Calendar className="w-3 h-3" />
                        {formattedCreated}
                      </span>
                    </div>

                    {/* Título da tarefa */}
                    <h4 className="text-base font-bold text-[#F8FAFC] leading-snug">
                      "{item.title}"
                    </h4>

                    {/* Descrição */}
                    {item.description && (
                      <p className="text-xs text-[#94A3B8] mt-1 line-clamp-2">{item.description}</p>
                    )}

                    {/* Informações de solicitante e responsável */}
                    <div className="flex items-center gap-4 text-[11px] text-[#94A3B8] mt-2.5 flex-wrap">
                      <span className="flex items-center gap-1">
                        <User className="w-3 h-3 text-[#64748B]" />
                        Cadastrada por:{' '}
                        <strong className="text-[#CBD5E1]">
                          {item.creator_name || 'Colaborador'}
                        </strong>
                      </span>
                      {item.expand?.assignee?.name && (
                        <span>
                          Responsável planejado:{' '}
                          <strong className="text-[#CBD5E1]">{item.expand.assignee.name}</strong>
                        </span>
                      )}
                      {item.deadline && (
                        <span>
                          Prazo pretendido:{' '}
                          <strong className="text-[#CBD5E1]">
                            {new Date(item.deadline).toLocaleDateString('pt-BR')}
                          </strong>
                        </span>
                      )}
                    </div>

                    {/* Box de Tarefas Similares Encontradas */}
                    {similarList.length > 0 && (
                      <div className="mt-3 rounded-xl bg-[#0F111A] border border-white/10 p-3 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                          <span>
                            Identificada como similar ou duplicada de:{' '}
                            <span className="font-normal text-[#94A3B8]">
                              (o radar reteve o cadastro automático)
                            </span>
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {similarList.map((sim, idx) => (
                            <div
                              key={sim.id || idx}
                              className="flex items-center justify-between text-xs bg-[#161922] border border-white/10 rounded-lg px-2.5 py-1.5"
                            >
                              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <ArrowRight className="w-3 h-3 text-amber-400 shrink-0" />
                                <span
                                  className="font-medium text-[#F8FAFC] truncate"
                                  title={sim.title}
                                >
                                  "{sim.title}"
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0 ml-2">
                                {sim.sector && (
                                  <span className="text-[10px] text-[#94A3B8] bg-[#1B1F2A] px-1.5 py-0.5 rounded">
                                    {sim.sector}
                                  </span>
                                )}
                                {sim.status && (
                                  <span className="text-[10px] text-[#D4AF37] font-semibold">
                                    ({sim.status})
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Feedback da análise do gestor (quando já avaliada) */}
                    {(isApproved || isRejected) && (
                      <div
                        className={`mt-3 rounded-xl p-3 border text-xs flex items-start gap-2.5 ${
                          isApproved
                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                            : 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                        }`}
                      >
                        <Info className="w-4 h-4 shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <span className="font-bold block">
                            {isApproved ? 'Liberação Aprovada' : 'Cadastro Reprovado'}:
                          </span>
                          <p className="mt-0.5 text-[#CBD5E1]">
                            {item.review_note
                              ? item.review_note
                              : isApproved
                                ? 'O gestor avaliou que a tarefa é pertinente e liberou a inclusão no quadro.'
                                : 'O gestor optou por não cadastrar para evitar duplicidade com tarefas em andamento.'}
                          </p>
                          <span className="text-[10px] text-[#94A3B8] mt-1 block">
                            Avaliado por {item.reviewer_name || 'Gestor'} em{' '}
                            {item.reviewed_at
                              ? new Date(item.reviewed_at).toLocaleString('pt-BR')
                              : ''}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Ações (Disponíveis apenas para Gestor em tarefas 'em_analise') */}
                  {isGestor && isAnalyzing && (
                    <div className="flex flex-col sm:items-end gap-2 shrink-0 pt-2 sm:pt-0">
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => {
                            setActiveRejectId(item.id)
                            setActiveApproveId(null)
                          }}
                          disabled={isActing}
                          variant="outline"
                          className="h-8 px-3 text-xs border-rose-500/30 text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/50 gap-1.5"
                        >
                          <X className="w-3.5 h-3.5" />
                          Reprovar
                        </Button>

                        <Button
                          size="sm"
                          onClick={() => {
                            setActiveApproveId(item.id)
                            setActiveRejectId(null)
                          }}
                          disabled={isActing}
                          className="h-8 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 shadow-xs font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Aprovar & Cadastrar
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Se for gestor e já finalizada, pode excluir o registro de histórico se desejar */}
                  {isGestor && !isAnalyzing && (
                    <div className="shrink-0 self-end sm:self-start">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDeleteRecord(item.id)}
                        className="h-7 w-7 text-[#64748B] hover:text-rose-400 hover:bg-[#1B1F2A]"
                        title="Excluir histórico de análise"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  )}
                </div>

                {/* Sub-painel inline para confirmação de Aprovação */}
                {activeApproveId === item.id && (
                  <div className="mt-3.5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 animate-in fade-in space-y-2">
                    <span className="text-xs font-bold text-emerald-400 block flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                      Confirmar Aprovação da Tarefa
                    </span>
                    <p className="text-xs text-[#CBD5E1]">
                      Ao aprovar, a tarefa entrará imediatamente no Kanban operacional e o
                      colaborador será notificado da liberação.
                    </p>
                    <Textarea
                      placeholder="Observação opcional para o colaborador (ex: 'Liberado após alinhamento')..."
                      rows={2}
                      value={approveNote}
                      onChange={(e) => setApproveNote(e.target.value)}
                      className="bg-[#0B0C11] border-emerald-500/20 text-[#F8FAFC] text-xs"
                    />
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setActiveApproveId(null)
                          setApproveNote('')
                        }}
                        disabled={isActing}
                        className="h-7 text-xs text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1B1F2A]"
                      >
                        Cancelar
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleApprove(item)}
                        disabled={isActing}
                        className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
                      >
                        {isActing && <Loader2 className="w-3 h-3 animate-spin" />}
                        Confirmar e Inserir no Quadro
                      </Button>
                    </div>
                  </div>
                )}

                {/* Sub-painel inline para confirmação de Reprovação */}
                {activeRejectId === item.id && (
                  <div className="mt-3.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 animate-in fade-in space-y-2">
                    <span className="text-xs font-bold text-rose-400 block flex items-center gap-1.5">
                      <XCircle className="w-3.5 h-3.5 text-rose-400" />
                      Reprovar Cadastro da Tarefa
                    </span>
                    <p className="text-xs text-[#CBD5E1]">
                      A tarefa NÃO será cadastrada no Kanban. Informe o motivo para que o
                      colaborador entenda o cancelamento.
                    </p>
                    <Textarea
                      placeholder="Descreva o motivo da reprovação (ex: 'Tarefa já em execução no setor por outro operador')..."
                      rows={2}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      className="bg-[#0B0C11] border-rose-500/20 text-[#F8FAFC] text-xs"
                    />
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setActiveRejectId(null)
                          setRejectReason('')
                        }}
                        disabled={isActing}
                        className="h-7 text-xs text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1B1F2A]"
                      >
                        Cancelar
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleReject(item)}
                        disabled={isActing}
                        className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold gap-1"
                      >
                        {isActing && <Loader2 className="w-3 h-3 animate-spin" />}
                        Confirmar Reprovação
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
