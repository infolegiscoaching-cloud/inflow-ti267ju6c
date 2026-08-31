import React from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { getAvatarUrl, getInitials, getSectorColor } from '@/lib/formatters'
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-slate-200 bg-white shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Progresso Geral ({monthLabel})</p>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold text-slate-900">{globalCompletionRate}%</span>
                <span className="text-xs text-slate-500">
                  ({completedItems}/{totalItems} tarefas)
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Tarefas Concluídas</p>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold text-emerald-700">{completedItems}</span>
                <span className="text-xs text-slate-500">executadas na competência</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Tarefas Pendentes</p>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold text-amber-700">
                  {Math.max(0, totalItems - completedItems)}
                </span>
                <span className="text-xs text-slate-500">a realizar</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Collaborator breakdown list */}
      <Card className="border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            <h4 className="text-sm font-bold text-slate-900">
              Produtividade Individual por Membro do Setor
            </h4>
          </div>
          <Badge variant="outline" className="text-xs bg-white text-slate-700 border-slate-300">
            {stats.length} {stats.length === 1 ? 'colaborador' : 'colaboradores'} no setor
          </Badge>
        </div>

        <CardContent className="p-4 space-y-4">
          {stats.length === 0 ? (
            <div className="text-center py-6 text-slate-500 text-sm">
              Nenhum colaborador registrado para o setor {sector}.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {stats.map((item) => {
                const user = item.user
                return (
                  <div
                    key={user.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40 hover:bg-slate-50 hover:border-indigo-200 transition-all space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar className="w-10 h-10 ring-2 ring-white shadow-xs">
                        <AvatarImage src={getAvatarUrl(user.name, user.name)} />
                        <AvatarFallback className="bg-indigo-100 text-indigo-700 font-bold text-xs">
                          {getInitials(user.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <h5 className="text-xs font-bold text-slate-900 truncate">{user.name}</h5>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            className={`text-[10px] font-medium px-1.5 py-0.2 rounded border ${getSectorColor(
                              user.sector || '',
                            )}`}
                          >
                            {user.sector}
                          </span>
                          <span className="text-[10px] text-slate-400 capitalize">{user.role}</span>
                        </div>
                      </div>
                    </div>

                    {/* Stats details */}
                    <div className="space-y-1.5 pt-1 border-t border-slate-200/60">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">Tarefas Concluídas:</span>
                        <span className="font-bold text-emerald-700 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {item.completedCount}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">Participação na Conclusão:</span>
                        <span className="font-bold text-indigo-700">
                          {item.completionRate}% do setor
                        </span>
                      </div>

                      {/* Visual progress bar */}
                      <div className="pt-1">
                        <Progress value={item.completionRate} className="h-2 bg-slate-200" />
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
