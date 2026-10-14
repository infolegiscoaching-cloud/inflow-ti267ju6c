import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  TrendingUp,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Flame,
  Calendar,
  Layers,
  BarChart3,
  PieChart as PieChartIcon,
  Users,
  ShieldCheck,
  RefreshCw,
  Sparkles,
  CalendarDays,
  Award,
  ShieldAlert,
  ListTodo,
  CheckSquare,
  Activity,
  ArrowUpRight,
  Filter,
  RotateCcw,
  Users2,
  CheckCheck,
} from 'lucide-react'
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { useAuth } from '@/context/AuthContext'
import { taskService, appointmentService, checklistService } from '@/services/dataService'
import { useRealtime } from '@/hooks/use-realtime'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getSectorColor } from '@/lib/formatters'
import { UserAvatar } from '@/components/UserAvatar'
import type { TaskRecord, AppointmentRecord, ChecklistItemRecord, UserRecord } from '@/types'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

// Paleta de cores vibrante e consistente com o Inflow
const COLLAB_COLORS = [
  '#6366f1', // Indigo
  '#0ea5e9', // Sky
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#8b5cf6', // Violet
  '#14b8a6', // Teal
  '#f97316', // Orange
  '#06b6d4', // Cyan
  '#84cc16', // Lime
]

const URGENCY_CONFIG = {
  'Pouco Urgente': {
    color: '#0284c7', // Sky-600
    badgeClass: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
    icon: Sparkles,
  },
  Urgente: {
    color: '#d97706', // Amber-600
    badgeClass: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    icon: Clock,
  },
  'Extremamente Urgente': {
    color: '#e11d48', // Rose-600
    badgeClass: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    icon: Flame,
  },
}

