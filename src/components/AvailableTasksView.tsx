import React, { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { taskService } from '@/services/dataService'
import { useAuth } from '@/context/AuthContext'
import { toast } from '@/hooks/use-toast'
import type { TaskRecord } from '@/types'
import { formatDeadline, getSectorColor } from '@/lib/formatters'
import {
  Inbox,
  CheckCircle2,
  ListChecks,
  UserCheck,
  Calendar,
  AlertCircle,
  Clock,
  ShieldAlert,
  Loader2,
  Sparkles,
} from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

interface AvailableTasksViewProps {
  tasks: TaskRecord[]
  onTaskClaimed: () => void
  onSelectTask: (task: TaskRecord) => void
  onOpenNewTaskModal?: () => void
}

export const AvailableTasksView: React.FC<AvailableTasksViewProps> = ({
  tasks,
  onTaskClaimed,
  onSelectTask,
  onOpenNewTaskModal,
}) => {
  const { currentUser } = useAuth()
  const isGestor = currentUser?.role === 'gestor'

  const [selectedTaskToClaim, setSelectedTaskToClaim] = useState<TaskRecord | null>(null)
  const [claimLoading, setClaimLoading] = useState(false)
  const [sectorFilter, setSectorFilter] = useState<string>('all')

  // Available tasks are tasks with status='Disponível' OR tasks without assignee and status != Concluído
  const availableTasks = tasks.filter((t) => {
    const isAvail = t.status === 'Disponível' || (!t.assignee && t.status !== 'Concluído')
    if (!isAvail) return false
    if (sectorFilter !== 'all' && t.sector !== sectorFilter) return false
    return true
  })

  const sectors = Array.from(new Set(tasks.map((t) => t.sector).filter(Boolean)))

  const handleConfirmClaim = async () => {
    if (!selectedTaskToClaim || !currentUser) return
    setClaimLoading(true)
    try {
      await taskService.claimTask(
        selectedTaskToClaim.id,
        currentUser.id,
        currentUser.sector || selectedTaskToClaim.sector,
      )

      toast({
        title: 'Tarefa assumida com sucesso!',
        description: `Você assumiu "${selectedTaskToClaim.title}". Ela agora é de sua responsabilidade com o checklist para executar.`,
      })

      setSelectedTaskToClaim(null)
      onTaskClaimed()
    } catch (err: any) {
      console.error('Error claiming task:', err)
      toast({
        title: 'Não foi possível assumir a tarefa',
        description: err?.message || 'Ocorreu um erro ao assumir a tarefa.',
        variant: 'destructive',
      })
    } finally {
      setClaimLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Informative Header Banner */}
      <div className="bg-gradient-to-r from-sky-50 via-indigo-50 to-white p-5 rounded-2xl border border-sky-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-sky-600 text-white shadow-xs">
              <Inbox className="w-4 h-4" />
            </span>
            <h3 className="text-lg font-bold text-slate-900">Área de Tarefas Disponíveis</h3>
            <Badge variant="outline" className="bg-white text-sky-700 border-sky-300 font-bold">
              {availableTasks.length} {availableTasks.length === 1 ? 'disponível' : 'disponíveis'}
            </Badge>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            Tarefas cadastradas pelo gestor sem atribuição prévia. Qualquer colaborador pode entrar,
            analisar o escopo e <strong>assumir</strong> a tarefa para si.
          </p>
          <div className="flex items-center gap-2 text-[11px] text-amber-800 bg-amber-50 border border-amber-200/70 px-2.5 py-1 rounded-lg mt-2">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              <strong>Atenção à regra de responsabilidade:</strong> Após assumir uma tarefa, ela não
              poderá ser devolvida ou cancelada sem prévia autorização do gestor.
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start md:self-auto">
          {/* Sector filter */}
          {sectors.length > 0 && (
            <div className="flex items-center bg-white border border-slate-200 p-1 rounded-xl text-xs gap-1">
              <button
                onClick={() => setSectorFilter('all')}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                  sectorFilter === 'all'
                    ? 'bg-sky-600 text-white shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos
              </button>
              {sectors.map((sec) => (
                <button
                  key={sec}
                  onClick={() => setSectorFilter(sec)}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                    sectorFilter === sec
                      ? 'bg-sky-600 text-white shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sec}
                </button>
              ))}
            </div>
          )}

          {isGestor && onOpenNewTaskModal && (
            <Button
              onClick={onOpenNewTaskModal}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold gap-1.5 shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Criar Tarefa Disponível
            </Button>
          )}
        </div>
      </div>

      {/* Available Tasks Cards Grid */}
      {availableTasks.length === 0 ? (
        <div className="p-16 text-center text-slate-500 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-slate-800">
              Nenhuma tarefa disponível no momento
            </h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Todas as tarefas já foram atribuídas ou assumidas por membros da equipe.
            </p>
          </div>
          {isGestor && onOpenNewTaskModal && (
            <Button
              size="sm"
              onClick={onOpenNewTaskModal}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs gap-1.5"
            >
              Disponibilizar Nova Tarefa
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {availableTasks.map((task) => {
            const deadlineInfo = formatDeadline(task.deadline)
            const checklist = Array.isArray(task.checklist) ? task.checklist : []
            const totalChk = checklist.length
            const doneChk = checklist.filter((i) => i.completed).length
            const pct = totalChk > 0 ? Math.round((doneChk / totalChk) * 100) : 0

            return (
              <Card
                key={task.id}
                className="border-slate-200 bg-white shadow-xs hover:shadow-md hover:border-sky-300 transition-all flex flex-col justify-between overflow-hidden group"
              >
                <div>
                  <CardHeader className="p-4 pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-semibold px-2 py-0.5 ${getSectorColor(
                          task.sector,
                        )}`}
                      >
                        Setor {task.sector}
                      </Badge>

                      <Badge
                        variant="outline"
                        className="bg-sky-50 text-sky-700 border-sky-200 text-[10px] font-semibold"
                      >
                        Aguardando Colaborador
                      </Badge>
                    </div>

                    <h4
                      onClick={() => onSelectTask(task)}
                      className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition-colors pt-2 cursor-pointer leading-snug line-clamp-2"
                    >
                      {task.title}
                    </h4>
                  </CardHeader>

                  <CardContent className="p-4 pt-1 space-y-3">
                    {task.description && (
                      <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed">
                        {task.description}
                      </p>
                    )}

                    {/* Checklist info if available */}
                    {totalChk > 0 ? (
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-600 font-medium flex items-center gap-1.5">
                            <ListChecks className="w-3.5 h-3.5 text-indigo-600" />
                            Pontos a fazer:
                          </span>
                          <span className="font-bold text-slate-800">
                            {doneChk}/{totalChk} ({pct}%)
                          </span>
                        </div>
                        <Progress
                          value={pct}
                          className={`h-2 bg-slate-200 ${
                            pct === 100 ? '[&>div]:bg-emerald-600' : '[&>div]:bg-indigo-600'
                          }`}
                        />
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 italic">
                        Sem pontos de checklist cadastrados.
                      </div>
                    )}

                    {/* Deadline info */}
                    <div className="flex items-center gap-2 text-xs pt-1 border-t border-slate-100 text-slate-600">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        Prazo:{' '}
                        <strong>
                          {deadlineInfo ? deadlineInfo.formatted : 'Sem prazo definido'}
                        </strong>
                      </span>
                    </div>
                  </CardContent>
                </div>

                {/* Footer Claim Action */}
                <div className="p-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onSelectTask(task)}
                    className="text-xs text-slate-600 hover:text-slate-900 h-8"
                  >
                    Ver detalhes
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setSelectedTaskToClaim(task)}
                    className="bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold gap-1.5 h-8 shadow-xs"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Assumir Tarefa
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Confirmation Dialog to Claim Task */}
      <AlertDialog
        open={!!selectedTaskToClaim}
        onOpenChange={(open) => !open && setSelectedTaskToClaim(null)}
      >
        <AlertDialogContent className="bg-white border-slate-200 sm:max-w-[480px]">
          <AlertDialogHeader>
            <div className="w-10 h-10 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center mb-1">
              <UserCheck className="w-5 h-5" />
            </div>
            <AlertDialogTitle className="text-lg font-bold text-slate-900">
              Confirmar e Assumir Tarefa?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-600 leading-relaxed space-y-2">
              <p>
                Você está prestes a assumir a responsabilidade pela tarefa{' '}
                <strong className="text-slate-900">"{selectedTaskToClaim?.title}"</strong>.
              </p>
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-medium">
                ⚠️ <strong>Regra do Sistema:</strong> Depois que você assumir esta tarefa, você não
                poderá devolvê-la, transferi-la ou cancelar por conta própria. Toda alteração
                exigirá autorização do gestor.
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-0">
            <AlertDialogCancel
              disabled={claimLoading}
              className="border-slate-300 text-slate-700 text-xs"
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                handleConfirmClaim()
              }}
              disabled={claimLoading}
              className="bg-sky-600 hover:bg-sky-700 text-white gap-2 font-semibold text-xs"
            >
              {claimLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Sim, Assumir Tarefa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
