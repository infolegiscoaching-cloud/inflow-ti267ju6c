import React, { useState, useMemo } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { UserAvatar } from '@/components/UserAvatar'
import { getSectorColor } from '@/lib/formatters'
import type { TaskRecord, TaskPriority, UserRecord } from '@/types'
import { useAuth } from '@/context/AuthContext'
import { chatService } from '@/services/dataService'
import { useToast } from '@/hooks/use-toast'
import {
  CollaboratorTaskSectionBlock,
  sectionForStatus,
  type CollaboratorTaskSection,
} from '@/components/CollaboratorTaskCard'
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
  X,
} from 'lucide-react'
import {
  CollaboratorSummaryRow,
  OverloadBadge,
  computeSummaryStats,
  isTaskStagnant,
  STAGNANT_BORDER_CLASS,
} from '@/components/CollaboratorSummary'

/** Filtros clicáveis de prazo aplicados sobre as seções do cartão do colaborador */
type DeadlineFilter = 'all' | 'no_prazo' | 'atrasadas' | 'adiada'

function parseDeadlineTime(deadline?: string): number | null {
  if (!deadline) return null
  try {
    const d = new Date(deadline.replace(' ', 'T'))
    return isNaN(d.getTime()) ? null : d.getTime()
  } catch {
    return null
  }
}

/** Prazo vencido e não concluída */
function isTaskOverdue(t: TaskRecord, nowTime: number): boolean {
  if (t.status === 'Concluído') return false
  const dl = parseDeadlineTime(t.deadline)
  return dl !== null && dl < nowTime
}

/** Dentro do prazo (inclui concluídas no prazo e tarefas sem prazo) */
function isTaskOnTime(t: TaskRecord, nowTime: number): boolean {
  if (!t.deadline) return true
  const dl = parseDeadlineTime(t.deadline)
  if (dl === null) return true
  if (t.status === 'Concluído' && t.completed_at) {
    const comp = parseDeadlineTime(t.completed_at)
    return comp !== null ? comp <= dl : true
  }
  return dl >= nowTime
}

/** Marcada como adiada (is_postponed ou com adiamentos registrados) */
function isTaskPostponed(t: TaskRecord): boolean {
  return Boolean(t.is_postponed) || (typeof t.postpone_count === 'number' && t.postpone_count > 0)
}

const DEADLINE_FILTERS: Record<
  Exclude<DeadlineFilter, 'all'>,
  { label: string; predicate: (t: TaskRecord, nowTime: number) => boolean }
> = {
  no_prazo: { label: 'No prazo', predicate: isTaskOnTime },
  atrasadas: { label: 'Atrasadas', predicate: isTaskOverdue },
  adiada: { label: 'Adiada', predicate: isTaskPostponed },
}

interface CollaboratorCardViewProps {
  collaborators: UserRecord[]
  tasks: TaskRecord[]
  onOpenNewTaskForCollaborator: (userId: string, userSector?: string) => void
  onSelectTask: (task: TaskRecord) => void
  onStatusChange: (task: TaskRecord, nextStatus: 'A Fazer' | 'Em Andamento') => void
  onPriorityChange?: (task: TaskRecord, priority: TaskPriority) => void
  isGestor: boolean
}

