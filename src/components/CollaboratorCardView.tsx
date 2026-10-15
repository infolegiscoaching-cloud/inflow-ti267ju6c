import React, { useState, useMemo } from 'react'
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

  // Setores unificados normalizados para a barra de filtros
  const sectors = useMemo(() => {
    const map = new Map<string, string>()
    collaborators.forEach((c) => {
      const sec = (c.sector || '').trim()
      if (sec && !map.has(sec.toLowerCase())) {
        map.set(sec.toLowerCase(), sec)
      }
    })
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [collaborators])

  const filteredCollaborators = collaborators.filter((c) => {
    if (selectedSectorFilter !== 'all') {
      const filterNorm = selectedSectorFilter.trim().toLowerCase()
      const collSectorNorm = (c.sector || '').trim().toLowerCase()
      if (collSectorNorm !== filterNorm) {
        return false
      }
    }
    return true
  })

  return (
    <div className="space-y-6">
      {/* Sector filter tabs for Collaborator Cards */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#161922] p-4 rounded-xl border border-white/10 shadow-xs">
        <div>
          <h3 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#D4AF37]" />
            Cartões de Colaboradores & Lançamento Direto
          </h3>
          <p className="text-xs text-[#94A3B8]">
            {isGestor
              ? 'Visualize a carga de trabalho de cada colaborador e lance tarefas diretamente no cartão dele com checklist.'
              : 'Visualize os membros da equipe e suas tarefas em andamento.'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-semibold text-[#94A3B8] mr-1">Filtrar:</span>
          <button
            onClick={() => setSelectedSectorFilter('all')}
            className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-all ${
              selectedSectorFilter === 'all'
                ? 'bg-[#D4AF37] text-[#0B0C11] shadow-xs font-semibold'
                : 'bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Todos ({collaborators.length})
          </button>
          {sectors.map((sec) => (
            <button
              key={sec}
              onClick={() => setSelectedSectorFilter(sec)}
              className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-all ${
                selectedSectorFilter.trim().toLowerCase() === sec.trim().toLowerCase()
                  ? 'bg-[#D4AF37] text-[#0B0C11] shadow-xs font-semibold'
                  : 'bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {sec}
            </button>
          ))}
        </div>
      </div>

      {/* Grid of Collaborator Cards */}
      {filteredCollaborators.length === 0 ? (
        <div className="p-12 text-center text-[#64748B] bg-[#161922] rounded-xl border border-white/10">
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
                className="border-white/10 bg-[#161922] shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden"
              >
                <div>
                  {/* Card Header: Collaborator identity and quick launch button */}
                  <CardHeader className="p-4 pb-3 bg-[#1B1F2A]/60 border-b border-white/5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          user={collaborator}
                          name={collaborator.name}
                          className="w-11 h-11 ring-2 ring-white/10 shadow-xs shrink-0"
                          fallbackClassName="text-sm font-bold"
                        />
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-[#F8FAFC] truncate">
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
                            <span className="text-[10px] text-[#64748B] capitalize">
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
                                  ? 'border-[#D4AF37]/30 text-[#D4AF37] hover:bg-[#D4AF37]/10 hover:text-[#D4AF37] hover:border-[#D4AF37]/50 shadow-2xs'
                                  : 'border-white/10 text-[#475569] cursor-not-allowed bg-[#0F111A]'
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
                            className="h-8 text-xs bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold gap-1 shadow-xs shrink-0"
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
                  <div className="p-4 py-3 bg-[#0F111A] border-b border-white/5 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#CBD5E1] font-semibold flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                        Complexidade Acumulada:
                      </span>
                      <Badge
                        variant="outline"
                        className="bg-[#D4AF37] text-[#0B0C11] font-extrabold text-[11px] px-2 py-0 border-none shadow-xs"
                      >
                        <Award className="w-3 h-3 mr-1 text-[#0B0C11]" />
                        {totalComplexityPoints} pts
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94A3B8] font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        Conclusão de Tarefas ({completedTasks.length}/{userTasks.length})
                      </span>
                      <span className="font-bold text-emerald-400">{completionPercent}%</span>
                    </div>
                    <Progress value={completionPercent} className="h-2 bg-[#1B1F2A]" />

                    {/* Contadores rápidos: No Prazo, Atrasadas, Adiada */}
                    <div className="grid grid-cols-3 gap-1 pt-1 text-center text-[10px]">
                      <div className="bg-emerald-500/10 border border-emerald-500/20 rounded p-1">
                        <span className="text-emerald-400 font-semibold block">No Prazo</span>
                        <span className="font-bold text-emerald-400">{noPrazoCount}</span>
                      </div>
                      <div className="bg-rose-500/10 border border-rose-500/20 rounded p-1">
                        <span className="text-rose-400 font-semibold block">Atrasadas</span>
                        <span className="font-bold text-rose-400">{atrasadasCount}</span>
                      </div>
                      <div className="bg-amber-500/10 border border-amber-500/20 rounded p-1">
                        <span className="text-amber-400 font-semibold block">Adiada</span>
                        <span className="font-bold text-amber-400">{adiadasCount}</span>
                      </div>
                    </div>

                    {suspiciousCount > 0 && (
                      <div className="flex items-center justify-between bg-amber-500/10 border border-amber-500/20 px-2 py-1 rounded-md text-[10px] text-amber-400 font-semibold">
                        <span className="flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3 text-amber-400" />
                          Tarefas para revisão anti-inchaço:
                        </span>
                        <span className="bg-amber-500 text-[#0B0C11] font-black px-1.5 py-0.2 rounded-full">
                          {suspiciousCount}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Task list inside this collaborator card */}
                  <CardContent className="p-4 space-y-2.5 max-h-[360px] overflow-y-auto">
                    <div className="flex items-center justify-between text-xs font-bold text-[#CBD5E1]">
                      <span>Tarefas Atribuídas ({userTasks.length})</span>
                      <span className="text-[11px] text-[#94A3B8] font-normal">
                        {activeTasks.length} ativas • {completedTasks.length} concluídas
                      </span>
                    </div>

                    {userTasks.length === 0 ? (
                      <div className="py-6 text-center text-[#64748B] text-xs italic bg-[#0F111A]/50 rounded-xl border border-dashed border-white/10">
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
                            className="p-2.5 rounded-xl border border-white/10 bg-[#0F111A] hover:border-[#D4AF37]/40 hover:shadow-xs transition-all cursor-pointer space-y-1.5 text-left group"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <span className="text-xs font-semibold text-[#F8FAFC] group-hover:text-[#D4AF37] transition-colors leading-tight line-clamp-1">
                                  {t.title}
                                </span>
                                {t.sector && (
                                  <span className="inline-block mt-0.5 text-[9px] px-1.5 py-0 rounded bg-[#1B1F2A] text-[#94A3B8] border border-white/5 font-medium">
                                    {t.sector}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {t.status === 'Concluído' &&
                                  typeof t.complexity_score === 'number' && (
                                    <Badge
                                      variant="outline"
                                      className="bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/30 text-[9px] font-bold px-1.5 py-0"
                                    >
                                      {t.complexity_score} pts
                                    </Badge>
                                  )}
                                <Badge
                                  variant="outline"
                                  className={`text-[9px] px-1.5 py-0 font-medium ${
                                    t.status === 'Concluído'
                                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                      : t.status === 'Em Revisão'
                                        ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                                        : 'bg-[#1B1F2A] text-[#94A3B8] border-white/10'
                                  }`}
                                >
                                  {t.status}
                                </Badge>
                              </div>
                            </div>

                            {/* Checklist mini progress inside task */}
                            {taskChk.length > 0 ? (
                              <div className="space-y-1 pt-0.5">
                                <div className="flex items-center justify-between text-[10px] text-[#94A3B8]">
                                  <span>
                                    Pontos: {doneChk} de {taskChk.length}
                                  </span>
                                  <span
                                    className={`font-bold ${
                                      pct === 100 ? 'text-emerald-400' : 'text-[#D4AF37]'
                                    }`}
                                  >
                                    {pct}%
                                  </span>
                                </div>
                                <Progress
                                  value={pct}
                                  className={`h-1.5 bg-[#1B1F2A] ${
                                    pct === 100 ? '[&>div]:bg-emerald-500' : '[&>div]:bg-[#D4AF37]'
                                  }`}
                                />
                              </div>
                            ) : (
                              <span className="text-[10px] text-[#64748B] italic block">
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
                <div className="p-3 bg-[#1B1F2A]/60 border-t border-white/5 flex items-center justify-between text-xs">
                  <span className="text-[#94A3B8] text-[11px]">
                    {activeTasks.length > 0
                      ? `${activeTasks.length} tarefa(s) pendente(s)`
                      : 'Sem tarefas pendentes'}
                  </span>
                  {isGestor && (
                    <button
                      onClick={() =>
                        onOpenNewTaskForCollaborator(collaborator.id, collaborator.sector)
                      }
                      className="text-[#D4AF37] hover:text-[#B8962E] font-semibold text-xs flex items-center gap-1 transition-colors"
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
