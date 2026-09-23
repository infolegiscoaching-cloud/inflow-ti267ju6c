import React, { useState, useEffect, useMemo } from 'react'
import pb from '@/lib/pocketbase/client'
import {
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Filter,
  Plus,
  RefreshCw,
  Sparkles,
  Layers,
  AlertCircle,
  FileCheck2,
  CheckSquare2,
  User,
  Shield,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Settings2,
  Building2,
  ListTodo,
  Info,
  Trash2,
  CheckCircle,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { checklistService, routineService } from '@/services/dataService'
import { toast } from '@/hooks/use-toast'
import type {
  MonthlyChecklistRecord,
  ChecklistItemRecord,
  SectorRoutineRecord,
  CollaboratorStats,
  UserRecord,
} from '@/types'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getSectorColor } from '@/lib/formatters'
import { UserAvatar } from '@/components/UserAvatar'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { RoutineModal } from '@/components/RoutineModal'
import { CustomChecklistItemModal } from '@/components/CustomChecklistItemModal'
import { CollaboratorStatsPanel } from '@/components/CollaboratorStatsPanel'

export const MonthlyChecklistModule: React.FC = () => {
  const { currentUser, allUsers, allSectors, canViewSector } = useAuth()

  // Dynamic sectors list from backend; fallback to default accounting sectors if empty
  const allowedSectors = useMemo(() => {
    if (allSectors && allSectors.length > 0) {
      return allSectors.map((s) => s.name)
    }
    return ['Fiscal', 'Contábil', 'RH', 'Marketing', 'TI', 'Gestão']
  }, [allSectors])

  // Determine initial sector
  const initialSector =
    currentUser?.sector || (allowedSectors.length > 0 ? allowedSectors[0] : 'Fiscal')

  const [selectedSector, setSelectedSector] = useState<string>(initialSector)

  // Current year/month logic (e.g., 2026-08 or user's active system month)
  const now = new Date()
  const initialYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const [selectedYearMonth, setSelectedYearMonth] = useState<string>(initialYearMonth)

  // UI States
  const [loading, setLoading] = useState<boolean>(true)
  const [togglingItemId, setTogglingItemId] = useState<string | null>(null)
  const [activeView, setActiveView] = useState<'checklist' | 'routines' | 'manager'>('checklist')

  // Status Filter for manager or collaborator
  const [filterStatus, setFilterStatus] = useState<'todos' | 'concluidos' | 'pendentes'>('todos')

  // Modals
  const [isRoutineModalOpen, setIsRoutineModalOpen] = useState<boolean>(false)
  const [routineToEdit, setRoutineToEdit] = useState<SectorRoutineRecord | null>(null)
  const [isCustomItemModalOpen, setIsCustomItemModalOpen] = useState<boolean>(false)

  // Data states
  const [currentChecklist, setCurrentChecklist] = useState<MonthlyChecklistRecord | null>(null)
  const [checklistItems, setChecklistItems] = useState<ChecklistItemRecord[]>([])
  const [routines, setRoutines] = useState<SectorRoutineRecord[]>([])
  const [allChecklistsForMonth, setAllChecklistsForMonth] = useState<MonthlyChecklistRecord[]>([])
  const [allItemsForMonth, setAllItemsForMonth] = useState<ChecklistItemRecord[]>([])

  const isGestor = currentUser?.role === 'gestor'

  // Update selected sector if currentUser changes and is a collaborator
  useEffect(() => {
    if (!isGestor && currentUser?.sector) {
      setSelectedSector(currentUser.sector)
    }
  }, [currentUser, isGestor])

  // Year-Month options generator (last 6 months and next 6 months)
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

  // Load Data
  const loadData = async () => {
    setLoading(true)
    try {
      // 1. If gestor or viewing specific sector, load sector checklist
      const effSector = selectedSector || 'Fiscal'
      const { checklist, items } = await checklistService.getOrCreateChecklist(
        effSector,
        selectedYearMonth,
      )
      setCurrentChecklist(checklist)
      setChecklistItems(items)

      // 2. Load templates/routines for current sector
      const secRoutines = await routineService.getBySector(effSector)
      setRoutines(secRoutines)

      // 3. If gestor, also load all items and checklists for the selected month to feed global dashboard
      if (isGestor) {
        const allItems = await checklistService.getAllItemsByMonth(selectedYearMonth)
        setAllItemsForMonth(allItems)
        const allChk = await checklistService.getAll()
        setAllChecklistsForMonth(allChk.filter((c) => c.year_month === selectedYearMonth))
      }
    } catch (err: any) {
      console.error('Error loading checklist data:', err)
      toast({
        title: 'Erro ao carregar dados',
        description: err?.message || 'Não foi possível carregar o checklist do mês.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [selectedSector, selectedYearMonth, isGestor])

  // Toggle item action (auto user registration)
  const handleToggleItem = async (item: ChecklistItemRecord) => {
    if (togglingItemId) return
    setTogglingItemId(item.id)

    const newCompleted = !item.completed
    const currentUserId = currentUser?.id

    try {
      const updated = await checklistService.toggleItemCompletion(
        item.id,
        newCompleted,
        newCompleted ? currentUserId : undefined,
      )

      // Optimistically update local list
      setChecklistItems((prev) =>
        prev.map((it) => {
          if (it.id === item.id) {
            return {
              ...it,
              completed: newCompleted,
              completed_by: newCompleted ? currentUserId : undefined,
              completed_at: updated.completed_at,
              expand: {
                ...it.expand,
                completed_by: newCompleted && currentUser ? currentUser : undefined,
              },
            }
          }
          return it
        }),
      )

      // Update current checklist stats
      if (currentChecklist) {
        const nextCompletedCount = checklistItems.reduce(
          (acc, cur) => acc + (cur.id === item.id ? (newCompleted ? 1 : 0) : cur.completed ? 1 : 0),
          0,
        )
        const total = checklistItems.length
        const isAllDone = total > 0 && nextCompletedCount === total

        setCurrentChecklist({
          ...currentChecklist,
          completed_items: nextCompletedCount,
          total_items: total,
          status: isAllDone ? 'Concluído' : 'Em andamento',
        })
      }

      toast({
        title: newCompleted ? 'Tarefa concluída!' : 'Tarefa desmarcada',
        description: newCompleted
          ? `Marcado por ${currentUser?.name || 'você'} em ${format(new Date(), "dd/MM 'às' HH:mm")}.`
          : 'A tarefa voltou para o status pendente.',
      })

      // Refresh in background to ensure sync
      loadData()
    } catch (err: any) {
      console.error('Error toggling checklist item:', err)
      toast({
        title: 'Erro ao marcar tarefa',
        description: err?.message || 'Ocorreu um erro ao atualizar a tarefa.',
        variant: 'destructive',
      })
    } finally {
      setTogglingItemId(null)
    }
  }

  // Delete item from checklist
  const handleDeleteItem = async (itemId: string) => {
    if (!currentChecklist) return
    try {
      await checklistService.deleteItem(itemId, currentChecklist.id)
      toast({
        title: 'Item removido',
        description: 'A tarefa foi excluída do checklist deste mês.',
      })
      loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao excluir item',
        description: err?.message || 'Não foi possível excluir o item.',
        variant: 'destructive',
      })
    }
  }

  // Filtered Checklist Items for display
  const displayItems = useMemo(() => {
    return checklistItems.filter((item) => {
      if (filterStatus === 'concluidos') return item.completed
      if (filterStatus === 'pendentes') return !item.completed
      return true
    })
  }, [checklistItems, filterStatus])

  // Substep toggling for items that have steps
  const handleToggleSubstep = async (item: ChecklistItemRecord, substepIndex: number) => {
    if (!item.steps || !Array.isArray(item.steps)) return
    const currentSteps = [...item.steps]
    const stepObj = currentSteps[substepIndex]
    const isCompleted = typeof stepObj === 'object' && (stepObj as any).completed
    const title = typeof stepObj === 'object' ? (stepObj as any).title : String(stepObj)

    currentSteps[substepIndex] = {
      ...(typeof stepObj === 'object' ? stepObj : {}),
      id: `step_${substepIndex + 1}`,
      title,
      completed: !isCompleted,
    } as any

    // Check if all sub-steps are now completed
    const allDone = currentSteps.every((s: any) => typeof s === 'object' && s.completed)

    try {
      await checklistService.toggleItemCompletion(
        item.id,
        allDone,
        allDone ? currentUser?.id : undefined,
      )
      // Save updated steps in checklist item
      await pb.collection('checklist_items').update(item.id, {
        steps: currentSteps,
      })

      // Update state
      setChecklistItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? ({ ...it, steps: currentSteps, completed: allDone } as ChecklistItemRecord)
            : it,
        ),
      )
      loadData()
    } catch (err: any) {
      console.error('Error toggling substep:', err)
    }
  }

  // Collaborator Productivity stats for the selected sector
  const collaboratorStats: CollaboratorStats[] = useMemo(() => {
    const sectorUsers = allUsers.filter(
      (u) => u.sector === selectedSector && u.role === 'colaborador',
    )

    const totalSectorItems = checklistItems.length
    const totalSectorCompleted = checklistItems.filter((it) => it.completed).length

    return sectorUsers.map((user) => {
      const userCompletedItems = checklistItems.filter(
        (it) => it.completed && it.completed_by === user.id,
      ).length

      const completionRate =
        totalSectorCompleted > 0 ? Math.round((userCompletedItems / totalSectorCompleted) * 100) : 0

      return {
        user,
        completedCount: userCompletedItems,
        pendingCount: Math.max(0, totalSectorItems - userCompletedItems),
        totalSectorItems,
        completionRate,
      }
    })
  }, [allUsers, selectedSector, checklistItems])

  // Global Sector Summaries for Gestor
  const sectorSummaries = useMemo(() => {
    return allowedSectors.map((sec) => {
      const secItems = allItemsForMonth.filter((it) => it.sector === sec)
      const total = secItems.length
      const completed = secItems.filter((it) => it.completed).length
      const percent = total > 0 ? Math.round((completed / total) * 100) : 0
      const isComplete = total > 0 && completed === total

      return {
        sector: sec,
        total,
        completed,
        percent,
        isComplete,
      }
    })
  }, [allowedSectors, allItemsForMonth])

  // Format completed date safely
  const formatCompletedAt = (dateStr?: string) => {
    if (!dateStr) return null
    try {
      const clean = dateStr.replace(' ', 'T')
      const d = parseISO(clean)
      return format(d, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
    } catch {
      return dateStr
    }
  }

  return (
    <div className="space-y-6">
      {/* Module Header Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 text-xs font-bold uppercase rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                Módulo 3 • Gestão Operacional
              </span>
              <Badge
                variant="outline"
                className={`text-xs font-semibold ${
                  currentChecklist?.status === 'Concluído'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                    : 'bg-amber-50 text-amber-700 border-amber-300'
                }`}
              >
                {currentChecklist?.status === 'Concluído' ? (
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Checklist Concluído
                  </span>
                ) : (
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Em Andamento
                  </span>
                )}
              </Badge>
            </div>
            <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              <CheckSquare2 className="w-7 h-7 text-indigo-600" />
              Checklists de Rotinas Mensais
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Acompanhamento de rotinas obrigatórias por setor com registro automático de execução e
              produtividade.
            </p>
          </div>

          {/* Month & Sector Selectors */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Year-Month selector */}
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <CalendarDays className="w-4 h-4 text-indigo-600 shrink-0" />
              <Select value={selectedYearMonth} onValueChange={setSelectedYearMonth}>
                <SelectTrigger className="w-[160px] h-8 bg-transparent border-none text-xs font-bold text-slate-800 focus:ring-0 shadow-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white border-slate-200">
                  {monthOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Sector Selector (only editable for gestor or within allowed sectors) */}
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
              {isGestor ? (
                <Select value={selectedSector} onValueChange={setSelectedSector}>
                  <SelectTrigger className="w-[140px] h-8 bg-transparent border-none text-xs font-bold text-slate-800 focus:ring-0 shadow-none">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white border-slate-200">
                    {allowedSectors.map((sec) => (
                      <SelectItem key={sec} value={sec}>
                        Setor {sec}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="text-xs font-bold text-slate-800 px-2">Setor {selectedSector}</div>
              )}
            </div>

            {/* Reload button */}
            <Button
              variant="outline"
              size="sm"
              onClick={loadData}
              disabled={loading}
              className="h-10 px-3 border-slate-200 text-slate-700 hover:bg-slate-100"
              title="Recarregar checklist"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        {/* Progress Bar Header Summary */}
        <div className="mt-5 pt-4 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-slate-600 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-600" />
              Progresso do Setor <strong>{selectedSector}</strong> em{' '}
              <strong>{currentMonthLabel}</strong>:
            </span>
            <span className="font-bold text-indigo-700">
              {currentChecklist?.completed_items || 0} de {currentChecklist?.total_items || 0}{' '}
              tarefas concluídas (
              {currentChecklist?.total_items
                ? Math.round(
                    ((currentChecklist.completed_items || 0) / currentChecklist.total_items) * 100,
                  )
                : 0}
              %)
            </span>
          </div>
          <Progress
            value={
              currentChecklist?.total_items
                ? ((currentChecklist.completed_items || 0) / currentChecklist.total_items) * 100
                : 0
            }
            className="h-2.5 bg-slate-100"
          />
        </div>
      </div>

      {/* Main Tabs Navigation */}
      <Tabs value={activeView} onValueChange={(v) => setActiveView(v as any)} className="w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="overflow-x-auto no-scrollbar pb-1 max-w-full">
            <TabsList className="bg-slate-100 p-1 rounded-xl inline-flex w-auto min-w-full sm:min-w-0">
              <TabsTrigger
                value="checklist"
                className="rounded-lg text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-indigo-700 data-[state=active]:shadow-xs gap-1.5 shrink-0"
              >
                <CheckSquare2 className="w-4 h-4" />
                Checklist do Mês
              </TabsTrigger>

              {isGestor && (
                <TabsTrigger
                  value="manager"
                  className="rounded-lg text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-indigo-700 data-[state=active]:shadow-xs gap-1.5 shrink-0"
                >
                  <TrendingUp className="w-4 h-4 text-amber-600" />
                  Painel do Gestor
                </TabsTrigger>
              )}

              <TabsTrigger
                value="routines"
                className="rounded-lg text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-indigo-700 data-[state=active]:shadow-xs gap-1.5 shrink-0"
              >
                <Settings2 className="w-4 h-4" />
                Rotinas (Template)
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Action buttons on the right */}
          <div className="flex items-center gap-2">
            {activeView === 'checklist' && isGestor && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsCustomItemModalOpen(true)}
                className="h-9 text-xs font-semibold border-indigo-200 text-indigo-700 hover:bg-indigo-50 gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar Tarefa Avulsa (Gestor)
              </Button>
            )}

            {activeView === 'routines' && isGestor && (
              <Button
                size="sm"
                onClick={() => {
                  setRoutineToEdit(null)
                  setIsRoutineModalOpen(true)
                }}
                className="h-9 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                Nova Rotina Recorrente (Gestor)
              </Button>
            )}
          </div>
        </div>

        {/* TAB 1: CHECKLIST DO MÊS */}
        <TabsContent value="checklist" className="space-y-6 pt-4 animate-fade-in">
          {/* Filters & Info Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-indigo-50/60 border border-indigo-100 p-3.5 rounded-xl">
            <div className="flex items-center gap-2 text-xs text-indigo-950 font-medium">
              <Info className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                Ao marcar uma tarefa, o sistema registra automaticamente{' '}
                <strong>{currentUser?.name}</strong> como responsável e a data/hora do momento.
              </span>
            </div>

            <div className="flex items-center gap-1.5 self-end sm:self-auto">
              <span className="text-xs text-slate-500 font-medium">Filtrar:</span>
              <div className="flex bg-white rounded-lg p-0.5 border border-slate-200 shadow-2xs">
                <button
                  onClick={() => setFilterStatus('todos')}
                  className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                    filterStatus === 'todos'
                      ? 'bg-indigo-600 text-white font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Todos ({checklistItems.length})
                </button>
                <button
                  onClick={() => setFilterStatus('pendentes')}
                  className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                    filterStatus === 'pendentes'
                      ? 'bg-amber-600 text-white font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pendentes ({checklistItems.filter((i) => !i.completed).length})
                </button>
                <button
                  onClick={() => setFilterStatus('concluidos')}
                  className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                    filterStatus === 'concluidos'
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Concluídos ({checklistItems.filter((i) => i.completed).length})
                </button>
              </div>
            </div>
          </div>

          {/* Checklist Tasks List */}
          <Card className="border-slate-200 shadow-xs bg-white overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b border-slate-200 py-3.5 px-4 sm:px-6">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                  <ListTodo className="w-4 h-4 text-indigo-600" />
                  Lista de Tarefas de {selectedSector} — Competência {currentMonthLabel}
                </CardTitle>
                <Badge variant="outline" className="text-xs font-semibold bg-white text-slate-700">
                  {displayItems.length} {displayItems.length === 1 ? 'tarefa' : 'tarefas'}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-0 divide-y divide-slate-100">
              {loading ? (
                <div className="py-12 text-center text-slate-400 space-y-2">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto text-indigo-600" />
                  <p className="text-xs font-medium">Carregando checklist...</p>
                </div>
              ) : displayItems.length === 0 ? (
                <div className="py-14 text-center text-slate-500 space-y-3 px-4">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mx-auto text-indigo-600">
                    <CheckSquare2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-slate-800">
                      Nenhuma rotina ou tarefa no checklist
                    </h4>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Cadastre uma nova rotina recorrente para este setor ou adicione uma tarefa
                      avulsa para iniciar a conferência.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <Button
                      size="sm"
                      onClick={() => setIsCustomItemModalOpen(true)}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Adicionar Tarefa Avulsa
                    </Button>
                  </div>
                </div>
              ) : (
                displayItems.map((item, idx) => {
                  const isItemToggling = togglingItemId === item.id
                  const completedByUser =
                    item.expand?.completed_by || allUsers.find((u) => u.id === item.completed_by)

                  return (
                    <div
                      key={item.id}
                      className={`p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
                        item.completed
                          ? 'bg-emerald-50/30 hover:bg-emerald-50/50'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      {/* Left side: checkbox and task details */}
                      <div className="flex items-start gap-3.5 flex-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleToggleItem(item)}
                          disabled={isItemToggling}
                          className={`mt-0.5 shrink-0 rounded-lg p-1 transition-transform active:scale-90 ${
                            item.completed
                              ? 'text-emerald-600 hover:text-emerald-700'
                              : 'text-slate-300 hover:text-indigo-600'
                          }`}
                          title={
                            item.completed
                              ? 'Clique para desmarcar'
                              : 'Clique para marcar como concluído pelo seu usuário'
                          }
                        >
                          {item.completed ? (
                            <CheckCircle2 className="w-6 h-6 fill-emerald-100 text-emerald-600" />
                          ) : (
                            <Circle className="w-6 h-6 stroke-[1.75]" />
                          )}
                        </button>

                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-mono font-bold text-slate-400">
                              #{idx + 1}
                            </span>
                            <h4
                              className={`text-sm font-semibold leading-snug ${
                                item.completed
                                  ? 'line-through text-slate-500 font-normal'
                                  : 'text-slate-900'
                              }`}
                            >
                              {item.title}
                            </h4>
                            {!item.routine && (
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1.5 py-0 bg-indigo-50 text-indigo-700 border-indigo-200"
                              >
                                Avulsa do Mês
                              </Badge>
                            )}
                          </div>

                          {item.description && (
                            <p className="text-xs text-slate-500 leading-relaxed max-w-2xl">
                              {item.description}
                            </p>
                          )}

                          {/* Subpassos predefinidos do checklist desta rotina */}
                          {item.steps && Array.isArray(item.steps) && item.steps.length > 0 && (
                            <div className="mt-2.5 pt-2 border-t border-slate-100 space-y-1.5 bg-slate-50/80 p-2.5 rounded-lg">
                              <span className="text-[11px] font-bold text-slate-600 block">
                                Passos predefinidos ({item.steps.length}):
                              </span>
                              <div className="space-y-1">
                                {item.steps.map((st: any, sIdx: number) => {
                                  const isDone = typeof st === 'object' && st.completed
                                  const text = typeof st === 'object' ? st.title : String(st)
                                  return (
                                    <div
                                      key={sIdx}
                                      onClick={() => handleToggleSubstep(item, sIdx)}
                                      className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer hover:text-indigo-600 select-none py-0.5"
                                    >
                                      <span
                                        className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] ${
                                          isDone
                                            ? 'bg-emerald-500 border-emerald-600 text-white'
                                            : 'border-slate-300 bg-white'
                                        }`}
                                      >
                                        {isDone ? '✓' : ''}
                                      </span>
                                      <span className={isDone ? 'line-through text-slate-400' : ''}>
                                        {text}
                                      </span>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right side: Execution status & Who completed it */}
                      <div className="flex items-center gap-3 sm:gap-4 shrink-0 justify-between sm:justify-end border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100">
                        {item.completed ? (
                          <div className="flex items-center gap-2.5 bg-white px-3 py-1.5 rounded-xl border border-emerald-200 shadow-2xs">
                            <UserAvatar
                              user={completedByUser}
                              name={completedByUser?.name}
                              className="w-7 h-7 ring-1 ring-emerald-300"
                              fallbackClassName="text-[10px] font-bold"
                            />
                            <div className="text-left text-xs">
                              <div className="font-bold text-emerald-950 flex items-center gap-1">
                                <span>{completedByUser?.name || 'Colaborador'}</span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {formatCompletedAt(item.completed_at) || 'Concluído'}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-800 text-xs font-medium">
                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                            <span>Pendente</span>
                          </div>
                        )}

                        {/* Custom item deletion (somente gestor) */}
                        {!item.routine && isGestor && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteItem(item.id)}
                            className="h-8 w-8 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Remover tarefa avulsa (Apenas Gestor)"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </CardContent>
          </Card>

          {/* Collaborator Productivity Breakdown for this sector */}
          <CollaboratorStatsPanel
            stats={collaboratorStats}
            sector={selectedSector}
            monthLabel={currentMonthLabel}
            totalItems={currentChecklist?.total_items || checklistItems.length}
            completedItems={
              currentChecklist?.completed_items || checklistItems.filter((i) => i.completed).length
            }
          />
        </TabsContent>

        {/* TAB 2: PAINEL DO GESTOR (VISÃO MULTI-SETOR) */}
        {isGestor && (
          <TabsContent value="manager" className="space-y-6 pt-4 animate-fade-in">
            {/* Overview cards per sector */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {sectorSummaries.map((summary) => (
                <Card
                  key={summary.sector}
                  className={`border-2 transition-all cursor-pointer ${
                    selectedSector === summary.sector
                      ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-white'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                  onClick={() => setSelectedSector(summary.sector)}
                >
                  <CardHeader className="p-4 pb-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-indigo-600" />
                        <h4 className="font-bold text-slate-900">Setor {summary.sector}</h4>
                      </div>
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-bold ${getSectorColor(summary.sector)}`}
                      >
                        {summary.sector}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 pt-1 space-y-3">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="text-slate-500">Conclusão no mês:</span>
                      <span className="text-base font-extrabold text-slate-900">
                        {summary.percent}%
                      </span>
                    </div>
                    <Progress value={summary.percent} className="h-2 bg-slate-100" />
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                      <span>{summary.completed} concluídas</span>
                      <span>{summary.total - summary.completed} pendentes</span>
                      <span className="font-bold text-slate-700">{summary.total} total</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Comprehensive Detail View for the selected Sector */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Detalhamento de Execução — Setor {selectedSector} ({currentMonthLabel})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Visão para o gestor: Quem fez e quem não fez cada item do checklist.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveView('checklist')}
                  className="text-xs font-semibold text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                >
                  Abrir no modo interativo
                </Button>
              </div>

              {/* Table / List showing each item, status, who completed and when */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                        <th className="p-3.5 pl-4">#</th>
                        <th className="p-3.5">Rotina / Tarefa</th>
                        <th className="p-3.5">Status</th>
                        <th className="p-3.5">Executado por</th>
                        <th className="p-3.5">Data / Hora</th>
                        <th className="p-3.5 pr-4 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {checklistItems.map((item, idx) => {
                        const user =
                          item.expand?.completed_by ||
                          allUsers.find((u) => u.id === item.completed_by)

                        return (
                          <tr
                            key={item.id}
                            className={`hover:bg-slate-50/80 transition-colors ${
                              item.completed ? 'bg-emerald-50/20' : ''
                            }`}
                          >
                            <td className="p-3.5 pl-4 font-mono font-bold text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="p-3.5 font-medium text-slate-900 max-w-xs sm:max-w-md">
                              <div className="font-semibold text-slate-800">{item.title}</div>
                              {item.description && (
                                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {item.description}
                                </div>
                              )}
                            </td>
                            <td className="p-3.5">
                              {item.completed ? (
                                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100 text-[11px] font-semibold gap-1">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Concluído
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="bg-amber-50 text-amber-800 border-amber-300 text-[11px] font-semibold gap-1"
                                >
                                  <Clock className="w-3 h-3" />
                                  Pendente
                                </Badge>
                              )}
                            </td>
                            <td className="p-3.5">
                              {item.completed && user ? (
                                <div className="flex items-center gap-2">
                                  <UserAvatar
                                    user={user}
                                    name={user.name}
                                    className="w-6 h-6"
                                    fallbackClassName="text-[9px] font-bold"
                                  />
                                  <span className="font-bold text-slate-900">{user.name}</span>
                                </div>
                              ) : (
                                <span className="text-slate-400 italic">Não executado</span>
                              )}
                            </td>
                            <td className="p-3.5 text-slate-600">
                              {formatCompletedAt(item.completed_at) || '—'}
                            </td>
                            <td className="p-3.5 pr-4 text-right">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleToggleItem(item)}
                                className="h-7 px-2 text-xs text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50"
                              >
                                {item.completed ? 'Desmarcar' : 'Marcar'}
                              </Button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Collaborator Stats in Manager View */}
              <CollaboratorStatsPanel
                stats={collaboratorStats}
                sector={selectedSector}
                monthLabel={currentMonthLabel}
                totalItems={checklistItems.length}
                completedItems={checklistItems.filter((i) => i.completed).length}
              />
            </div>
          </TabsContent>
        )}

        {/* TAB 3: ROTINAS RECORRENTES (TEMPLATE) */}
        <TabsContent value="routines" className="space-y-6 pt-4 animate-fade-in">
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Settings2 className="w-5 h-5 text-indigo-600" />
                  Template de Rotinas Recorrentes — Setor {selectedSector}
                </h3>
                <p className="text-xs text-slate-500">
                  Estas são as tarefas padrão que alimentam automaticamente o checklist a cada novo
                  mês.
                </p>
              </div>

              <Button
                onClick={() => {
                  setRoutineToEdit(null)
                  setIsRoutineModalOpen(true)
                }}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold gap-1.5 shadow-xs"
              >
                <Plus className="w-4 h-4" />
                Adicionar Rotina ao Template
              </Button>
            </div>

            {/* List of active template routines */}
            <div className="divide-y divide-slate-100">
              {routines.length === 0 ? (
                <div className="py-14 text-center text-slate-500 space-y-3 px-4">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                    <Settings2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-800">
                      Nenhuma rotina cadastrada para {selectedSector}
                    </h4>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto mt-0.5">
                      Crie as tarefas padrão deste setor para que os checklists mensais sejam
                      gerados automaticamente.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      setRoutineToEdit(null)
                      setIsRoutineModalOpen(true)
                    }}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Cadastrar Primeira Rotina
                  </Button>
                </div>
              ) : (
                routines.map((r, index) => (
                  <div
                    key={r.id}
                    className="py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 px-2 rounded-lg transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        {r.order || index + 1}
                      </span>
                      <div className="space-y-0.5">
                        <h5 className="text-sm font-bold text-slate-900">{r.title}</h5>
                        {r.description && (
                          <p className="text-xs text-slate-500 leading-relaxed max-w-3xl">
                            {r.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRoutineToEdit(r)
                          setIsRoutineModalOpen(true)
                        }}
                        className="h-8 text-xs font-semibold border-slate-200 text-slate-700 hover:bg-slate-100"
                      >
                        Editar
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Routine Modal (Template edit/create) */}
      <RoutineModal
        isOpen={isRoutineModalOpen}
        onClose={() => setIsRoutineModalOpen(false)}
        onSuccess={loadData}
        defaultSector={selectedSector}
        routineToEdit={routineToEdit}
      />

      {/* Custom Item Modal (Month specific item) */}
      {currentChecklist && (
        <CustomChecklistItemModal
          isOpen={isCustomItemModalOpen}
          onClose={() => setIsCustomItemModalOpen(false)}
          onSuccess={loadData}
          checklistId={currentChecklist.id}
          sector={selectedSector}
          yearMonth={selectedYearMonth}
        />
      )}
    </div>
  )
}