export const CollaboratorCardView: React.FC<CollaboratorCardViewProps> = ({
  collaborators,
  tasks,
  onOpenNewTaskForCollaborator,
  onSelectTask,
  onStatusChange,
  onPriorityChange,
  isGestor,
}) => {
  const { currentUser, openChatConversation } = useAuth()
  const { toast } = useToast()
  const [selectedSectorFilter, setSelectedSectorFilter] = useState<string>('all')
  const [startingChatUserId, setStartingChatUserId] = useState<string | null>(null)
  // Filtro de prazo ativo por colaborador (chave = id do colaborador)
  const [deadlineFilters, setDeadlineFilters] = useState<Record<string, DeadlineFilter>>({})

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
            const atrasadasCount = userTasks.filter((t) => isTaskOverdue(t, nowTime)).length
            const noPrazoCount = userTasks.filter((t) => isTaskOnTime(t, nowTime)).length
            const adiadasCount = userTasks.filter((t) => isTaskPostponed(t)).length

            // Tarefas paradas (Em Andamento sem atualização há 5+ dias) — contagem para o indicador
            const stagnantCount = userTasks.filter((t) => isTaskStagnant(t, nowTime)).length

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

            // Filtro de prazo clicável (No prazo / Atrasadas / Adiada) — complementa as seções
            const deadlineFilter = deadlineFilters[collaborator.id] || 'all'
            const visibleTasks =
              deadlineFilter === 'all'
                ? userTasks
                : userTasks.filter((t) => DEADLINE_FILTERS[deadlineFilter].predicate(t, nowTime))

            // Três seções com espaço visual próprio (espelham as colunas do Kanban)
            const sectionedTasks: Record<CollaboratorTaskSection, TaskRecord[]> = {
              'A Fazer': [],
              'Em Andamento': [],
              Concluídas: [],
            }
            visibleTasks.forEach((t) => {
              sectionedTasks[sectionForStatus(t.status)].push(t)
            })

            // Resumo compacto (em aberto / atrasadas / concluídas / total) — acompanha o filtro de prazo
            const summaryStats = computeSummaryStats(visibleTasks, nowTime)

            const canMoveTasks = isGestor || currentUser?.id === collaborator.id

            const toggleDeadlineFilter = (key: Exclude<DeadlineFilter, 'all'>) => {
              setDeadlineFilters((prev) => ({
                ...prev,
                [collaborator.id]: prev[collaborator.id] === key ? 'all' : key,
              }))
            }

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
                          <h4 className="text-sm font-bold text-[#F8FAFC] truncate flex items-center gap-1.5">
                            <span className="truncate">{collaborator.name}</span>
                            <OverloadBadge openCount={summaryStats.open} />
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

                    {/* Contadores rápidos: No Prazo, Atrasadas, Adiada — agora filtros clicáveis */}
                    <div className="grid grid-cols-3 gap-1 pt-1 text-center text-[10px]">
                      {(
                        [
                          {
                            key: 'no_prazo',
                            label: 'No Prazo',
                            count: noPrazoCount,
                            box: 'bg-emerald-500/10 border-emerald-500/20',
                            text: 'text-emerald-400',
                            active: 'ring-2 ring-emerald-400/60 bg-emerald-500/20',
                          },
                          {
                            key: 'atrasadas',
                            label: 'Atrasadas',
                            count: atrasadasCount,
                            box: 'bg-rose-500/10 border-rose-500/20',
                            text: 'text-rose-400',
                            active: 'ring-2 ring-rose-400/60 bg-rose-500/20',
                          },
                          {
                            key: 'adiada',
                            label: 'Adiada',
                            count: adiadasCount,
                            box: 'bg-amber-500/10 border-amber-500/20',
                            text: 'text-amber-400',
                            active: 'ring-2 ring-amber-400/60 bg-amber-500/20',
                          },
                        ] as {
                          key: Exclude<DeadlineFilter, 'all'>
                          label: string
                          count: number
                          box: string
                          text: string
                          active: string
                        }[]
                      ).map((ind) => {
                        const isActive = deadlineFilter === ind.key
                        return (
                          <button
                            key={ind.key}
                            type="button"
                            onClick={() => toggleDeadlineFilter(ind.key)}
                            aria-pressed={isActive}
                            title={
                              isActive
                                ? `Limpar filtro "${ind.label}" e voltar à visão completa`
                                : `Mostrar apenas tarefas: ${ind.label}`
                            }
                            className={`border rounded p-1 transition-all ${ind.box} ${
                              isActive ? `${ind.active} font-bold` : 'hover:brightness-125'
                            }`}
                          >
                            <span className={`${ind.text} font-semibold block`}>{ind.label}</span>
                            <span className={`font-bold ${ind.text}`}>{ind.count}</span>
                          </button>
                        )
                      })}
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

                  {/* Task list inside this collaborator card: três seções com espaço visual próprio */}
                  <CardContent className="p-4 space-y-2.5 max-h-[520px] overflow-y-auto">
                    {/* Resumo da situação do colaborador: em aberto / atrasadas / concluídas / total */}
                    <CollaboratorSummaryRow stats={summaryStats} />

                    {deadlineFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeadlineFilters((prev) => ({ ...prev, [collaborator.id]: 'all' }))
                        }
                        title="Limpar filtro e voltar à visão completa"
                        className="w-full flex items-center justify-center gap-1.5 py-1 rounded-lg text-[10px] font-semibold bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 hover:bg-[#D4AF37]/20 transition-all"
                      >
                        <X className="w-3 h-3" />
                        Filtro ativo: {DEADLINE_FILTERS[deadlineFilter].label} — clique para limpar
                      </button>
                    )}

                    {userTasks.length === 0 ? (
                      <div className="py-6 text-center text-[#64748B] text-xs italic bg-[#0F111A]/50 rounded-xl border border-dashed border-white/10">
                        Nenhuma tarefa atribuída a este colaborador.
                      </div>
                    ) : visibleTasks.length === 0 ? (
                      <div className="py-4 text-center text-[#64748B] text-xs italic bg-[#0F111A]/50 rounded-xl border border-dashed border-white/10">
                        Nenhuma tarefa corresponde ao filtro selecionado.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <CollaboratorTaskSectionBlock
                          section="A Fazer"
                          tasks={sectionedTasks['A Fazer']}
                          onSelectTask={onSelectTask}
                          onStatusChange={canMoveTasks ? onStatusChange : undefined}
                          onPriorityChange={canMoveTasks ? onPriorityChange : undefined}
                          canEditPriority={canMoveTasks}
                          maxHeightClass="max-h-[190px]"
                          nowTime={nowTime}
                        />
                        <CollaboratorTaskSectionBlock
                          section="Em Andamento"
                          tasks={sectionedTasks['Em Andamento']}
                          onSelectTask={onSelectTask}
                          onStatusChange={canMoveTasks ? onStatusChange : undefined}
                          onPriorityChange={canMoveTasks ? onPriorityChange : undefined}
                          canEditPriority={canMoveTasks}
                          maxHeightClass="max-h-[160px]"
                          nowTime={nowTime}
                        />
                        <CollaboratorTaskSectionBlock
                          section="Concluídas"
                          tasks={sectionedTasks['Concluídas']}
                          onSelectTask={onSelectTask}
                          onPriorityChange={canMoveTasks ? onPriorityChange : undefined}
                          canEditPriority={canMoveTasks}
                          maxHeightClass="max-h-[140px]"
                          nowTime={nowTime}
                        />
                      </div>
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
