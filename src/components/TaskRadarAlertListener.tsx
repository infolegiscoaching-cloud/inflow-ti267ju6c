import React, { useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useRealtime } from '@/hooks/use-realtime'
import { soundNotifier } from '@/lib/soundNotifier'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Radar,
  CopyCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Volume2,
  X,
  Clock,
  Sparkles,
  ArrowRight,
  ShieldAlert,
  ExternalLink,
  HelpCircle,
} from 'lucide-react'
import type { TaskRadarAlertItem } from '@/types'

export const TaskRadarAlertListener: React.FC = () => {
  const { currentUser, openTaskById } = useAuth()
  const [activeAlerts, setActiveAlerts] = useState<TaskRadarAlertItem[]>([])

  // Escutar alertas em tempo real na coleção task_radar_alerts
  useRealtime<TaskRadarAlertItem>('task_radar_alerts', (event) => {
    if (event.action === 'create') {
      const rec = event.record

      // Se o usuário atual for gestor OU fizer parte dos target_users OU for o criador
      const isTarget =
        currentUser?.role === 'gestor' ||
        (Array.isArray(rec.target_users) &&
          currentUser?.id &&
          rec.target_users.includes(currentUser.id)) ||
        (rec.created_by && rec.created_by === currentUser?.id)

      if (!isTarget) {
        return
      }

      // Notificação sonora suave / chime
      try {
        soundNotifier.playChime()
      } catch {
        /* intentionally ignored */
      }

      setActiveAlerts((prev) => {
        // Evitar duplicatas idênticas
        if (prev.some((a) => a.id === rec.id || a.new_task === rec.new_task)) {
          return prev
        }
        return [rec, ...prev.slice(0, 2)]
      })
    }
  })

  const dismissAlert = (id: string) => {
    setActiveAlerts((prev) => prev.filter((a) => a.id !== id))
  }

  if (activeAlerts.length === 0) return null

  return (
    <aside
      aria-label="Radar de tarefas similares"
      className="fixed top-20 right-4 z-50 flex flex-col gap-3 max-w-lg w-[calc(100vw-2rem)] pointer-events-auto"
    >
      {activeAlerts.map((alert) => {
        const similarCount = alert.similar_tasks?.length || 0
        const formatCreated = alert.created
          ? new Date(alert.created.replace(' ', 'T')).toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            })
          : ''

        const isPendingCreated = alert.action_type === 'pending_created'
        const isApproved = alert.action_type === 'approved'
        const isRejected = alert.action_type === 'rejected'
        const isReviewRequested = alert.action_type === 'review_requested'
        const isSuspicious = alert.action_type === 'task_suspicious'
        const isQuestioned = alert.action_type === 'task_questioned'
        const isAudited = alert.action_type === 'task_audited'
        const isPostponed = alert.action_type === 'task_postponed'
        const isDependencyAlert = alert.action_type === 'task_dependency_alert'
        const isDependencyResolved = alert.action_type === 'task_dependency_resolved'

        return (
          <div
            key={alert.id}
            className={`relative overflow-hidden rounded-2xl text-white p-4 shadow-2xl duration-300 animate-in slide-in-from-top-4 border-2 ${
              isDependencyAlert
                ? 'bg-gradient-to-r from-blue-950 via-indigo-950 to-slate-950 border-blue-400 ring-4 ring-blue-500/30'
                : isDependencyResolved
                  ? 'bg-gradient-to-r from-emerald-950 via-teal-950 to-slate-950 border-emerald-400 ring-4 ring-emerald-500/30'
                  : isPostponed
                    ? 'bg-gradient-to-r from-amber-950 via-orange-950 to-slate-950 border-amber-400 ring-4 ring-amber-500/30'
                    : isSuspicious
                      ? 'bg-gradient-to-r from-amber-950 via-orange-950 to-slate-950 border-amber-500 ring-4 ring-amber-500/30'
                      : isQuestioned
                        ? 'bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-950 border-purple-400 ring-4 ring-purple-500/30'
                        : isAudited
                          ? 'bg-gradient-to-r from-teal-950 via-slate-900 to-slate-950 border-teal-400 ring-4 ring-teal-500/20'
                          : isReviewRequested
                            ? 'bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-950 border-purple-500/80 ring-4 ring-purple-500/25'
                            : isApproved
                              ? 'bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-950 border-emerald-500/80 ring-4 ring-emerald-500/20'
                              : isRejected
                                ? 'bg-gradient-to-r from-rose-950 via-slate-900 to-slate-950 border-rose-500/80 ring-4 ring-rose-500/20'
                                : 'bg-gradient-to-r from-amber-950 via-slate-900 to-slate-950 border-amber-500/80 ring-4 ring-amber-500/20'
            }`}
          >
            {/* Linha superior de destaque */}
            <div
              className={`absolute top-0 left-0 right-0 h-1 animate-pulse ${
                isReviewRequested
                  ? 'bg-gradient-to-r from-purple-400 via-indigo-400 to-pink-400'
                  : isApproved
                    ? 'bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-300'
                    : isRejected
                      ? 'bg-gradient-to-r from-rose-400 via-red-500 to-rose-300'
                      : 'bg-gradient-to-r from-amber-400 via-orange-500 to-amber-300'
              }`}
            />

            <div className="flex items-start gap-3">
              {/* Ícone */}
              <div
                className={`p-2.5 rounded-xl border shrink-0 ${
                  isSuspicious
                    ? 'bg-amber-500/25 text-amber-300 border-amber-500/50'
                    : isQuestioned
                      ? 'bg-purple-500/25 text-purple-300 border-purple-500/50'
                      : isAudited
                        ? 'bg-teal-500/25 text-teal-300 border-teal-500/50'
                        : isReviewRequested
                          ? 'bg-purple-500/25 text-purple-300 border-purple-500/50'
                          : isApproved
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : isRejected
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                              : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                }`}
              >
                {isSuspicious ? (
                  <ShieldAlert className="w-5 h-5 text-amber-400 animate-bounce" />
                ) : isQuestioned ? (
                  <HelpCircle className="w-5 h-5 text-purple-300 animate-pulse" />
                ) : isReviewRequested ? (
                  <CheckCircle2 className="w-5 h-5 text-purple-400 animate-pulse" />
                ) : isApproved || isAudited ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                ) : isRejected ? (
                  <XCircle className="w-5 h-5 text-rose-400" />
                ) : (
                  <Radar
                    className="w-5 h-5 text-amber-400 animate-spin"
                    style={{ animationDuration: '4s' }}
                  />
                )}
              </div>

              <div className="flex-1 min-w-0 pr-6">
                {/* Cabeçalho */}
                <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full shadow-xs ${
                      isSuspicious
                        ? 'bg-amber-500 text-slate-950'
                        : isQuestioned
                          ? 'bg-purple-500 text-white'
                          : isAudited
                            ? 'bg-teal-500 text-slate-950'
                            : isReviewRequested
                              ? 'bg-purple-500 text-white'
                              : isApproved
                                ? 'bg-emerald-500 text-slate-950'
                                : isRejected
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-amber-500 text-slate-950'
                    }`}
                  >
                    <ShieldAlert className="w-3 h-3" />
                    {isDependencyAlert
                      ? 'Dependência Atribuída'
                      : isDependencyResolved
                        ? 'Dependência Liberada'
                        : isPostponed
                          ? 'Tarefa Adiada'
                          : isSuspicious
                            ? 'Alerta Anti-Inchaço (IA)'
                            : isQuestioned
                              ? 'Questionamento do Gestor'
                              : isAudited
                                ? 'Pontuação Homologada'
                                : isReviewRequested
                                  ? 'Revisão Solicitada'
                                  : isApproved
                                    ? 'Liberação Aprovada'
                                    : isRejected
                                      ? 'Cadastro Reprovado'
                                      : 'Radar de Tarefas'}
                  </span>

                  <Badge
                    variant="outline"
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      isDependencyAlert
                        ? 'bg-blue-950/70 text-blue-200 border-blue-400/40'
                        : isDependencyResolved
                          ? 'bg-emerald-950/60 text-emerald-200 border-emerald-500/40'
                          : isPostponed
                            ? 'bg-amber-950/70 text-amber-200 border-amber-400/40'
                            : isReviewRequested
                              ? 'bg-purple-950/70 text-purple-200 border-purple-400/40'
                              : isApproved
                                ? 'bg-emerald-950/60 text-emerald-200 border-emerald-500/40'
                                : isRejected
                                  ? 'bg-rose-950/60 text-rose-200 border-rose-500/40'
                                  : 'bg-white/10 text-amber-200 border-amber-400/30'
                    }`}
                  >
                    {isDependencyAlert
                      ? 'Ação Requerida'
                      : isDependencyResolved
                        ? 'Liberada para Fluir'
                        : isPostponed
                          ? 'Prazo Reprogramado'
                          : isReviewRequested
                            ? 'Aguardando Gestor'
                            : isApproved
                              ? 'Entrou no Quadro'
                              : isRejected
                                ? 'Retida Definitivamente'
                                : isPendingCreated
                                  ? 'Aguardando Gestor'
                                  : 'Similaridade Detectada'}
                  </Badge>

                  {alert.new_task_sector && (
                    <Badge
                      variant="outline"
                      className="text-[10px] font-medium px-1.5 py-0.5 rounded-full border bg-slate-800 text-slate-300 border-slate-700"
                    >
                      {alert.new_task_sector}
                    </Badge>
                  )}

                  <span className="text-[10px] text-slate-400 flex items-center gap-1 ml-auto">
                    <Clock className="w-3 h-3" />
                    {formatCreated}
                  </span>
                </div>

                {/* Descrição do Alerta */}
                <p className="text-xs text-slate-200 leading-snug mb-2 font-normal">
                  {alert.message ||
                    (isPendingCreated
                      ? 'A tarefa foi retida e aguarda análise de liberação de um gestor por ter conteúdo similar a outra existente.'
                      : isApproved
                        ? 'A tarefa pendente foi avaliada e aprovada por um gestor.'
                        : isRejected
                          ? 'A tarefa pendente foi reprovada por um gestor.'
                          : 'Similaridade identificada no cadastro da tarefa.')}
                </p>

                {/* Box da Tarefa Notificada */}
                <div className="bg-slate-900/90 border border-slate-700/60 rounded-xl p-2.5 mb-2.5">
                  <div className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5 mb-0.5">
                    <Sparkles className="w-3 h-3 text-amber-400" />
                    <span>Tarefa:</span>
                  </div>
                  <p className="text-xs font-bold text-white pl-4 truncate">
                    "{alert.new_task_title}"
                  </p>
                  {alert.creator_name && (
                    <p className="text-[10px] text-slate-400 pl-4 mt-0.5">
                      {isApproved || isRejected ? 'Decisão registrada por: ' : 'Solicitada por: '}
                      <strong className="text-slate-300">{alert.creator_name}</strong>
                    </p>
                  )}
                </div>

                {/* Tarefas similares já existentes */}
                {similarCount > 0 && !isApproved && !isRejected && (
                  <div className="space-y-1.5 mb-2">
                    <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1">
                      <CopyCheck className="w-3.5 h-3.5 text-amber-400" />
                      Tarefa(s) similar(es) no sistema:
                    </span>
                    <div className="space-y-1">
                      {alert.similar_tasks?.slice(0, 3).map((sim, i) => (
                        <div
                          key={sim.id || i}
                          className="flex items-center justify-between text-xs bg-slate-900/60 border border-slate-800 px-2.5 py-1.5 rounded-lg text-slate-200"
                        >
                          <div className="flex items-center gap-1.5 truncate flex-1 min-w-0">
                            <ArrowRight className="w-3 h-3 text-amber-400 shrink-0" />
                            <span className="truncate font-medium">"{sim.title}"</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 ml-2">
                            {sim.sector && (
                              <span className="text-[10px] text-slate-400 bg-slate-800 px-1.5 py-0.2 rounded">
                                {sim.sector}
                              </span>
                            )}
                            {sim.status && (
                              <span className="text-[10px] text-amber-300/90">({sim.status})</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Rodapé e Botão de Ação / Ciente */}
                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-800">
                  <span className="text-[10px] text-slate-400">
                    {isReviewRequested
                      ? 'Avaliação de entrega pendente'
                      : isPendingCreated
                        ? 'Cadastro retido temporariamente'
                        : isApproved
                          ? 'Disponível no Kanban'
                          : isRejected
                            ? 'Cadastro cancelado'
                            : 'Alerta do radar'}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => soundNotifier.playChime()}
                      className="p-1 rounded-md text-amber-300 hover:text-white hover:bg-slate-800 transition-colors"
                      title="Tocar aviso sonoro"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>

                    {/* Botão Ver Tarefa quando houver task_id associado */}
                    {(alert.new_task || alert.new_task_id) && (
                      <Button
                        size="sm"
                        type="button"
                        onClick={() => {
                          const targetTaskId = alert.new_task || alert.new_task_id
                          if (targetTaskId) {
                            openTaskById(targetTaskId)
                            dismissAlert(alert.id)
                          }
                        }}
                        className="h-6 px-2.5 text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg gap-1 shadow-xs"
                        title="Abrir detalhes desta tarefa"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Ver Tarefa
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => dismissAlert(alert.id)}
                      className="h-6 px-2.5 text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg"
                    >
                      Entendido
                    </Button>
                  </div>
                </div>
              </div>

              {/* Botão fechar (X) */}
              <button
                type="button"
                onClick={() => dismissAlert(alert.id)}
                className="absolute top-2.5 right-2.5 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                title="Fechar aviso"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )
      })}
    </aside>
  )
}
