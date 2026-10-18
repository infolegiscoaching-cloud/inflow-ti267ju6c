import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  FileText,
  BarChart3,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Users,
  Building2,
  Activity,
  MessageSquare,
  ShieldAlert,
  Flame,
  ArrowUpRight,
  TrendingUp,
  Download,
  Filter,
  RefreshCw,
  FolderLock,
  Layers,
  Sparkles,
  PhoneCall,
  CalendarDays,
  CheckSquare,
  Award,
} from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from 'recharts'
import { useAuth } from '@/context/AuthContext'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { UserAvatar } from '@/components/UserAvatar'
import { getSectorColor } from '@/lib/formatters'
import type { TaskRecord, AppointmentRecord, UserRecord, SectorRecord } from '@/types'
import { format, subDays, startOfMonth, endOfMonth, isAfter, isBefore, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'

// Paleta Inflow para gráficos no tema escuro
const CHART_COLORS = [
  '#6366f1', // Indigo
  '#0ea5e9', // Sky
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#8b5cf6', // Violet
  '#14b8a6', // Teal
  '#f97316', // Orange
]

type PeriodFilterType = '7d' | '30d' | 'this_month' | 'custom'

interface SystemActivities {
  chatMessagesCount: number
  radarAlertsCount: number
  pendingTasksAnalyzed: number
  pendingTasksApproved: number
  pendingTasksRejected: number
  checklistsCompleted: number
  whatsappMessagesCount: number
  leadsCount: number
}

export const ReportsView: React.FC = () => {
  const { currentUser, allUsers, allSectors, getUserSectors } = useAuth()
  const isGestor = currentUser?.role === 'gestor'

  // Period filter
  const [period, setPeriod] = useState<PeriodFilterType>('30d')
  const [customStartDate, setCustomStartDate] = useState<string>(
    format(subDays(new Date(), 30), 'yyyy-MM-dd'),
  )
  const [customEndDate, setCustomEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'))

  // Sector filter
  const [selectedSector, setSelectedSector] = useState<string>('all')

  // Raw data from PocketBase
  const [tasks, setTasks] = useState<TaskRecord[]>([])
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([])
  const [activities, setActivities] = useState<SystemActivities>({
    chatMessagesCount: 0,
    radarAlertsCount: 0,
    pendingTasksAnalyzed: 0,
    pendingTasksApproved: 0,
    pendingTasksRejected: 0,
    checklistsCompleted: 0,
    whatsappMessagesCount: 0,
    leadsCount: 0,
  })
  const [loading, setLoading] = useState<boolean>(true)

  // Calculate boundary dates based on selected period
  const { startDate, endDate, dateFilterStr } = useMemo(() => {
    const now = new Date()
    let start: Date
    let end: Date = now

    if (period === '7d') {
      start = subDays(now, 7)
    } else if (period === '30d') {
      start = subDays(now, 30)
    } else if (period === 'this_month') {
      start = startOfMonth(now)
      end = endOfMonth(now)
    } else {
      start = customStartDate ? parseISO(customStartDate) : subDays(now, 30)
      end = customEndDate ? parseISO(customEndDate + 'T23:59:59') : now
    }

    const startISO = start.toISOString().replace('T', ' ').substring(0, 19)
    const endISO = end.toISOString().replace('T', ' ').substring(0, 19)

    return {
      startDate: start,
      endDate: end,
      dateFilterStr: `created >= "${startISO}" && created <= "${endISO}"`,
      startISO,
      endISO,
    }
  }, [period, customStartDate, customEndDate])

  // Fetch metrics from PocketBase filtered by period to avoid loading entire tables
  const loadReportsData = useCallback(async () => {
    setLoading(true)
    try {
      // 1. Tasks in period
      const tasksPromise = pb.collection('tasks').getFullList<TaskRecord>({
        filter: dateFilterStr,
        sort: '-created',
        expand: 'assignee',
      })

      // 2. Appointments in period
      const apptsPromise = pb.collection('appointments').getFullList<AppointmentRecord>({
        filter: dateFilterStr,
        sort: '-created',
        expand: 'assignee,created_by',
      })

      // 3. System activity counts in period (filtered by date)
      const chatPromise = pb.collection('chat_messages').getList(1, 1, {
        filter: dateFilterStr,
      })

      const radarPromise = pb.collection('task_radar_alerts').getList(1, 1, {
        filter: dateFilterStr,
      })

      const pendingApprovedPromise = pb.collection('pending_tasks').getList(1, 1, {
        filter: `${dateFilterStr} && status = "aprovada"`,
      })

      const pendingRejectedPromise = pb.collection('pending_tasks').getList(1, 1, {
        filter: `${dateFilterStr} && status = "reprovada"`,
      })

      const pendingAllPromise = pb.collection('pending_tasks').getList(1, 1, {
        filter: dateFilterStr,
      })

      const checklistsPromise = pb.collection('monthly_checklists').getList(1, 1, {
        filter: `${dateFilterStr} && status = "Concluído"`,
      })

      const waMessagesPromise = pb.collection('whatsapp_messages').getList(1, 1, {
        filter: dateFilterStr,
      })

      const leadsPromise = pb.collection('leads').getList(1, 1, {
        filter: dateFilterStr,
      })

      const [
        loadedTasks,
        loadedAppts,
        chatRes,
        radarRes,
        pendingApprovedRes,
        pendingRejectedRes,
        pendingAllRes,
        checklistsRes,
        waRes,
        leadsRes,
      ] = await Promise.all([
        tasksPromise,
        apptsPromise,
        chatPromise.catch(() => ({ totalItems: 0 })),
        radarPromise.catch(() => ({ totalItems: 0 })),
        pendingApprovedPromise.catch(() => ({ totalItems: 0 })),
        pendingRejectedPromise.catch(() => ({ totalItems: 0 })),
        pendingAllPromise.catch(() => ({ totalItems: 0 })),
        checklistsPromise.catch(() => ({ totalItems: 0 })),
        waMessagesPromise.catch(() => ({ totalItems: 0 })),
        leadsPromise.catch(() => ({ totalItems: 0 })),
      ])

      setTasks(loadedTasks)
      setAppointments(loadedAppts)
      setActivities({
        chatMessagesCount: chatRes.totalItems,
        radarAlertsCount: radarRes.totalItems,
        pendingTasksAnalyzed: pendingAllRes.totalItems,
        pendingTasksApproved: pendingApprovedRes.totalItems,
        pendingTasksRejected: pendingRejectedRes.totalItems,
        checklistsCompleted: checklistsRes.totalItems,
        whatsappMessagesCount: waRes.totalItems,
        leadsCount: leadsRes.totalItems,
      })
    } catch (err) {
      console.error('Erro ao carregar dados do relatório:', err)
    } finally {
      setLoading(false)
    }
  }, [dateFilterStr])

  useEffect(() => {
    loadReportsData()
  }, [loadReportsData])

  // Filter tasks & appointments by sector if selected
  const filteredTasks = useMemo(() => {
    if (selectedSector === 'all') return tasks
    return tasks.filter((t) => t.sector === selectedSector)
  }, [tasks, selectedSector])

  const filteredAppointments = useMemo(() => {
    if (selectedSector === 'all') return appointments
    return appointments.filter((a) => a.sector === selectedSector)
  }, [appointments, selectedSector])

  // Users relevant to the selected sector
  const relevantUsers = useMemo(() => {
    if (selectedSector === 'all') return allUsers
    const selNorm = selectedSector.trim().toLowerCase()
    return allUsers.filter((u) => {
      const uSectors = getUserSectors(u).map((s) => s.trim().toLowerCase())
      return uSectors.includes(selNorm) || (u.sector || '').trim().toLowerCase() === selNorm
    })
  }, [allUsers, selectedSector, getUserSectors])

  // ==========================================
  // 1. MÉTRICAS POR USUÁRIO
  // - tarefas criadas/atribuídas, concluídas, em atraso, tempo médio de conclusão
  // ==========================================
  const userMetrics = useMemo(() => {
    const nowIso = new Date().toISOString()
    const todayStr = nowIso.substring(0, 10)

    return relevantUsers
      .map((user) => {
        const userTasks = filteredTasks.filter((t) => t.assignee === user.id)
        const criadas = userTasks.length
        const concluidasTasks = userTasks.filter((t) => t.status === 'Concluído')
        const concluidas = concluidasTasks.length

        // Em atraso: não concluída e deadline < hoje
        const emAtraso = userTasks.filter((t) => {
          if (t.status === 'Concluído') return false
          if (!t.deadline) return false
          const d = t.deadline.substring(0, 10)
          return d < todayStr
        }).length

        // Tempo médio de conclusão (em horas ou dias entre created e updated)
        let totalHours = 0
        let concludedWithDates = 0
        concluidasTasks.forEach((t) => {
          if (t.created && t.updated) {
            const startMs = new Date(t.created).getTime()
            const endMs = new Date(t.updated).getTime()
            const diffHours = (endMs - startMs) / (1000 * 60 * 60)
            if (diffHours >= 0) {
              totalHours += diffHours
              concludedWithDates += 1
            }
          }
        })

        const avgHours = concludedWithDates > 0 ? totalHours / concludedWithDates : 0
        const tempoMedioTexto =
          concludedWithDates === 0
            ? '—'
            : avgHours < 24
              ? `${Math.round(avgHours)}h`
              : `${(avgHours / 24).toFixed(1)} dias`

        const taxaConclusao = criadas > 0 ? Math.round((concluidas / criadas) * 100) : 0

        // Pontuação total por complexidade e contagem de tarefas suspeitas do colaborador
        const pontosComplexidade = concluidasTasks
          .filter((t) => typeof t.complexity_score === 'number')
          .reduce((sum, t) => sum + (t.complexity_score || 0), 0)

        const tarefasSuspeitas = userTasks.filter((t) => t.is_suspicious === true).length

        return {
          userId: user.id,
          userName: user.name,
          userSector: user.sector || 'Geral',
          userRole: user.role,
          userAvatar: user.avatar,
          criadas,
          concluidas,
          emAtraso,
          avgHours: Math.round(avgHours * 10) / 10,
          tempoMedioTexto,
          taxaConclusao,
          pontosComplexidade,
          tarefasSuspeitas,
        }
      })
      .sort((a, b) => b.criadas - a.criadas)
  }, [relevantUsers, filteredTasks])

  // ==========================================
  // 2. MÉTRICAS POR SETOR (AGREGADAS)
  // ==========================================
  const sectorMetrics = useMemo(() => {
    const todayStr = new Date().toISOString().substring(0, 10)

    // Agrupar por setor presente nas tarefas ou em allSectors
    const sectorNames = Array.from(
      new Set([
        ...allSectors.map((s) => s.name),
        ...filteredTasks.map((t) => t.sector).filter(Boolean),
      ]),
    ).filter(Boolean)

    return sectorNames
      .map((sectorName) => {
        const sectorTasks = filteredTasks.filter((t) => t.sector === sectorName)
        const criadas = sectorTasks.length
        const concluidasTasks = sectorTasks.filter((t) => t.status === 'Concluído')
        const concluidas = concluidasTasks.length

        const emAtraso = sectorTasks.filter((t) => {
          if (t.status === 'Concluído') return false
          if (!t.deadline) return false
          return t.deadline.substring(0, 10) < todayStr
        }).length

        let totalHours = 0
        let countConcluded = 0
        concluidasTasks.forEach((t) => {
          if (t.created && t.updated) {
            const diffHours =
              (new Date(t.updated).getTime() - new Date(t.created).getTime()) / (1000 * 60 * 60)
            if (diffHours >= 0) {
              totalHours += diffHours
              countConcluded += 1
            }
          }
        })

        const avgHours = countConcluded > 0 ? totalHours / countConcluded : 0
        const tempoMedioTexto =
          countConcluded === 0
            ? '—'
            : avgHours < 24
              ? `${Math.round(avgHours)}h`
              : `${(avgHours / 24).toFixed(1)} dias`

        const taxaConclusao = criadas > 0 ? Math.round((concluidas / criadas) * 100) : 0

        // Membros no setor
        const secNorm = sectorName.trim().toLowerCase()
        const membrosCount = allUsers.filter((u) => {
          const uSectors = getUserSectors(u).map((s) => s.trim().toLowerCase())
          return uSectors.includes(secNorm) || (u.sector || '').trim().toLowerCase() === secNorm
        }).length

        return {
          sectorName,
          membrosCount,
          criadas,
          concluidas,
          emAtraso,
          avgHours: Math.round(avgHours * 10) / 10,
          tempoMedioTexto,
          taxaConclusao,
        }
      })
      .sort((a, b) => b.criadas - a.criadas)
  }, [allSectors, filteredTasks, allUsers])

  // ==========================================
  // 3. COMPROMISSOS: CUMPRIDOS (Finalizado) vs. ADIADOS (Adiado) vs. PENDENTES
  // ==========================================
  const appointmentMetrics = useMemo(() => {
    const finalizados = filteredAppointments.filter((a) => a.status === 'Finalizado').length
    const adiados = filteredAppointments.filter((a) => a.status === 'Adiado').length
    const pendentes = filteredAppointments.filter(
      (a) => a.status === 'Pendente' || !a.status,
    ).length
    const total = filteredAppointments.length

    const taxaCumprimento =
      total > 0 ? Math.round((finalizados / (finalizados + adiados || total)) * 100) : 0

    return {
      total,
      finalizados,
      adiados,
      pendentes,
      taxaCumprimento,
      chartData: [
        { name: 'Cumpridos / Finalizados', value: finalizados, color: '#10b981' },
        { name: 'Adiados', value: adiados, color: '#f59e0b' },
        { name: 'Pendentes no Período', value: pendentes, color: '#6366f1' },
      ],
    }
  }, [filteredAppointments])

  // ==========================================
  // 4. TOTALIZADORES GERAIS
  // ==========================================
  const summaryTotals = useMemo(() => {
    const totalTarefas = filteredTasks.length
    const totalConcluidas = filteredTasks.filter((t) => t.status === 'Concluído').length
    const totalEmAtraso = filteredTasks.filter((t) => {
      if (t.status === 'Concluído') return false
      if (!t.deadline) return false
      return t.deadline.substring(0, 10) < new Date().toISOString().substring(0, 10)
    }).length
    const taxaGlobal = totalTarefas > 0 ? Math.round((totalConcluidas / totalTarefas) * 100) : 0

    return {
      totalTarefas,
      totalConcluidas,
      totalEmAtraso,
      taxaGlobal,
    }
  }, [filteredTasks])

  // Exportar dados como CSV
  const handleExportCSV = () => {
    const rows = [
      [
        'Tipo',
        'Nome/Setor',
        'Criadas',
        'Concluidas',
        'Em Atraso',
        'Tempo Medio',
        'Taxa Conclusao (%)',
      ],
    ]

    userMetrics.forEach((u) => {
      rows.push([
        'Usuario',
        u.userName,
        String(u.criadas),
        String(u.concluidas),
        String(u.emAtraso),
        u.tempoMedioTexto,
        `${u.taxaConclusao}%`,
      ])
    })

    sectorMetrics.forEach((s) => {
      rows.push([
        'Setor',
        s.sectorName,
        String(s.criadas),
        String(s.concluidas),
        String(s.emAtraso),
        s.tempoMedioTexto,
        `${s.taxaConclusao}%`,
      ])
    })

    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(';')).join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute(
      'download',
      `relatorio_inflow_${period}_${format(new Date(), 'yyyy-MM-dd')}.csv`,
    )
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // Se o usuário não for gestor, bloquear acesso
  if (!isGestor) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto mt-12 text-slate-200">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
          <FolderLock className="w-7 h-7" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-white">Acesso Exclusivo para Gestores</h3>
          <p className="text-xs text-slate-400 mt-1">
            A aba de Relatórios e Inteligência Gerencial está disponível apenas para usuários com
            perfil Gestor.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl relative overflow-hidden">
        {/* Glow effect */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Painel do Gestor • Relatórios
              </span>
              <Badge
                variant="outline"
                className="bg-emerald-500/10 text-emerald-300 border-emerald-500/30 text-xs font-semibold gap-1"
              >
                <Activity className="w-3.5 h-3.5" />
                Dados em Tempo Real
              </Badge>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-2.5">
              <FileText className="w-7 h-7 text-indigo-400" />
              Relatórios de Gestão & Produtividade
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
              Visão consolidada de tarefas, tempo de conclusão, compromissos cumpridos e atividade
              de todo o sistema Inflow alimentada diretamente pelo banco de dados.
            </p>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={loadReportsData}
              disabled={loading}
              className="bg-slate-800/80 hover:bg-slate-800 text-slate-200 border-slate-700 text-xs font-semibold"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              className="bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border-indigo-500/30 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Exportar CSV
            </Button>
          </div>
        </div>

        {/* Filters Bar: Period & Sector */}
        <div className="mt-5 pt-4 border-t border-slate-800 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
            <Filter className="w-4 h-4 text-indigo-400" />
            <span>Filtros:</span>
          </div>

          {/* Period Selector */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setPeriod('7d')}
              className={`px-3 py-1 text-xs rounded-lg font-medium transition-colors ${
                period === '7d'
                  ? 'bg-indigo-600 text-white font-bold shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              7 dias
            </button>
            <button
              type="button"
              onClick={() => setPeriod('30d')}
              className={`px-3 py-1 text-xs rounded-lg font-medium transition-colors ${
                period === '30d'
                  ? 'bg-indigo-600 text-white font-bold shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              30 dias
            </button>
            <button
              type="button"
              onClick={() => setPeriod('this_month')}
              className={`px-3 py-1 text-xs rounded-lg font-medium transition-colors ${
                period === 'this_month'
                  ? 'bg-indigo-600 text-white font-bold shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Mês Atual
            </button>
            <button
              type="button"
              onClick={() => setPeriod('custom')}
              className={`px-3 py-1 text-xs rounded-lg font-medium transition-colors ${
                period === 'custom'
                  ? 'bg-indigo-600 text-white font-bold shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Personalizado
            </button>
          </div>

          {/* Custom Date Inputs */}
          {period === 'custom' && (
            <div className="flex items-center gap-2 bg-slate-950 px-2.5 py-1 rounded-xl border border-slate-800">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="bg-transparent text-xs text-white border-none focus:outline-hidden"
              />
              <span className="text-xs text-slate-500">até</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="bg-transparent text-xs text-white border-none focus:outline-hidden"
              />
            </div>
          )}

          {/* Sector Selector */}
          <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1 rounded-xl border border-slate-800">
            <Building2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <Select value={selectedSector} onValueChange={setSelectedSector}>
              <SelectTrigger className="w-[150px] h-7 bg-transparent border-none text-xs font-semibold text-white focus:ring-0 shadow-none p-0">
                <SelectValue placeholder="Todos os Setores" />
              </SelectTrigger>
              <SelectContent className="bg-slate-900 border-slate-800 text-slate-200">
                <SelectItem value="all">Todos os Setores</SelectItem>
                {allSectors.map((sec) => (
                  <SelectItem key={sec.id} value={sec.name}>
                    {sec.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="text-[11px] text-slate-400 ml-auto hidden sm:block">
            Período: <strong className="text-slate-200">{format(startDate, 'dd/MM/yyyy')}</strong> a{' '}
            <strong className="text-slate-200">{format(endDate, 'dd/MM/yyyy')}</strong>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Tarefas */}
        <Card className="bg-slate-900 border-slate-800 text-white shadow-lg">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                  Tarefas Criadas
                </p>
                <h3 className="text-2xl font-black text-white mt-1">
                  {summaryTotals.totalTarefas}
                </h3>
              </div>
              <div className="w-11 h-11 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-1 text-[11px] text-slate-400">
              <span className="text-indigo-400 font-bold">
                {summaryTotals.totalConcluidas} concluídas
              </span>{' '}
              no período
            </div>
          </CardContent>
        </Card>

        {/* Taxa de Conclusão */}
        <Card className="bg-slate-900 border-slate-800 text-white shadow-lg">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                  Taxa de Conclusão
                </p>
                <h3 className="text-2xl font-black text-emerald-400 mt-1">
                  {summaryTotals.taxaGlobal}%
                </h3>
              </div>
              <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-1 text-[11px] text-slate-400">
              <span>Eficiência operacional média</span>
            </div>
          </CardContent>
        </Card>

        {/* Tarefas em Atraso */}
        <Card className="bg-slate-900 border-slate-800 text-white shadow-lg">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                  Tarefas em Atraso
                </p>
                <h3 className="text-2xl font-black text-rose-400 mt-1">
                  {summaryTotals.totalEmAtraso}
                </h3>
              </div>
              <div className="w-11 h-11 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-1 text-[11px] text-slate-400">
              <span
                className={
                  summaryTotals.totalEmAtraso > 0
                    ? 'text-rose-400 font-semibold'
                    : 'text-emerald-400'
                }
              >
                {summaryTotals.totalEmAtraso > 0 ? 'Atenção necessária' : 'Tudo dentro do prazo'}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Compromissos Cumpridos vs Adiados */}
        <Card className="bg-slate-900 border-slate-800 text-white shadow-lg">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                  Compromissos
                </p>
                <h3 className="text-2xl font-black text-sky-400 mt-1">
                  {appointmentMetrics.finalizados} / {appointmentMetrics.total}
                </h3>
              </div>
              <div className="w-11 h-11 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center">
                <CalendarDays className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
              <span>{appointmentMetrics.adiados} adiado(s)</span>
              <span className="text-emerald-400 font-semibold">
                {appointmentMetrics.taxaCumprimento}% cumpridos
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Gráficos Comparativos: Por Usuário e Por Setor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gráfico 1: Comparativo por Usuário */}
        <Card className="bg-slate-900 border-slate-800 text-white shadow-lg">
          <CardHeader className="pb-3 border-b border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-400" />
                  Comparativo de Tarefas por Usuário
                </CardTitle>
                <CardDescription className="text-xs text-slate-400">
                  Criadas, concluídas e em atraso por colaborador no período
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {userMetrics.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                Nenhum dado encontrado no período selecionado.
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={userMetrics.slice(0, 8).map((u) => ({
                      name: u.userName.split(' ')[0],
                      Criadas: u.criadas,
                      Concluídas: u.concluidas,
                      Atrasadas: u.emAtraso,
                    }))}
                    margin={{ top: 10, right: 10, left: -20, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} />
                    <YAxis stroke="#64748b" fontSize={11} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '0.75rem',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                    <Bar dataKey="Criadas" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Concluídas" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Atrasadas" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Gráfico 2: Comparativo por Setor */}
        <Card className="bg-slate-900 border-slate-800 text-white shadow-lg">
          <CardHeader className="pb-3 border-b border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-400" />
                  Comparativo de Demanda por Setor
                </CardTitle>
                <CardDescription className="text-xs text-slate-400">
                  Tarefas e taxa de entrega agregadas por departamento
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {sectorMetrics.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                Nenhum dado encontrado no período selecionado.
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={sectorMetrics.map((s) => ({
                      name: s.sectorName,
                      Criadas: s.criadas,
                      Concluídas: s.concluidas,
                      Atrasadas: s.emAtraso,
                    }))}
                    margin={{ top: 10, right: 10, left: -20, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} />
                    <YAxis stroke="#64748b" fontSize={11} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '0.75rem',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                    <Bar dataKey="Criadas" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Concluídas" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Atrasadas" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Seção 3: Compromissos Cumpridos vs Adiados & Atividades no Sistema */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Compromissos: Rosca de Status */}
        <Card className="bg-slate-900 border-slate-800 text-white shadow-lg">
          <CardHeader className="pb-2 border-b border-slate-800">
            <CardTitle className="text-base font-bold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-400" />
              Compromissos: Cumpridos vs. Adiados
            </CardTitle>
            <CardDescription className="text-xs text-slate-400">
              Cumprimento da agenda com base no status real
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {appointmentMetrics.total === 0 ? (
              <div className="h-56 flex flex-col items-center justify-center text-xs text-slate-500">
                <CalendarDays className="w-8 h-8 text-slate-700 mb-2" />
                Nenhum compromisso registrado no período.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={appointmentMetrics.chartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={70}
                        paddingAngle={4}
                      >
                        {appointmentMetrics.chartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#334155',
                          borderRadius: '0.75rem',
                          color: '#f8fafc',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/80 text-center">
                  <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                    <p className="text-[10px] text-emerald-400 uppercase font-semibold">
                      Cumpridos
                    </p>
                    <p className="text-lg font-bold text-emerald-300">
                      {appointmentMetrics.finalizados}
                    </p>
                  </div>
                  <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
                    <p className="text-[10px] text-amber-400 uppercase font-semibold">Adiados</p>
                    <p className="text-lg font-bold text-amber-300">{appointmentMetrics.adiados}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
                    <p className="text-[10px] text-indigo-400 uppercase font-semibold">Pendentes</p>
                    <p className="text-lg font-bold text-indigo-300">
                      {appointmentMetrics.pendentes}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Atividades no Sistema (Mensagens, Radar, Liberações, Checklists) */}
        <Card className="bg-slate-900 border-slate-800 text-white shadow-lg lg:col-span-2">
          <CardHeader className="pb-2 border-b border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-purple-400" />
                  Atividades Globais do Sistema no Período
                </CardTitle>
                <CardDescription className="text-xs text-slate-400">
                  Interações, moderação de duplicidade e rotinas executadas
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Mensagens de Chat */}
              <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-[11px] font-medium">Chat Interno</span>
                  <MessageSquare className="w-4 h-4 text-violet-400" />
                </div>
                <div className="text-2xl font-bold text-white">{activities.chatMessagesCount}</div>
                <p className="text-[10px] text-slate-500 mt-1">mensagens trocadas</p>
              </div>

              {/* Alertas do Radar */}
              <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-[11px] font-medium">Alertas do Radar</span>
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-2xl font-bold text-amber-300">
                  {activities.radarAlertsCount}
                </div>
                <p className="text-[10px] text-slate-500 mt-1">duplicidades retidas</p>
              </div>

              {/* Tarefas Aprovadas (Liberações) */}
              <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-[11px] font-medium">Liberações de Gestor</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-2xl font-bold text-emerald-300">
                  {activities.pendingTasksApproved}
                </div>
                <p className="text-[10px] text-slate-500 mt-1">tarefas liberadas</p>
              </div>

              {/* Tarefas Reprovadas */}
              <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-[11px] font-medium">Reprovações</span>
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                </div>
                <div className="text-2xl font-bold text-rose-300">
                  {activities.pendingTasksRejected}
                </div>
                <p className="text-[10px] text-slate-500 mt-1">duplicadas barradas</p>
              </div>
            </div>

            {/* Segunda linha de atividades */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
              {/* Checklists Mensais Concluídos */}
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                  <CheckSquare className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white">
                    {activities.checklistsCompleted} setores
                  </div>
                  <p className="text-[10px] text-slate-400 truncate">com checklists concluídos</p>
                </div>
              </div>

              {/* Mensagens WhatsApp */}
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-teal-500/10 border border-teal-500/20 text-teal-400 flex items-center justify-center shrink-0">
                  <PhoneCall className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white">
                    {activities.whatsappMessagesCount} atendimentos
                  </div>
                  <p className="text-[10px] text-slate-400 truncate">mensagens de canais</p>
                </div>
              </div>

              {/* Novos Leads */}
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white">{activities.leadsCount} leads</div>
                  <p className="text-[10px] text-slate-400 truncate">cadastrados no período</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabelas Detalhadas: Métricas por Usuário e por Setor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tabela 1: Usuários Detalhado */}
        <Card className="bg-slate-900 border-slate-800 text-white shadow-lg overflow-hidden">
          <CardHeader className="pb-3 border-b border-slate-800">
            <CardTitle className="text-base font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-400" />
              Tabela de Produtividade por Colaborador
            </CardTitle>
            <CardDescription className="text-xs text-slate-400">
              Tarefas criadas, entregues, atrasadas e tempo médio
            </CardDescription>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950 text-slate-400 font-semibold border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">Colaborador</th>
                  <th className="py-2.5 px-2 text-center">Concluídas</th>
                  <th className="py-2.5 px-2 text-center">Pontos Complex.</th>
                  <th className="py-2.5 px-2 text-center">Suspeitas</th>
                  <th className="py-2.5 px-2 text-center">Taxa</th>
                  <th className="py-2.5 px-3 text-right">Tempo Médio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {userMetrics.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      Nenhum usuário com tarefas no período.
                    </td>
                  </tr>
                ) : (
                  userMetrics.map((u) => (
                    <tr key={u.userId} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <UserAvatar
                            user={{ id: u.userId, name: u.userName, avatar: u.userAvatar } as any}
                            name={u.userName}
                            className="w-6 h-6 ring-1 ring-slate-700"
                            fallbackClassName="text-[10px]"
                          />
                          <div className="min-w-0">
                            <span className="font-semibold text-white block truncate max-w-[120px]">
                              {u.userName}
                            </span>
                            <span className="text-[10px] text-slate-500 block">{u.userSector}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-center font-semibold text-emerald-400">
                        {u.concluidas}/{u.criadas}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <span className="inline-flex items-center gap-1 font-extrabold text-indigo-300 bg-indigo-950/60 border border-indigo-700/60 px-2 py-0.5 rounded-md text-[11px]">
                          <Award className="w-3 h-3 text-amber-400" />
                          {u.pontosComplexidade} pts
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        {u.tarefasSuspeitas > 0 ? (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-300 bg-amber-950/60 border border-amber-700/60 px-2 py-0.5 rounded-md text-[10px] animate-pulse">
                            <ShieldAlert className="w-2.5 h-2.5 text-amber-400" />
                            {u.tarefasSuspeitas}
                          </span>
                        ) : (
                          <span className="text-slate-600 text-xs">0</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center font-bold text-slate-300">
                        {u.taxaConclusao}%
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-400">{u.tempoMedioTexto}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Tabela 2: Setores Detalhado */}
        <Card className="bg-slate-900 border-slate-800 text-white shadow-lg overflow-hidden">
          <CardHeader className="pb-3 border-b border-slate-800">
            <CardTitle className="text-base font-bold text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-400" />
              Tabela de Demanda por Setor
            </CardTitle>
            <CardDescription className="text-xs text-slate-400">
              Desempenho consolidado por departamento da empresa
            </CardDescription>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950 text-slate-400 font-semibold border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">Setor</th>
                  <th className="py-2.5 px-2 text-center">Membros</th>
                  <th className="py-2.5 px-2 text-center">Criadas</th>
                  <th className="py-2.5 px-2 text-center">Concluídas</th>
                  <th className="py-2.5 px-2 text-center">Tempo Médio</th>
                  <th className="py-2.5 px-3 text-right">Taxa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {sectorMetrics.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      Nenhum setor com tarefas no período.
                    </td>
                  </tr>
                ) : (
                  sectorMetrics.map((s) => (
                    <tr key={s.sectorName} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <div className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                          <span className="font-semibold text-white">{s.sectorName}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-400">{s.membrosCount}</td>
                      <td className="py-2.5 px-2 text-center font-medium text-slate-300">
                        {s.criadas}
                      </td>
                      <td className="py-2.5 px-2 text-center font-semibold text-emerald-400">
                        {s.concluidas}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-400">
                        {s.tempoMedioTexto}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-300">
                        {s.taxaConclusao}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  )
}

export default ReportsView
