import React, { useState } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { UserAvatar } from '@/components/UserAvatar'
import { getSectorColor } from '@/lib/formatters'
import type { TaskRecord, UserRecord } from '@/types'
import { useAuth } from '@/context/AuthContext'
import { chatService } from '@/services/dataService'
import { useToast } from '@/hooks/use-toast'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  Plus,
  CheckCircle2,
  Layers,
  ChevronRight,
  Sparkles,
  Award,
  ShieldAlert,
  MessageCircle,
  Loader2,
} from 'lucide-react'

interface CollaboratorCardViewProps {
  collaborators: UserRecord[]
  tasks: TaskRecord[]
  onOpenNewTaskForCollaborator: (userId: string, userSector?: string) => void
  onSelectTask: (task: TaskRecord) => void
  isGestor: boolean
}

export const CollaboratorCardView: React.FC<CollaboratorCardViewProps> = ({
  collaborators,
  tasks,
  onOpenNewTaskForCollaborator,
  onSelectTask,
  isGestor,
}) => {
  const { currentUser, openChatConversation } = useAuth()
  const { toast } = useToast()
  const [selectedSectorFilter, setSelectedSectorFilter] = useState<string>('all')
  const [startingChatUserId, setStartingChatUserId] = useState<string | null>(null)

  const handleStartChatWith = async (collaborator: UserRecord) => {
    if (!currentUser) return
    if (currentUser.id === collaborator.id) {
      toast({
        title: 'Ação não permitida',
        description: 'Você não pode iniciar um chat consigo mesmo.',
        variant: 'destructive',
      })
      return
    }

    try {
      setStartingChatUserId(collaborator.id)
      const conv = await chatService.getOrCreateDirectConversation(currentUser.id, collaborator.id)
      openChatConversation(conv.id)
    } catch (err: any) {
      console.error('Erro ao abrir conversa direta:', err)
      toast({
        title: 'Erro ao abrir chat',
        description: err?.message || 'Não foi possível iniciar a conversa.',
        variant: 'destructive',
      })
    } finally {
      setStartingChatUserId(null)
    }
  }

  const sectors = Array.from(
    new Set(collaborators.map((c) => c.sector).filter(Boolean)),
  ) as string[]

  const filteredCollaborators = collaborators.filter((c) => {
    if (selectedSectorFilter !== 'all' && c.sector !== selectedSectorFilter) {
      return false
    }
    return true
  })

  return (
    <div className="space-y-6">
      {/* Sector filter tabs for Collaborator Cards */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-600" />
            Cartões de Colaboradores & Lançamento Direto
          </h3>
          <p className="text-xs text-slate-500">
            {isGestor
              ? 'Visualize a carga de trabalho de cada colaborador e lance tarefas diretamente no cartão dele com checklist.'
              : 'Visualize os membros da equipe e suas tarefas em andamento.'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-semibold text-slate-500 mr-1">Filtrar:</span>
          <button
            onClick={() => setSelectedSectorFilter('all')}
            className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-all ${
              selectedSectorFilter === 'all'
                ? 'bg-indigo-600 text-white shadow-xs font-semibold'
                : 'bg-slate-100 text-slate-600 hover:text-slate-900'
            }`}
          >
            Todos ({collaborators.length})
          </button>
          {sectors.map((sec) => (
            <button
              key={sec}
              onClick={() => setSelectedSectorFilter(sec)}
              className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-all ${
                selectedSectorFilter === sec
                  ? 'bg-indigo-600 text-white shadow-xs font-semibold'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              {sec}
            </button>
          ))}
        </div>
      </div>

      {/* Grid of Collaborator Cards */}
      {filteredCollaborators.length === 0 ? (
        <div className="p-12 text-center text-slate-400 bg-white rounded-2xl border border-slate-200">
          Nenhum colaborador encontrado com os filtros selecionados.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCollaborators.map((collaborator) => {
            const userTasks = tasks.filter((t) => t.assignee === collaborator.id)
            const activeTasks = userTasks.filter((t) => t.status !== 'Concluído')
            const completedTasks = userTasks.filter((t) => t.status === 'Concluído')

            // Pontos de complexidade acumulados
            const totalComplexityPoints = completedTasks
              .filter((t) => typeof t.complexity_score === 'number')
              .reduce((sum, t) => sum + (t.complexity_score || 0), 0)

            // Percentual de tarefas concluídas pelo colaborador
            const completionPercent =
              userTasks.length > 0
                ? Math.round((completedTasks.length / userTasks.length) * 100)
                : 0

            // Contadores de prazos e adiamentos
            const nowTime = new Date().getTime()
            const atrasadasCount = userTasks.filter((t) => {
              if (t.status === 'Concluído') return false
              if (!t.deadline) return false
              try {
                const clean = t.deadline.replace(' ', 'T')
                const d = new Date(clean)
                return !isNaN(d.getTime()) && d.getTime() < nowTime
              } catch {
                return false
              }
            }).length

            const noPrazoCount = userTasks.filter((t) => {
              if (!t.deadline) return true
              try {
                const clean = t.deadline.replace(' ', 'T')
                const d = new Date(clean)
                if (isNaN(d.getTime())) return true
                if (t.status === 'Concluído' && t.completed_at) {
                  const compDate = new Date(t.completed_at.replace(' ', 'T'))
                  return compDate.getTime() <= d.getTime()
                }
                return d.getTime() >= nowTime
              } catch {
                return true
              }
            }).length

            const adiadasCount = userTasks.filter(
              (t) =>
                !!t.is_postponed || (typeof t.postpone_count === 'number' && t.postpone_count > 0),
            ).length

            // Tarefas suspeitas do colaborador
            const suspiciousCount = userTasks.filter((t) => t.is_suspicious === true).length

            // Total checklist items assigned to this user across all tasks
            let totalChecklistItems = 0
            let completedChecklistItems = 0
            userTasks.forEach((t) => {
              if (Array.isArray(t.checklist)) {
                totalChecklistItems += t.checklist.length
                completedChecklistItems += t.checklist.filter((i) => i.completed).length
              }
            })

            const overallChecklistPercent =
              totalChecklistItems > 0
                ? Math.round((completedChecklistItems / totalChecklistItems) * 100)
                : 0

            return (
              <Card
                key={collaborator.id}
                className="border-slate-200 bg-white shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden"
              >
                <div>
                  {/* Card Header: Collaborator identity and quick launch button */}
                  <CardHeader className="p-4 pb-3 bg-slate-50/70 border-b border-slate-100">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          user={collaborator}
                          name={collaborator.name}
                          className="w-11 h-11 ring-2 ring-white shadow-xs shrink-0"
                          fallbackClassName="text-sm font-bold"
                        />
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-slate-900 truncate">
                            {collaborator.name}
                          </h4>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-semibold px-1.5 py-0 ${getSectorColor(
                                collaborator.sector || '',
                              )}`}
                            >
                              {collaborator.sector || 'Geral'}
                            </Badge>
                            <span className="text-[10px] text-slate-400 capitalize">
                              {collaborator.role}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Chat button */}
                        {(() => {
                          const isSelf = currentUser?.id === collaborator.id
                          const isManager = currentUser?.role === 'gestor'
                          const isTargetManager = collaborator.role === 'gestor'
                          const isSameSector =
                            Boolean(currentUser?.sector) &&
                            Boolean(collaborator.sector) &&
                            currentUser?.sector?.trim().toLowerCase() ===
                              collaborator.sector?.trim().toLowerCase()
                          const canChat = !isSelf && (isManager || isTargetManager || isSameSector)

                          let tooltipText = `Conversar com ${collaborator.name}`
                          if (isSelf) {
                            tooltipText = 'Você não pode iniciar um chat consigo mesmo'
                          } else if (!canChat) {
                            tooltipText =
                              'Colaboradores só podem iniciar conversas com colegas do mesmo setor ou com gestores.'
                          }

                          const buttonNode = (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={!canChat || startingChatUserId === collaborator.id}
                              onClick={() => handleStartChatWith(collaborator)}
                              className={`h-8 w-8 p-0 rounded-lg transition-all ${
                                canChat
                                  ? 'border-indigo-200 text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300 shadow-2xs'
                                  : 'border-slate-200 text-slate-300 cursor-not-allowed bg-slate-50'
                              }`}
                              aria-label={`Conversar com ${collaborator.name}`}
                            >
                              {startingChatUserId === collaborator.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <MessageCircle className="w-4 h-4" />
                              )}
                            </Button>
                          )

                          return (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="inline-flex">{buttonNode}</span>
                              </TooltipTrigger>
                              <TooltipContent side="top" className="text-xs max-w-xs">
                                {tooltipText}
                              </TooltipContent>
                            </Tooltip>
                          )
                        })()}

                        {/* Launch direct task button for gestor */}
                        {isGestor && (
                          <Button
                            size="sm"
                            onClick={() =>
                              onOpenNewTaskForCollaborator(collaborator.id, collaborator.sector)
                            }
                            className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-semibold gap-1 shadow-xs shrink-0"
                            title={`Lançar tarefa direto para ${collaborator.name}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Lançar
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardHeader>

                  {/* Summary progress bar & Complexity Points */}
                  <div className="p-4 py-3 bg-indigo-50/40 border-b border-indigo-100/60 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-700 font-semibold flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                        Complexidade Acumulada:
                      </span>
                      <Badge
                        variant="outline"
                        className="bg-indigo-600 text-white font-extrabold text-[11px] px-2 py-0 border-none shadow-xs"
                      >
                        <Award className="w-3 h-3 mr-1 text-amber-300" />
                        {totalComplexityPoints} pts
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-600 font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Conclusão de Tarefas ({completedTasks.length}/{userTasks.length})
                      </span>
                      <span className="font-bold text-emerald-700">{completionPercent}%</span>
                    </div>
                    <Progress value={completionPercent} className="h-2 bg-slate-200" />

                    {/* Contadores rápidos: No Prazo, Atrasadas, Adiada */}
                    <div className="grid grid-cols-3 gap-1 pt-1 text-center text-[10px]">
                      <div className="bg-white/80 border border-emerald-200 rounded p-1">
                        <span className="text-emerald-800 font-semibold block">No Prazo</span>
                        <span className="font-bold text-emerald-700">{noPrazoCount}</span>
                      </div>
                      <div className="bg-white/80 border border-rose-200 rounded p-1">
                        <span className="text-rose-800 font-semibold block">Atrasadas</span>
                        <span className="font-bold text-rose-700">{atrasadasCount}</span>
                      </div>
                      <div className="bg-white/80 border border-amber-200 rounded p-1">
                        <span className="text-amber-800 font-semibold block">Adiada</span>
                        <span className="font-bold text-amber-700">{adiadasCount}</span>
                      </div>
                    </div>

                    {suspiciousCount > 0 && (
                      <div className="flex items-center justify-between bg-amber-100/70 border border-amber-300/80 px-2 py-1 rounded-md text-[10px] text-amber-900 font-semibold">
                        <span className="flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3 text-amber-600" />
                          Tarefas para revisão anti-inchaço:
                        </span>
                        <span className="bg-amber-500 text-white font-black px-1.5 py-0.2 rounded-full">
                          {suspiciousCount}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Task list inside this collaborator card */}
                  <CardContent className="p-4 space-y-2.5 max-h-[360px] overflow-y-auto">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>Tarefas Atribuídas ({userTasks.length})</span>
                      <span className="text-[11px] text-slate-500 font-normal">
                        {activeTasks.length} ativas • {completedTasks.length} concluídas
                      </span>
                    </div>

                    {userTasks.length === 0 ? (
                      <div className="py-6 text-center text-slate-400 text-xs italic bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                        Nenhuma tarefa atribuída a este colaborador.
                      </div>
                    ) : (
                      userTasks.map((t) => {
                        const taskChk = Array.isArray(t.checklist) ? t.checklist : []
                        const doneChk = taskChk.filter((i) => i.completed).length
                        const pct =
                          taskChk.length > 0 ? Math.round((doneChk / taskChk.length) * 100) : 0

                        return (
                          <div
                            key={t.id}
                            onClick={() => onSelectTask(t)}
                            className="p-2.5 rounded-xl border border-slate-200/80 bg-white hover:border-indigo-300 hover:shadow-xs transition-all cursor-pointer space-y-1.5 text-left group"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-800 group-hover:text-indigo-600 transition-colors leading-tight line-clamp-1">
                                {t.title}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                {t.status === 'Concluído' &&
                                  typeof t.complexity_score === 'number' && (
                                    <Badge
                                      variant="outline"
                                      className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[9px] font-bold px-1.5 py-0"
                                    >
                                      {t.complexity_score} pts
                                    </Badge>
                                  )}
                                <Badge
                                  variant="outline"
                                  className={`text-[9px] px-1.5 py-0 font-medium ${
                                    t.status === 'Concluído'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : t.status === 'Em Revisão'
                                        ? 'bg-purple-50 text-purple-700 border-purple-200'
                                        : 'bg-slate-50 text-slate-700 border-slate-200'
                                  }`}
                                >
                                  {t.status}
                                </Badge>
                              </div>
                            </div>

                            {/* Checklist mini progress inside task */}
                            {taskChk.length > 0 ? (
                              <div className="space-y-1 pt-0.5">
                                <div className="flex items-center justify-between text-[10px] text-slate-500">
                                  <span>
                                    Pontos: {doneChk} de {taskChk.length}
                                  </span>
                                  <span
                                    className={`font-bold ${
                                      pct === 100 ? 'text-emerald-700' : 'text-indigo-700'
                                    }`}
                                  >
                                    {pct}%
                                  </span>
                                </div>
                                <Progress
                                  value={pct}
                                  className={`h-1.5 bg-slate-100 ${
                                    pct === 100 ? '[&>div]:bg-emerald-600' : '[&>div]:bg-indigo-600'
                                  }`}
                                />
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-400 italic block">
                                Sem pontos anexados
                              </span>
                            )}
                          </div>
                        )
                      })
                    )}
                  </CardContent>
                </div>

                {/* Footer Action */}
                <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500 text-[11px]">
                    {activeTasks.length > 0
                      ? `${activeTasks.length} tarefa(s) pendente(s)`
                      : 'Sem tarefas pendentes'}
                  </span>
                  {isGestor && (
                    <button
                      onClick={() =>
                        onOpenNewTaskForCollaborator(collaborator.id, collaborator.sector)
                      }
                      className="text-indigo-600 hover:text-indigo-800 font-semibold text-xs flex items-center gap-1 transition-colors"
                    >
                      <span>Lançar Tarefa</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
