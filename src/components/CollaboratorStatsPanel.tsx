import React from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { getSectorColor } from '@/lib/formatters'
import { UserAvatar } from '@/components/UserAvatar'
import type { CollaboratorStats, UserRecord, ChecklistItemRecord } from '@/types'
import { Users, CheckCircle2, Clock, TrendingUp, Award, BarChart3, Sparkles } from 'lucide-react'

interface CollaboratorStatsPanelProps {
  stats: CollaboratorStats[]
  sector: string
  monthLabel: string
  totalItems: number
  completedItems: number
}

export const CollaboratorStatsPanel: React.FC<CollaboratorStatsPanelProps> = ({
  stats,
  sector,
  monthLabel,
  totalItems,
  completedItems,
}) => {
  const globalCompletionRate = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0

  return (
    <div className="space-y-4">
      {/* Top summary card */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <Card className="border-white/10 bg-[#161922] shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center font-bold shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-[#94A3B8] font-medium">Progresso Geral ({monthLabel})</p>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold text-[#F8FAFC]">{globalCompletionRate}%</span>
                <span className="text-xs text-[#94A3B8]">
                  ({completedItems}/{totalItems} tarefas)
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-[#161922] shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center font-bold shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-[#94A3B8] font-medium">Tarefas Concluídas</p>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold text-emerald-400">{completedItems}</span>
                <span className="text-xs text-[#94A3B8]">executadas na competência</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-[#161922] shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center font-bold shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-[#94A3B8] font-medium">Tarefas Pendentes</p>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold text-amber-400">
                  {Math.max(0, totalItems - completedItems)}
                </span>
                <span className="text-xs text-[#94A3B8]">a realizar</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Collaborator breakdown list */}
      <Card className="border-white/10 bg-[#161922] shadow-xs overflow-hidden">
        <div className="p-4 bg-[#0F111A]/80 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#D4AF37]" />
            <h4 className="text-sm font-bold text-[#F8FAFC]">
              Produtividade Individual por Membro do Setor
            </h4>
          </div>
          <Badge
            variant="outline"
            className="text-xs bg-[#161922] text-[#94A3B8] border-white/10 shrink-0"
          >
            {stats.length} {stats.length === 1 ? 'colaborador' : 'colaboradores'} no setor
          </Badge>
        </div>

        <CardContent className="p-4 space-y-4">
          {stats.length === 0 ? (
            <div className="text-center py-6 text-[#94A3B8] text-sm">
              Nenhum colaborador registrado para o setor {sector}.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {stats.map((item) => {
                const user = item.user
                return (
                  <div
                    key={user.id}
                    className="p-3.5 rounded-xl border border-white/10 bg-[#0B0C11]/60 hover:bg-[#1B1F2A] hover:border-[#D4AF37]/40 transition-all space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        user={user}
                        className="w-10 h-10 ring-2 ring-white/10 shadow-xs"
                        fallbackClassName="text-xs font-bold"
                      />
                      <div className="min-w-0 flex-1">
                        <h5 className="text-xs font-bold text-[#F8FAFC] truncate">{user.name}</h5>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span
                            className={`text-[10px] font-medium px-1.5 py-0.2 rounded border ${getSectorColor(
                              user.sector || '',
                            )}`}
                          >
                            {user.sector}
                          </span>
                          <span className="text-[10px] text-[#94A3B8] capitalize">{user.role}</span>
                        </div>
                      </div>
                    </div>

                    {/* Stats details */}
                    <div className="space-y-1.5 pt-1 border-t border-white/5">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="text-[#94A3B8]">Tarefas Concluídas:</span>
                        <span className="font-bold text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {item.completedCount}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="text-[#94A3B8]">Participação na Conclusão:</span>
                        <span className="font-bold text-[#D4AF37]">
                          {item.completionRate}% do setor
                        </span>
                      </div>

                      {/* Visual progress bar */}
                      <div className="pt-1">
                        <Progress value={item.completionRate} className="h-2 bg-white/10" />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