export const ProductivityDashboard: React.FC = () => {
  const { currentUser, allUsers, allSectors, canViewSector, canViewItem } = useAuth()

  const isGestor = currentUser?.role === 'gestor'

  // Competência selecionada (ex: 2026-08 ou mês corrente)
  const now = new Date()
  const initialYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const [selectedYearMonth, setSelectedYearMonth] = useState<string>(initialYearMonth)
  const [sectorFilter, setSectorFilter] = useState<string>('all')

  // Estado dos dados brutos
  const [tasks, setTasks] = useState<TaskRecord[]>([])
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([])
  const [checklistItems, setChecklistItems] = useState<ChecklistItemRecord[]>([])
  const [loading, setLoading] = useState<boolean>(true)

  // Gerador de meses para o filtro
  const monthOptions = useMemo(() => {
    const opts = []
    const baseDate = new Date()
    for (let i = -4; i <= 4; i++) {
      const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + i, 1)
      const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const label = format(d, 'MMMM yyyy', { locale: ptBR })
      opts.push({
        value,
        label: label.charAt(0).toUpperCase() + label.slice(1),
      })
    }
    return opts
  }, [])

  const currentMonthLabel = useMemo(() => {
    try {
      const [year, month] = selectedYearMonth.split('-')
      const d = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1)
      const str = format(d, 'MMMM yyyy', { locale: ptBR })
      return str.charAt(0).toUpperCase() + str.slice(1)
    } catch {
      return selectedYearMonth
    }
  }, [selectedYearMonth])

  // Carregar dados reais do backend PocketBase
  const loadDashboardData = useCallback(async () => {
    setLoading(true)
    try {
      const [allTasks, allAppts, allCheckItems] = await Promise.all([
        taskService.getAll(),
        appointmentService.getAll(),
        checklistService.getAllItemsByMonth(selectedYearMonth),
      ])

      setTasks(allTasks)
      setAppointments(allAppts)
      setChecklistItems(allCheckItems)
    } catch (err) {
      console.error('Erro ao carregar dados do Dashboard de Produtividade:', err)
    } finally {
      setLoading(false)
    }
  }, [selectedYearMonth])

  useEffect(() => {
    loadDashboardData()
  }, [loadDashboardData, currentUser?.id, currentUser?.sector, currentUser?.role])

  // Realtime updates
  useRealtime<TaskRecord>('tasks', () => loadDashboardData())
  useRealtime<AppointmentRecord>('appointments', () => loadDashboardData())
  useRealtime<ChecklistItemRecord>('checklist_items', () => loadDashboardData())

  // Lista de colaboradores visíveis de acordo com a regra de permissão
  const visibleUsers = useMemo(() => {
    return allUsers.filter((u) => {
      // Filtrar apenas usuários colaboradores ou com tarefas associadas
      if (isGestor) {
        if (sectorFilter !== 'all' && u.sector !== sectorFilter) return false
        return true
      }
      // Colaborador vê apenas membros do seu próprio setor
      return u.sector === currentUser?.sector
    })
  }, [allUsers, isGestor, sectorFilter, currentUser])

  // Tarefas filtradas pelas regras de visibilidade (Gestor vê tudo com filtro; Colaborador vê criadas por ele, atribuídas a ele ou do seu setor)
  const visibleTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (!currentUser) return true
      if (isGestor) {
        if (sectorFilter !== 'all' && t.sector !== sectorFilter) return false
        return true
      }
      return canViewItem(t)
    })
  }, [tasks, canViewItem, isGestor, sectorFilter, currentUser])

  // Compromissos filtrados pelas regras de visibilidade (Gestor vê tudo com filtro de setor opcional; Colaborador vê criados por ele, atribuídos a ele ou do seu setor)
  const visibleAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (!currentUser) return true
      if (isGestor) {
        if (sectorFilter !== 'all' && a.sector !== sectorFilter) return false
        return true
      }
      return canViewItem(a)
    })
  }, [appointments, canViewItem, isGestor, sectorFilter, currentUser])

  // Checklist items filtrados pelas regras de visibilidade
  const visibleChecklistItems = useMemo(() => {
    return checklistItems.filter((it) => {
      if (!canViewSector(it.sector)) return false
      if (isGestor && sectorFilter !== 'all' && it.sector !== sectorFilter) return false
      return true
    })
  }, [checklistItems, canViewSector, isGestor, sectorFilter])

  // ==========================================
  // CÁLCULOS E INDICADORES DO MÊS
  // ==========================================

  // 1. Totalizadores de Tarefas (Quadro + Checklists)
  const taskTotals = useMemo(() => {
    const kanbanDone = visibleTasks.filter((t) => t.status === 'Concluído').length
    const kanbanInProgress = visibleTasks.filter((t) => t.status === 'Em Andamento').length
    const kanbanPending = visibleTasks.filter((t) => t.status === 'A Fazer').length

    const checklistDone = visibleChecklistItems.filter((i) => i.completed).length
    const checklistPending = visibleChecklistItems.filter((i) => !i.completed).length

    const totalConcluidas = kanbanDone + checklistDone
    const totalEmAndamento = kanbanInProgress
    const totalPendentes = kanbanPending + checklistPending
    const totalGeral = totalConcluidas + totalEmAndamento + totalPendentes

    const taxaConclusao = totalGeral > 0 ? Math.round((totalConcluidas / totalGeral) * 100) : 0

    return {
      kanbanDone,
      kanbanInProgress,
      kanbanPending,
      checklistDone,
      checklistPending,
      totalConcluidas,
      totalEmAndamento,
      totalPendentes,
      totalGeral,
      taxaConclusao,
    }
  }, [visibleTasks, visibleChecklistItems])

  // 2. Gráfico 1: Pizza de Produtividade por Colaborador (Tarefas e Checklists Concluídos no mês)
  const collaboratorPieData = useMemo(() => {
    const countsMap = new Map<string, { user: UserRecord; count: number }>()

    // Inicializar mapa com todos os usuários visíveis
    visibleUsers.forEach((u) => {
      countsMap.set(u.id, { user: u, count: 0 })
    })

    // Contabilizar tarefas Kanban concluídas atribuídas a cada colaborador
    visibleTasks.forEach((t) => {
      if (t.status === 'Concluído' && t.assignee && countsMap.has(t.assignee)) {
        const entry = countsMap.get(t.assignee)!
        entry.count += 1
      }
    })

    // Contabilizar itens de checklist executados por cada colaborador
    visibleChecklistItems.forEach((it) => {
      if (it.completed && it.completed_by && countsMap.has(it.completed_by)) {
        const entry = countsMap.get(it.completed_by)!
        entry.count += 1
      }
    })

    // Transformar em array de dados para a pizza
    const data = Array.from(countsMap.values())
      .filter((item) => item.count > 0 || visibleUsers.length <= 5) // manter se houver poucos ou se tiver dados
      .map((item, index) => ({
        id: item.user.id,
        name: item.user.name,
        sector: item.user.sector,
        role: item.user.role,
        value: item.count,
        color: COLLAB_COLORS[index % COLLAB_COLORS.length],
      }))
      .sort((a, b) => b.value - a.value)

    return data
  }, [visibleUsers, visibleTasks, visibleChecklistItems])

  // 3. Gráfico 2: Barras comparando Concluídas, Em Andamento, No Prazo, Atrasadas e Adiada por Colaborador
  const collaboratorBarData = useMemo(() => {
    const nowTime = new Date().getTime()

    return visibleUsers.map((user) => {
      // Tarefas Kanban atribuídas ao colaborador
      const userKanbanTasks = visibleTasks.filter((t) => t.assignee === user.id)

      // Itens de checklist executados pelo colaborador (somam como concluídas)
      const userChecklistDone = visibleChecklistItems.filter(
        (it) => it.completed && it.completed_by === user.id,
      ).length

      // Concluídas
      const concluidas =
        userKanbanTasks.filter((t) => t.status === 'Concluído').length + userChecklistDone

      // Em Andamento
      const emAndamento = userKanbanTasks.filter((t) => t.status === 'Em Andamento').length

      // Atrasadas: tarefas não concluídas com deadline vencido
      const atrasadas = userKanbanTasks.filter((t) => {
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

      // No Prazo: tarefas ativas ou concluídas dentro do prazo
      const noPrazo = userKanbanTasks.filter((t) => {
        if (!t.deadline) return true
        try {
          const clean = t.deadline.replace(' ', 'T')
          const d = new Date(clean)
          if (isNaN(d.getTime())) return true
          // Se concluída, compara quando foi concluída (se houver completed_at) ou não estava atrasada
          if (t.status === 'Concluído') {
            if (t.completed_at) {
              const compDate = new Date(t.completed_at.replace(' ', 'T'))
              return compDate.getTime() <= d.getTime()
            }
            return true
          }
          return d.getTime() >= nowTime
        } catch {
          return true
        }
      }).length

      // Adiadas: tarefas que foram adiadas (flag is_postponed ou postpone_count > 0)
      const adiadas = userKanbanTasks.filter(
        (t) => !!t.is_postponed || (typeof t.postpone_count === 'number' && t.postpone_count > 0),
      )
      const adiadasCount = adiadas.length
      const ultimosMotivosAdiamento = adiadas
        .filter((t) => !!t.postpone_reason)
        .map((t) => ({ taskTitle: t.title, reason: t.postpone_reason }))

      // Com dependência
      const comDependenciaCount = userKanbanTasks.filter(
        (t) => !!t.has_dependency && t.dependency_status !== 'resolvido',
      ).length

      // Pendentes sem atraso (A Fazer no prazo)
      const aFazer = userKanbanTasks.filter((t) => {
        if (t.status !== 'A Fazer') return false
        if (!t.deadline) return true
        try {
          const clean = t.deadline.replace(' ', 'T')
          const d = new Date(clean)
          return !isNaN(d.getTime()) && d.getTime() >= nowTime
        } catch {
          return true
        }
      }).length

      // Pontuação por complexidade acumulada pelo colaborador
      const totalComplexityPoints = userKanbanTasks
        .filter((t) => t.status === 'Concluído' && typeof t.complexity_score === 'number')
        .reduce((sum, t) => sum + (t.complexity_score || 0), 0)

      // Contagem de tarefas suspeitas do colaborador
      const suspiciousCount = userKanbanTasks.filter(
        (t) =>
          t.is_suspicious === true ||
          (Array.isArray(t.suspicion_flags) && t.suspicion_flags.length > 0),
      ).length

      return {
        id: user.id,
        name: user.name.split(' ')[0] + ' ' + (user.name.split(' ')[1]?.[0] || '') + '.',
        fullName: user.name,
        sector: user.sector,
        concluidas,
        emAndamento,
        noPrazo,
        atrasadas,
        adiadasCount,
        ultimosMotivosAdiamento,
        comDependenciaCount,
        aFazer,
        total: concluidas + emAndamento + atrasadas + aFazer,
        totalComplexityPoints,
        suspiciousCount,
      }
    })
  }, [visibleUsers, visibleTasks, visibleChecklistItems])

  // 4. Gráfico 3: Pizza / Rosca de Compromissos da Agenda por Nível de Urgência
  const appointmentsUrgencyData = useMemo(() => {
    const countExtremamente = visibleAppointments.filter(
      (a) => a.urgency === 'Extremamente Urgente',
    ).length
    const countUrgente = visibleAppointments.filter((a) => a.urgency === 'Urgente').length
    const countPouco = visibleAppointments.filter((a) => a.urgency === 'Pouco Urgente').length

    const total = countExtremamente + countUrgente + countPouco

    return [
      {
        name: 'Extremamente Urgente',
        value: countExtremamente,
        color: '#e11d48', // Rose
        percentage: total > 0 ? Math.round((countExtremamente / total) * 100) : 0,
      },
      {
        name: 'Urgente',
        value: countUrgente,
        color: '#d97706', // Amber
        percentage: total > 0 ? Math.round((countUrgente / total) * 100) : 0,
      },
      {
        name: 'Pouco Urgente',
        value: countPouco,
        color: '#0284c7', // Sky
        percentage: total > 0 ? Math.round((countPouco / total) * 100) : 0,
      },
    ]
  }, [visibleAppointments])

  const totalAppointmentsCount = visibleAppointments.length

  return (
    <div className="space-y-6">
      {/* Top Header Banner */}
      <div className="bg-[#161922] rounded-xl border border-white/10 shadow-xs p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 text-xs font-bold uppercase rounded-md bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30">
                Módulo 4 • Analytics & Desempenho
              </span>
              <Badge
                variant="outline"
                className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-xs font-semibold gap-1"
              >
                <Activity className="w-3.5 h-3.5" />
                Tempo Real
              </Badge>
            </div>
            <h2 className="text-2xl font-black text-[#F8FAFC] tracking-tight flex items-center gap-2">
              <BarChart3 className="w-7 h-7 text-[#D4AF37]" />
              Dashboard de Produtividade
            </h2>
            <p className="text-xs sm:text-sm text-[#94A3B8]">
              Métricas consolidadas de tarefas concluídas, compromissos por urgência e taxa de
              entrega da equipe em <strong className="text-[#CBD5E1]">{currentMonthLabel}</strong>.
            </p>
          </div>

          {/* Filters: Month and Sector */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Month selector */}
            <div className="flex items-center gap-1.5 bg-[#0F111A] border border-white/10 rounded-xl px-2.5 py-1.5">
              <CalendarDays className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <Select value={selectedYearMonth} onValueChange={setSelectedYearMonth}>
                <SelectTrigger className="w-[160px] h-8 bg-transparent border-none text-xs font-bold text-[#CBD5E1] focus:ring-0 shadow-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#161922] border-white/10">
                  {monthOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Sector filter for Gestor */}
            {isGestor && (
              <div className="flex items-center gap-1.5 bg-[#0F111A] border border-white/10 rounded-xl px-2.5 py-1.5">
                <Filter className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <Select value={sectorFilter} onValueChange={setSectorFilter}>
                  <SelectTrigger className="w-[145px] h-8 bg-transparent border-none text-xs font-bold text-[#CBD5E1] focus:ring-0 shadow-none">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#161922] border-white/10">
                    <SelectItem value="all">Todos Setores</SelectItem>
                    {allSectors.map((s) => (
                      <SelectItem key={s.id} value={s.name}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Refresh Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={loadDashboardData}
              disabled={loading}
              className="h-10 px-3 border-white/10 text-[#94A3B8] hover:bg-[#1B1F2A] hover:text-[#F8FAFC]"
              title="Atualizar dados"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 4 & 5. CARDS DE INDICADORES PRINCIPAIS (KPIs)                  */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Taxa de Conclusão Geral da Equipe no Mês */}
        <Card className="border-white/10 bg-[#161922] shadow-xs overflow-hidden relative">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-[#D4AF37]/10 to-transparent rounded-bl-full pointer-events-none" />
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                Taxa de Conclusão Geral
              </span>
              <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] flex items-center justify-center shadow-xs">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-black text-[#F8FAFC] tracking-tight">
                  {taskTotals.taxaConclusao}%
                </span>
                <span className="text-xs text-[#94A3B8] font-medium">da equipe no mês</span>
              </div>
              <Progress value={taskTotals.taxaConclusao} className="h-2 bg-[#0F111A]" />
              <p className="text-[11px] text-[#64748B]">
                {taskTotals.totalConcluidas} de {taskTotals.totalGeral} tarefas finalizadas
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Total de Tarefas Concluídas */}
        <Card className="border-white/10 bg-[#161922] shadow-xs">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                Tarefas Concluídas
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shadow-xs">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-3xl font-black text-emerald-400 tracking-tight">
                {taskTotals.totalConcluidas}
              </div>
              <p className="text-[11px] text-[#94A3B8] flex items-center gap-1.5 pt-1 border-t border-white/5">
                <span className="font-semibold text-[#CBD5E1]">{taskTotals.kanbanDone}</span> do
                Kanban •{' '}
                <span className="font-semibold text-[#CBD5E1]">{taskTotals.checklistDone}</span> de
                Checklists
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Total de Tarefas em Andamento */}
        <Card className="border-white/10 bg-[#161922] shadow-xs">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-400">
                Em Andamento
              </span>
              <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center shadow-xs">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-3xl font-black text-indigo-400 tracking-tight">
                {taskTotals.totalEmAndamento}
              </div>
              <p className="text-[11px] text-[#94A3B8] flex items-center gap-1.5 pt-1 border-t border-white/5">
                <span>Demandas em execução no quadro</span>
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Card 4: Total de Tarefas Pendentes */}
        <Card className="border-white/10 bg-[#161922] shadow-xs">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Tarefas Pendentes
              </span>
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center shadow-xs">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-3xl font-black text-amber-400 tracking-tight">
                {taskTotals.totalPendentes}
              </div>
              <p className="text-[11px] text-[#94A3B8] flex items-center gap-1.5 pt-1 border-t border-white/5">
                <span className="font-semibold text-[#CBD5E1]">{taskTotals.kanbanPending}</span> A
                Fazer •{' '}
                <span className="font-semibold text-[#CBD5E1]">{taskTotals.checklistPending}</span>{' '}
                Checklist a realizar
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ============================================================== */}
      {/* GRÁFICOS PRINCIPAIS: PIZZA PRODUTIVIDADE + BARRAS POR COLAB     */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 1. Gráfico de Pizza: Produtividade por Colaborador */}
        <Card className="border-white/10 bg-[#161922] shadow-xs lg:col-span-6 flex flex-col">
          <CardHeader className="pb-3 border-b border-white/5">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <CardTitle className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
                  <PieChartIcon className="w-4 h-4 text-[#D4AF37]" />
                  Produtividade por Colaborador
                </CardTitle>
                <CardDescription className="text-xs text-[#94A3B8]">
                  Tarefas e checklists concluídos no mês por membro da equipe
                </CardDescription>
              </div>
              <Badge variant="outline" className="bg-[#1B1F2A] text-[#94A3B8] text-xs">
                {collaboratorPieData.reduce((acc, curr) => acc + curr.value, 0)} entregas
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-4 sm:p-6 flex-1 flex flex-col justify-between">
            {collaboratorPieData.length === 0 ||
            collaboratorPieData.every((item) => item.value === 0) ? (
              <div className="py-16 text-center text-[#64748B] space-y-2">
                <PieChartIcon className="w-10 h-10 mx-auto text-[#475569]" />
                <p className="text-xs font-medium">Nenhuma tarefa concluída no período.</p>
                <p className="text-[11px] text-[#64748B]">
                  Conclua itens no Kanban ou no Checklist para visualizar a divisão.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Gráfico Recharts Pizza */}
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Tooltip
                        formatter={(val: any, name: any) => [
                          `${val} concluídas`,
                          `Colaborador: ${name}`,
                        ]}
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          color: '#fff',
                          borderRadius: '8px',
                          fontSize: '12px',
                          border: 'none',
                        }}
                        itemStyle={{ color: '#fff' }}
                      />
                      <Pie
                        data={collaboratorPieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={85}
                        innerRadius={45}
                        paddingAngle={3}
                        label={({ name, percent }) =>
                          percent > 0.05
                            ? `${name.split(' ')[0]} (${(percent * 100).toFixed(0)}%)`
                            : ''
                        }
                        labelLine={true}
                      >
                        {collaboratorPieData.map((entry) => (
                          <Cell
                            key={`cell-${entry.id}`}
                            fill={entry.color}
                            stroke="#ffffff"
                            strokeWidth={2}
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Legenda com Nomes e Valores ao lado/abaixo */}
                <div className="pt-3 border-t border-white/5">
                  <h5 className="text-xs font-bold text-[#CBD5E1] mb-2 uppercase tracking-wider">
                    Detalhamento de Entregas por Colaborador
                  </h5>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {collaboratorPieData.map((entry) => {
                      const totalDone = collaboratorPieData.reduce((acc, c) => acc + c.value, 0)
                      const pct = totalDone > 0 ? Math.round((entry.value / totalDone) * 100) : 0

                      return (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between p-2 rounded-lg bg-[#0F111A] border border-white/5 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full shrink-0 shadow-xs"
                              style={{ backgroundColor: entry.color }}
                            />
                            <span
                              className="font-semibold text-[#E2E8F0] truncate"
                              title={entry.name}
                            >
                              {entry.name}
                            </span>
                            <span className="text-[10px] text-[#64748B]">({entry.sector})</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 pl-2">
                            <span className="font-bold text-[#F8FAFC]">{entry.value}</span>
                            <span className="text-[10px] text-[#94A3B8] font-medium">({pct}%)</span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 2. Gráfico de Barras: Comparando Concluídas, Em Andamento e Atrasadas */}
        <Card className="border-white/10 bg-[#161922] shadow-xs lg:col-span-6 flex flex-col">
          <CardHeader className="pb-3 border-b border-white/5">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <CardTitle className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#D4AF37]" />
                  Status de Tarefas por Colaborador
                </CardTitle>
                <CardDescription className="text-xs text-[#94A3B8]">
                  Comparativo de Concluídas, Em Andamento e Atrasadas
                </CardDescription>
              </div>
              <Badge
                variant="outline"
                className="bg-[#D4AF37]/10 text-[#D4AF37] text-xs font-semibold"
              >
                {visibleUsers.length} colaboradores
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-4 sm:p-6 flex-1 flex flex-col justify-between">
            {collaboratorBarData.length === 0 ? (
              <div className="py-16 text-center text-[#64748B] space-y-2">
                <BarChart3 className="w-10 h-10 mx-auto text-[#475569]" />
                <p className="text-xs font-medium">Nenhum dado disponível para exibição.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={collaboratorBarData}
                      margin={{ top: 10, right: 10, left: -20, bottom: 25 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#222736" />
                      <XAxis
                        dataKey="name"
                        stroke="#64748b"
                        fontSize={11}
                        tickLine={false}
                        interval={0}
                        angle={-15}
                        textAnchor="end"
                      />
                      <YAxis
                        stroke="#64748b"
                        fontSize={11}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          color: '#fff',
                          borderRadius: '8px',
                          fontSize: '12px',
                          border: 'none',
                        }}
                        itemStyle={{ color: '#fff' }}
                        formatter={(value: any, name: any) => {
                          const labels: Record<string, string> = {
                            concluidas: 'Concluídas',
                            emAndamento: 'Em Andamento',
                            atrasadas: 'Atrasadas',
                          }
                          return [`${value} tarefas`, labels[name] || name]
                        }}
                        labelFormatter={(label, payload) => {
                          if (payload && payload[0]?.payload?.fullName) {
                            return `${payload[0].payload.fullName} (${payload[0].payload.sector})`
                          }
                          return label
                        }}
                      />
                      <Legend
                        verticalAlign="top"
                        align="right"
                        wrapperStyle={{ paddingBottom: '10px', fontSize: '11px' }}
                        formatter={(val) => {
                          if (val === 'concluidas')
                            return (
                              <span className="text-emerald-400 font-semibold">Concluídas</span>
                            )
                          if (val === 'emAndamento')
                            return (
                              <span className="text-indigo-400 font-semibold">Em Andamento</span>
                            )
                          if (val === 'atrasadas')
                            return <span className="text-rose-400 font-semibold">Atrasadas</span>
                          return val
                        }}
                      />
                      <Bar
                        dataKey="concluidas"
                        name="concluidas"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="emAndamento"
                        name="emAndamento"
                        fill="#6366f1"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="atrasadas"
                        name="atrasadas"
                        fill="#ef4444"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Sub-tabela com os números consolidados */}
                <div className="pt-2 border-t border-white/5">
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      <span className="block font-bold text-emerald-400 text-sm">
                        {collaboratorBarData.reduce((acc, c) => acc + c.concluidas, 0)}
                      </span>
                      <span className="text-[11px] text-emerald-400/80">Total Concluídas</span>
                    </div>
                    <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                      <span className="block font-bold text-indigo-400 text-sm">
                        {collaboratorBarData.reduce((acc, c) => acc + c.emAndamento, 0)}
                      </span>
                      <span className="text-[11px] text-indigo-400/80">Total Em Andamento</span>
                    </div>
                    <div className="p-2 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
                      <span className="block font-bold text-rose-400 text-sm">
                        {collaboratorBarData.reduce((acc, c) => acc + c.atrasadas, 0)}
                      </span>
                      <span className="text-[11px] text-rose-400/80">Total Atrasadas</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ============================================================== */}
      {/* 3. GRÁFICO DE ROSCA: COMPROMISSOS DA AGENDA POR URGÊNCIA       */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Rosca / Donut de Urgência */}
        <Card className="border-white/10 bg-[#161922] shadow-xs lg:col-span-5 flex flex-col">
          <CardHeader className="pb-3 border-b border-white/5">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <CardTitle className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-sky-400" />
                  Compromissos por Nível de Urgência
                </CardTitle>
                <CardDescription className="text-xs text-[#94A3B8]">
                  Distribuição da agenda e prazos críticos
                </CardDescription>
              </div>
              <Badge variant="outline" className="bg-[#1B1F2A] text-[#94A3B8] text-xs">
                {totalAppointmentsCount} no total
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-4 sm:p-6 flex-1 flex flex-col justify-between">
            {totalAppointmentsCount === 0 ? (
              <div className="py-14 text-center text-[#64748B] space-y-2">
                <Calendar className="w-10 h-10 mx-auto text-[#475569]" />
                <p className="text-xs font-medium">Nenhum compromisso cadastrado no setor.</p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="h-56 w-full relative">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Tooltip
                        formatter={(val: any, name: any) => [
                          `${val} compromissos`,
                          `Urgência: ${name}`,
                        ]}
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          color: '#fff',
                          borderRadius: '8px',
                          fontSize: '12px',
                          border: 'none',
                        }}
                        itemStyle={{ color: '#fff' }}
                      />
                      <Pie
                        data={appointmentsUrgencyData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={85}
                        paddingAngle={4}
                      >
                        {appointmentsUrgencyData.map((entry) => (
                          <Cell
                            key={`cell-${entry.name}`}
                            fill={entry.color}
                            stroke="#ffffff"
                            strokeWidth={2}
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>

                  {/* Centro da Rosca com o Total */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-2xl font-black text-[#F8FAFC] leading-none">
                      {totalAppointmentsCount}
                    </span>
                    <span className="text-[10px] text-[#94A3B8] uppercase tracking-wider font-semibold mt-0.5">
                      Compromissos
                    </span>
                  </div>
                </div>

                {/* Badges explicativos dos 3 níveis de urgência */}
                <div className="space-y-2 pt-2 border-t border-white/5">
                  {appointmentsUrgencyData.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-[#0F111A] border border-white/5 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full shrink-0 shadow-xs"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-bold text-[#F8FAFC]">{item.name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-[#F8FAFC] text-sm">{item.value}</span>
                        <span className="text-[11px] text-[#94A3B8] font-medium">
                          ({item.percentage}%)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Lista detalhada de compromissos prioritários */}
        <Card className="border-white/10 bg-[#161922] shadow-xs lg:col-span-7 flex flex-col">
          <CardHeader className="pb-3 border-b border-white/5">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <CardTitle className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
                  <Flame className="w-4 h-4 text-rose-400" />
                  Compromissos Mais Urgentes da Equipe
                </CardTitle>
                <CardDescription className="text-xs text-[#94A3B8]">
                  Itens marcados como "Extremamente Urgente" e "Urgente"
                </CardDescription>
              </div>
              <Badge
                variant="outline"
                className="bg-rose-500/10 text-rose-400 border-rose-500/20 text-xs font-semibold"
              >
                {
                  visibleAppointments.filter(
                    (a) => a.urgency === 'Extremamente Urgente' || a.urgency === 'Urgente',
                  ).length
                }{' '}
                prioritários
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-4 sm:p-6 flex-1 overflow-y-auto max-h-[380px] space-y-3">
            {visibleAppointments
              .filter((a) => a.urgency === 'Extremamente Urgente' || a.urgency === 'Urgente')
              .sort((a, b) => {
                if (a.urgency === 'Extremamente Urgente' && b.urgency !== 'Extremamente Urgente')
                  return -1
                if (a.urgency !== 'Extremamente Urgente' && b.urgency === 'Extremamente Urgente')
                  return 1
                return a.date.localeCompare(b.date)
              })
              .map((app) => {
                const cfg = URGENCY_CONFIG[app.urgency]
                const Icon = cfg.icon
                const assigneeUser = allUsers.find((u) => u.id === app.assignee)

                return (
                  <div
                    key={app.id}
                    className="p-3.5 rounded-xl border border-white/10 hover:border-[#D4AF37]/40 hover:bg-[#1B1F2A]/60 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0F111A]"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-bold ${cfg.badgeClass} gap-1`}
                        >
                          <Icon className="w-3 h-3" />
                          {app.urgency}
                        </Badge>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#1B1F2A] text-[#94A3B8]">
                          {app.sector}
                        </span>
                        <h4 className="text-xs font-bold text-[#F8FAFC] truncate">{app.title}</h4>
                      </div>
                      {app.description && (
                        <p className="text-[11px] text-[#94A3B8] line-clamp-1">{app.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0 text-xs text-[#94A3B8] justify-between sm:justify-end border-t sm:border-t-0 pt-2 sm:pt-0 border-white/5">
                      <div className="flex items-center gap-1.5 font-medium">
                        <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
                        <span>{app.date.substring(0, 10)}</span>
                        <span>às {app.time}</span>
                      </div>

                      {assigneeUser && (
                        <div className="flex items-center gap-1.5 pl-2 border-l border-white/10">
                          <UserAvatar
                            user={assigneeUser}
                            name={assigneeUser.name}
                            className="w-5 h-5"
                            fallbackClassName="text-[8px] font-bold"
                          />
                          <span className="text-[11px] font-semibold text-[#CBD5E1]">
                            {assigneeUser.name.split(' ')[0]}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}

            {visibleAppointments.filter(
              (a) => a.urgency === 'Extremamente Urgente' || a.urgency === 'Urgente',
            ).length === 0 && (
              <div className="py-12 text-center text-[#64748B] space-y-2">
                <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
                <p className="text-xs font-medium text-[#94A3B8]">
                  Nenhum compromisso urgente pendente no momento.
                </p>
                <p className="text-[11px] text-[#64748B]">Tudo sob controle na equipe!</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ============================================================== */}
      {/* PAINEL DE DESEMPENHO INDIVIDUAL DETALHADO POR COLABORADOR       */}
      {/* ============================================================== */}
      <Card className="border-white/10 bg-[#161922] shadow-xs overflow-hidden">
        <CardHeader className="bg-[#1B1F2A]/60 border-b border-white/10 p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[#D4AF37]" />
              <CardTitle className="text-base font-bold text-[#F8FAFC]">
                Resumo Individual de Produtividade
              </CardTitle>
            </div>
            <p className="text-xs text-[#94A3B8]">
              Taxa de conclusão e volume de entregas por membro ativo
            </p>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6">
          {collaboratorBarData.length === 0 ? (
            <div className="py-12 text-center text-[#64748B] space-y-2">
              <Users className="w-8 h-8 mx-auto text-[#475569]" />
              <p className="text-sm font-semibold text-[#CBD5E1]">
                Nenhum operador com tarefas ou rotinas no período.
              </p>
              <p className="text-xs text-[#64748B]">
                Cadastre operadores e atribua tarefas no Kanban ou no Checklist para acompanhar a
                produtividade individual.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {collaboratorBarData.map((collab) => {
                const userObj = visibleUsers.find((u) => u.id === collab.id)
                const userRate =
                  collab.total > 0 ? Math.round((collab.concluidas / collab.total) * 100) : 0

                return (
                  <div
                    key={collab.id}
                    className="p-4 rounded-xl border border-white/10 bg-[#0F111A] hover:bg-[#1B1F2A]/60 hover:border-[#D4AF37]/40 transition-all space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        user={userObj}
                        name={collab.fullName}
                        className="w-10 h-10 ring-2 ring-white/10 shadow-xs"
                        fallbackClassName="text-xs font-bold"
                      />
                      <div className="min-w-0 flex-1">
                        <h5 className="text-xs font-bold text-[#F8FAFC] truncate">
                          {collab.fullName}
                        </h5>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            className={`text-[10px] font-medium px-1.5 py-0.2 rounded border ${getSectorColor(
                              collab.sector || '',
                            )}`}
                          >
                            {collab.sector}
                          </span>
                          <span className="text-[10px] text-[#64748B] capitalize">
                            {userObj?.role || 'Colaborador'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Indicadores do colaborador */}
                    <div className="space-y-2 pt-2 border-t border-white/5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#94A3B8]">Concluídas no mês:</span>
                        <span className="font-bold text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {collab.concluidas} tarefas
                        </span>
                      </div>

                      {/* Pontuação por Complexidade das Tarefas */}
                      <div className="flex items-center justify-between">
                        <span className="text-[#D4AF37] font-semibold flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-[#D4AF37]" />
                          Pontos por Complexidade:
                        </span>
                        <Badge
                          variant="outline"
                          className="bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/30 font-extrabold text-[11px]"
                        >
                          <Award className="w-3 h-3 mr-0.5 text-[#D4AF37]" />
                          {collab.totalComplexityPoints} pts
                        </Badge>
                      </div>

                      {/* Contadores: No Prazo, Atrasadas e Adiadas */}
                      <div className="grid grid-cols-3 gap-1.5 pt-1 text-center">
                        <div className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                          <span className="text-[10px] text-emerald-400 font-semibold block">
                            No Prazo
                          </span>
                          <span className="text-xs font-bold text-emerald-400">
                            {collab.noPrazo}
                          </span>
                        </div>

                        <div className="p-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20">
                          <span className="text-[10px] text-rose-400 font-semibold block">
                            Atrasadas
                          </span>
                          <span className="text-xs font-bold text-rose-400">
                            {collab.atrasadas}
                          </span>
                        </div>

                        <div className="p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
                          <span className="text-[10px] text-amber-400 font-semibold block">
                            Adiada
                          </span>
                          <span className="text-xs font-bold text-amber-400">
                            {collab.adiadasCount}
                          </span>
                        </div>
                      </div>

                      {/* Motivos de adiamentos recentes visíveis no painel do gestor */}
                      {collab.adiadasCount > 0 && collab.ultimosMotivosAdiamento.length > 0 && (
                        <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 space-y-1">
                          <span className="text-[10px] font-bold text-amber-400 flex items-center gap-1">
                            <RotateCcw className="w-3 h-3 text-amber-400" />
                            Último motivo de adiamento:
                          </span>
                          <p className="text-[11px] text-amber-400/90 italic line-clamp-2">
                            "{collab.ultimosMotivosAdiamento[0].reason}"
                          </p>
                        </div>
                      )}

                      {/* Indicador de Suspeitas Anti-inchaço */}
                      {collab.suspiciousCount > 0 && (
                        <div className="flex items-center justify-between bg-purple-500/10 p-1.5 rounded-lg border border-purple-500/20 text-purple-400">
                          <span className="font-semibold flex items-center gap-1 text-[11px]">
                            <ShieldAlert className="w-3 h-3 text-purple-400" />
                            Sinalizadas para auditoria:
                          </span>
                          <Badge
                            variant="outline"
                            className="bg-purple-500/10 text-purple-400 border-purple-500/30 font-bold text-[10px]"
                          >
                            {collab.suspiciousCount}
                          </Badge>
                        </div>
                      )}

                      <div className="flex items-center justify-between">
                        <span className="text-[#94A3B8]">Em andamento:</span>
                        <span className="font-semibold text-indigo-400">{collab.emAndamento}</span>
                      </div>

                      <div className="pt-1">
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="text-[#94A3B8]">Taxa de Conclusão:</span>
                          <span className="font-bold text-[#F8FAFC]">{userRate}%</span>
                        </div>
                        <Progress value={userRate} className="h-2 bg-[#1B1F2A]" />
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
