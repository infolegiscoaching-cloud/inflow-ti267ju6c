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
  Copy,
  AlertTriangle,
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
import { InfolegisHelpModal } from '@/components/InfolegisHelpModal'
import { CollaboratorStatsPanel } from '@/components/CollaboratorStatsPanel'
import { UnifiedChecklistView, type UnifiedChecklistItem } from '@/components/UnifiedChecklistView'

export const MonthlyChecklistModule: React.FC = () => {
  const { currentUser, allUsers, allSectors, getUserSectors, canViewSector } = useAuth()

  const isGestor = currentUser?.role === 'gestor'
  const mySectors = useMemo(() => getUserSectors(currentUser), [currentUser, getUserSectors])

  // Dynamic sectors list from backend; fallback to default accounting sectors if empty
  const allowedSectors = useMemo(() => {
    if (allSectors && allSectors.length > 0) {
      return allSectors.map((s) => s.name)
    }
    return ['Fiscal', 'Contábil', 'RH', 'Marketing', 'TI', 'Gestão']
  }, [allSectors])

  // Setores disponíveis para seleção: Gestor pode selecionar qualquer um dos setores globais; Colaborador pode selecionar qualquer um dos seus múltiplos setores
  const selectableSectors = useMemo(() => {
    if (isGestor) return allowedSectors
    if (mySectors.length > 0) return mySectors
    return allowedSectors.length > 0 ? [allowedSectors[0]] : ['Fiscal']
  }, [isGestor, allowedSectors, mySectors])

  // Determine initial sector
  const initialSector =
    (mySectors.length > 0 ? mySectors[0] : currentUser?.sector) ||
    (allowedSectors.length > 0 ? allowedSectors[0] : 'Fiscal')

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
  const [isRepeatingMonth, setIsRepeatingMonth] = useState<boolean>(false)
  const [isRepeatConfirmOpen, setIsRepeatConfirmOpen] = useState<boolean>(false)
  const [repeatConflictCount, setRepeatConflictCount] = useState<number>(0)
  const [previousMonthInfo, setPreviousMonthInfo] = useState<{
    yearMonth: string
    label: string
  } | null>(null)
  const [helpModalOpen, setHelpModalOpen] = useState<boolean>(false)
  const [helpActivity, setHelpActivity] = useState<{
    title: string
    description?: string
    sector?: string
    routineId?: string
    routineTitle?: string
  } | null>(null)

  // Data states
  const [currentChecklist, setCurrentChecklist] = useState<MonthlyChecklistRecord | null>(null)
  const [checklistItems, setChecklistItems] = useState<ChecklistItemRecord[]>([])
  const [routines, setRoutines] = useState<SectorRoutineRecord[]>([])
  const [allChecklistsForMonth, setAllChecklistsForMonth] = useState<MonthlyChecklistRecord[]>([])
  const [allItemsForMonth, setAllItemsForMonth] = useState<ChecklistItemRecord[]>([])

  // Update selected sector if currentUser changes and is a collaborator
  useEffect(() => {
    if (!isGestor && mySectors.length > 0) {
      if (!mySectors.includes(selectedSector)) {
        setSelectedSector(mySectors[0])
      }
    } else if (!isGestor && currentUser?.sector) {
      setSelectedSector(currentUser.sector)
    }
  }, [currentUser, isGestor, mySectors])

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

  // Identificar o mês imediatamente anterior ao selecionado
  const previousMonthData = useMemo(() => {
    try {
      const [y, m] = selectedYearMonth.split('-')
      const d = new Date(parseInt(y, 10), parseInt(m, 10) - 2, 1)
      const yearMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const label = format(d, 'MMMM yyyy', { locale: ptBR })
      return {
        yearMonth,
        label: label.charAt(0).toUpperCase() + label.slice(1),
      }
    } catch {
      return null
    }
  }, [selectedYearMonth])

  // Iniciar fluxo de repetir itens do mês anterior
  const handleInitiateRepeatPreviousMonth = async () => {
    if (!previousMonthData) return

    try {
      // Verificar se há itens no mês anterior
      const prevItems = await checklistService.getItemsBySectorAndMonth(
        selectedSector,
        previousMonthData.yearMonth,
      )

      if (prevItems.length === 0) {
        toast({
          title: 'Mês anterior sem itens',
          description: `O mês anterior (${previousMonthData.label}) não tem itens cadastrados no setor ${selectedSector} para repetir.`,
          variant: 'destructive',
        })
        return
      }

      // Se o mês atual já tem itens, exibir aviso / modal de confirmação
      if (checklistItems.length > 0) {
        setRepeatConflictCount(checklistItems.length)
        setPreviousMonthInfo(previousMonthData)
        setIsRepeatConfirmOpen(true)
        return
      }

      // Se estiver vazio, executa direto
      await executeRepeatPreviousMonth(previousMonthData.yearMonth, previousMonthData.label)
    } catch (err: any) {
      toast({
        title: 'Erro ao verificar mês anterior',
        description: err?.message || 'Não foi possível verificar os itens do mês anterior.',
        variant: 'destructive',
      })
    }
  }

  // Executar a repetição dos itens
  const executeRepeatPreviousMonth = async (sourceYearMonth: string, sourceLabel: string) => {
    setIsRepeatingMonth(true)
    try {
      const result = await checklistService.repeatItemsFromPreviousMonth({
        sector: selectedSector,
        sourceYearMonth,
        targetYearMonth: selectedYearMonth,
      })

      setIsRepeatConfirmOpen(false)

      if (result.copiedCount === 0) {
        toast({
          title: 'Nenhum novo item adicionado',
          description: `Todos os itens de ${sourceLabel} já constam no mês atual (${currentMonthLabel}).`,
        })
      } else {
        toast({
          title: 'Itens repetidos com sucesso!',
          description: `${result.copiedCount} ponto(s) do mês de ${sourceLabel} foram copiados como pendentes para ${currentMonthLabel}.`,
        })
      }

      await loadData()
    } catch (err: any) {
      console.error('Error repeating items from previous month:', err)
      toast({
        title: 'Erro ao repetir itens',
        description: err?.message || 'Falha ao duplicar itens do mês anterior.',
        variant: 'destructive',
      })
    } finally {
      setIsRepeatingMonth(false)
    }
  }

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
        title: 'Ponto removido',
        description: 'O ponto foi excluído do checklist deste mês.',
      })
      loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao excluir ponto',
        description: err?.message || 'Não foi possível excluir o ponto.',
        variant: 'destructive',
      })
    }
  }

  // Quick add item to checklist (exclusivo para gestor)
  const handleQuickAddItem = async (text: string) => {
    if (!currentChecklist || !isGestor || !text.trim()) return
    try {
      await checklistService.createCustomItem({
        checklist: currentChecklist.id,
        title: text.trim(),
        description: '',
        sector: selectedSector,
        year_month: selectedYearMonth,
        completed: false,
        order: Date.now(),
      })
      toast({
        title: 'Ponto adicionado!',
        description: `"${text.trim()}" foi incluído no checklist de ${selectedSector}.`,
      })
      loadData()
    } catch (err: any) {
      console.error('Error adding quick checklist item:', err)
      toast({
        title: 'Erro ao adicionar ponto',
        description: err?.message || 'Não foi possível salvar o novo ponto.',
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
    const sectorNorm = selectedSector.trim().toLowerCase()
    const sectorUsers = allUsers.filter((u) => {
      if (u.role !== 'colaborador') return false
      const uSectors = getUserSectors(u).map((s) => s.trim().toLowerCase())
      return uSectors.includes(sectorNorm) || (u.sector || '').trim().toLowerCase() === sectorNorm
    })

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
      <div className="bg-[#161922] rounded-2xl border border-white/10 shadow-xs p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 text-xs font-bold uppercase rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">
                Módulo 3 • Gestão Operacional
              </span>
              <Badge
                variant="outline"
                className={`text-xs font-semibold ${
                  currentChecklist?.status === 'Concluído'
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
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
            <p className="text-xs sm:text-sm text-[#CBD5E1]">
              Acompanhamento de rotinas obrigatórias por setor com registro automático de execução e
              produtividade.
            </p>
          </div>

          {/* Month & Sector Selectors */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Year-Month selector */}
            <div className="flex items-center gap-1.5 bg-[#0B0C11] border border-white/10 rounded-xl px-2.5 py-1.5">
              <CalendarDays className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <Select value={selectedYearMonth} onValueChange={setSelectedYearMonth}>
                <SelectTrigger className="w-[160px] h-8 bg-transparent border-none text-xs font-bold text-[#F8FAFC] focus:ring-0 shadow-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#1B1F2A] border-white/10">
                  {monthOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Sector Selector (editable for gestor or collaborator with multiple sectors) */}
            <div className="flex items-center gap-1.5 bg-[#0B0C11] border border-white/10 rounded-xl px-2.5 py-1.5">
              <Building2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
              {selectableSectors.length > 1 ? (
                <Select value={selectedSector} onValueChange={setSelectedSector}>
                  <SelectTrigger className="w-[150px] h-8 bg-transparent border-none text-xs font-bold text-[#F8FAFC] focus:ring-0 shadow-none">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#1B1F2A] border-white/10">
                    {selectableSectors.map((sec) => (
                      <SelectItem key={sec} value={sec}>
                        Setor {sec}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="text-xs font-bold text-[#F8FAFC] px-2">Setor {selectedSector}</div>
              )}
            </div>

            {/* Reload button */}
            <Button
              variant="outline"
              size="sm"
              onClick={loadData}
              disabled={loading}
              className="h-10 px-3 border-white/10 bg-[#0B0C11] text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-[#1B1F2A]"
              title="Recarregar checklist"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        {/* Progress Bar Header Summary */}
        <div className="mt-5 pt-4 border-t border-white/10 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium gap-2 flex-wrap">
            <span className="text-[#CBD5E1] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#D4AF37]" />
              Progresso do Setor <strong className="text-[#F8FAFC]">{selectedSector}</strong> em{' '}
              <strong className="text-[#F8FAFC]">{currentMonthLabel}</strong>:
            </span>
            <span className="font-bold text-[#D4AF37]">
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
            className="h-2.5 bg-white/10 [&>div]:bg-[#D4AF37]"
          />
        </div>
      </div>

      {/* Main Tabs Navigation */}
      <Tabs value={activeView} onValueChange={(v) => setActiveView(v as any)} className="w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="overflow-x-auto no-scrollbar pb-1 max-w-full">
            <TabsList className="bg-[#0B0C11] p-1 rounded-xl inline-flex w-auto min-w-full sm:min-w-0 border border-white/10">
              <TabsTrigger
                value="checklist"
                className="rounded-lg text-xs font-semibold data-[state=active]:bg-[#1B1F2A] data-[state=active]:text-[#F8FAFC] data-[state=active]:shadow-xs gap-1.5 shrink-0 text-[#CBD5E1]"
              >
                <CheckSquare2 className="w-4 h-4" />
                Checklist do Mês
              </TabsTrigger>

              {isGestor && (
                <TabsTrigger
                  value="manager"
                  className="rounded-lg text-xs font-semibold data-[state=active]:bg-[#1B1F2A] data-[state=active]:text-[#F8FAFC] data-[state=active]:shadow-xs gap-1.5 shrink-0 text-[#CBD5E1]"
                >
                  <TrendingUp className="w-4 h-4 text-amber-400" />
                  Painel do Gestor
                </TabsTrigger>
              )}

              <TabsTrigger
                value="routines"
                className="rounded-lg text-xs font-semibold data-[state=active]:bg-[#1B1F2A] data-[state=active]:text-[#F8FAFC] data-[state=active]:shadow-xs gap-1.5 shrink-0 text-[#CBD5E1]"
              >
                <Settings2 className="w-4 h-4" />
                Rotinas (Template)
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Action buttons on the right */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {activeView === 'checklist' && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleInitiateRepeatPreviousMonth}
                disabled={isRepeatingMonth || loading}
                className="h-9 text-xs font-semibold border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#D4AF37] hover:bg-[#D4AF37]/20 gap-1.5 shrink-0 min-w-fit whitespace-nowrap"
                title={`Repetir todos os itens do mês anterior (${previousMonthData?.label || 'mês anterior'}) marcados como pendentes`}
              >
                <Copy
                  className={`w-3.5 h-3.5 shrink-0 ${isRepeatingMonth ? 'animate-spin' : ''}`}
                />
                <span className="shrink-0 whitespace-nowrap">
                  {isRepeatingMonth ? 'Repetindo...' : 'Repetir itens do mês anterior'}
                </span>
              </Button>
            )}

            {activeView === 'checklist' && isGestor && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsCustomItemModalOpen(true)}
                className="h-9 text-xs font-semibold border-white/10 bg-[#0B0C11] text-[#F8FAFC] hover:bg-[#1B1F2A] gap-1.5 shrink-0 min-w-fit whitespace-nowrap"
                title="Adicionar Tarefa Avulsa ao Checklist (Gestor)"
              >
                <Plus className="w-3.5 h-3.5 shrink-0 text-[#D4AF37]" />
                <span className="shrink-0 whitespace-nowrap">Adicionar Tarefa Avulsa (Gestor)</span>
              </Button>
            )}

            {activeView === 'routines' && isGestor && (
              <Button
                size="sm"
                onClick={() => {
                  setRoutineToEdit(null)
                  setIsRoutineModalOpen(true)
                }}
                className="h-9 text-xs font-semibold bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] gap-1.5 shadow-xs shimmer-sheen shrink-0 min-w-fit whitespace-nowrap"
                title="Criar Nova Rotina Recorrente (Gestor)"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="shrink-0 whitespace-nowrap">Nova Rotina Recorrente (Gestor)</span>
              </Button>
            )}
          </div>
        </div>

        {/* TAB 1: CHECKLIST DO MÊS */}
        <TabsContent value="checklist" className="space-y-6 pt-4 animate-fade-in pb-16 min-h-0">
          {/* Filters & Info Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-indigo-500/5 border border-indigo-500/20 p-3.5 rounded-xl">
            <div className="flex items-center gap-2 text-xs text-indigo-200 font-medium">
              <Info className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>
                Abra o checklist, veja os pontos, vá marcando os concluídos e acompanhe a barra de
                progresso avançar automaticamente.
              </span>
            </div>

            <div className="flex items-center gap-1.5 self-end sm:self-auto flex-wrap">
              <span className="text-xs text-[#CBD5E1] font-medium">Filtrar:</span>
              <div className="flex bg-[#0B0C11] rounded-lg p-0.5 border border-white/10 shadow-2xs flex-wrap">
                <button
                  onClick={() => setFilterStatus('todos')}
                  className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                    filterStatus === 'todos'
                      ? 'bg-[#1B1F2A] text-[#F8FAFC] font-semibold border border-[#D4AF37]/50'
                      : 'text-[#CBD5E1] hover:text-[#F8FAFC]'
                  }`}
                >
                  Todos ({checklistItems.length})
                </button>
                <button
                  onClick={() => setFilterStatus('pendentes')}
                  className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                    filterStatus === 'pendentes'
                      ? 'bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/50'
                      : 'text-[#CBD5E1] hover:text-[#F8FAFC]'
                  }`}
                >
                  Pendentes ({checklistItems.filter((i) => !i.completed).length})
                </button>
                <button
                  onClick={() => setFilterStatus('concluidos')}
                  className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                    filterStatus === 'concluidos'
                      ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/50'
                      : 'text-[#CBD5E1] hover:text-[#F8FAFC]'
                  }`}
                >
                  Concluídos ({checklistItems.filter((i) => i.completed).length})
                </button>
              </div>
            </div>
          </div>

          {/* VISÃO SIMPLIFICADA E UNIFICADA DO CHECKLIST COM RISCO IMEDIATO E BARRA */}
          <UnifiedChecklistView
            title={`Checklist do Setor ${selectedSector} — ${currentMonthLabel}`}
            subtitle={
              isGestor
                ? 'Gestor: cadastre ou edite os pontos necessários. Colaboradores vão marcando.'
                : 'Colaborador: marque cada ponto à medida que concluir. O item fica riscado e a barra avança automaticamente.'
            }
            items={displayItems.map((item) => {
              const completedByUser =
                item.expand?.completed_by || allUsers.find((u) => u.id === item.completed_by)
              const formattedTime = formatCompletedAt(item.completed_at)
              return {
                id: item.id,
                text: item.title,
                description: item.description,
                sector: selectedSector,
                routineId: item.routine,
                routineTitle: item.expand?.routine?.title,
                completed: item.completed,
                completed_at: item.completed_at,
                completed_by: item.completed_by,
                completed_by_name: completedByUser
                  ? `${completedByUser.name}${formattedTime ? ` em ${formattedTime}` : ''}`
                  : formattedTime
                    ? `em ${formattedTime}`
                    : undefined,
              }
            })}
            isGestor={isGestor}
            onOpenHelp={(unifiedItem) => {
              setHelpActivity({
                title: unifiedItem.text,
                description: unifiedItem.description,
                sector: unifiedItem.sector || selectedSector,
                routineId: unifiedItem.routineId,
                routineTitle: unifiedItem.routineTitle,
              })
              setHelpModalOpen(true)
            }}
            onToggleItem={(unifiedItem) => {
              const originalItem = checklistItems.find((i) => i.id === unifiedItem.id)
              if (originalItem) {
                handleToggleItem(originalItem)
              }
            }}
            onAddItem={isGestor ? handleQuickAddItem : undefined}
            onRemoveItem={isGestor ? handleDeleteItem : undefined}
            loading={loading || !!togglingItemId}
            emptyMessage={`Nenhum ponto a fazer cadastrado para ${selectedSector} em ${currentMonthLabel}.`}
          />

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
          <TabsContent value="manager" className="space-y-6 pt-4 animate-fade-in pb-16 min-h-0">
            {/* Overview cards per sector */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {sectorSummaries.map((summary) => (
                <Card
                  key={summary.sector}
                  className={`border transition-all cursor-pointer ${
                    selectedSector === summary.sector
                      ? 'border-[#D4AF37] ring-2 ring-[#D4AF37]/20 bg-[#1B1F2A]'
                      : 'border-white/10 bg-[#161922] hover:border-white/20'
                  }`}
                  onClick={() => setSelectedSector(summary.sector)}
                >
                  <CardHeader className="p-4 pb-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#D4AF37]" />
                        <h4 className="font-bold text-[#F8FAFC]">Setor {summary.sector}</h4>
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
                      <span className="text-[#CBD5E1]">Conclusão no mês:</span>
                      <span className="text-base font-extrabold text-[#F8FAFC]">
                        {summary.percent}%
                      </span>
                    </div>
                    <Progress
                      value={summary.percent}
                      className="h-2 bg-white/10 [&>div]:bg-[#D4AF37]"
                    />
                    <div className="flex items-center justify-between text-[11px] text-[#CBD5E1] pt-1 gap-1.5 flex-wrap">
                      <span>{summary.completed} concluídas</span>
                      <span>{summary.total - summary.completed} pendentes</span>
                      <span className="font-bold text-[#F8FAFC]">{summary.total} total</span>
                    </div>{' '}
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Comprehensive Detail View for the selected Sector */}
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#F8FAFC]">
                    Detalhamento de Execução — Setor {selectedSector} ({currentMonthLabel})
                  </h3>
                  <p className="text-xs text-[#CBD5E1]">
                    Visão para o gestor: Quem fez e quem não fez cada item do checklist.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveView('checklist')}
                  className="text-xs font-semibold text-[#D4AF37] border-[#D4AF37]/40 bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20"
                >
                  Abrir no modo interativo
                </Button>
              </div>

              {/* Table / List showing each item, status, who completed and when */}
              <div className="bg-[#161922] rounded-xl border border-white/10 overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#0B0C11] border-b border-white/10 text-[#CBD5E1] font-bold uppercase tracking-wider text-[10px]">
                        <th className="p-3.5 pl-4">#</th>
                        <th className="p-3.5">Rotina / Tarefa</th>
                        <th className="p-3.5">Status</th>
                        <th className="p-3.5">Executado por</th>
                        <th className="p-3.5">Data / Hora</th>
                        <th className="p-3.5 pr-4 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {checklistItems.map((item, idx) => {
                        const user =
                          item.expand?.completed_by ||
                          allUsers.find((u) => u.id === item.completed_by)

                        return (
                          <tr
                            key={item.id}
                            className={`hover:bg-[#1B1F2A]/80 transition-colors ${
                              item.completed ? 'bg-emerald-500/5' : ''
                            }`}
                          >
                            <td className="p-3.5 pl-4 font-mono font-bold text-[#475569]">
                              {idx + 1}
                            </td>
                            <td className="p-3.5 font-medium text-[#F8FAFC] max-w-xs sm:max-w-md">
                              <div className="font-semibold text-[#F8FAFC]">{item.title}</div>
                              {item.description && (
                                <div className="text-[11px] text-[#CBD5E1] truncate mt-0.5">
                                  {item.description}
                                </div>
                              )}
                            </td>
                            <td className="p-3.5">
                              {item.completed ? (
                                <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 text-[11px] font-semibold gap-1">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Concluído
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="bg-amber-500/10 text-amber-400 border-amber-500/30 text-[11px] font-semibold gap-1"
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
                                  <span className="font-bold text-[#F8FAFC]">{user.name}</span>
                                </div>
                              ) : (
                                <span className="text-[#475569] italic">Não executado</span>
                              )}
                            </td>
                            <td className="p-3.5 text-[#CBD5E1]">
                              {formatCompletedAt(item.completed_at) || '—'}
                            </td>
                            <td className="p-3.5 pr-4 text-right">
                              <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setHelpActivity({
                                      title: item.title,
                                      description: item.description,
                                      sector: selectedSector,
                                      routineId: item.routine,
                                      routineTitle: item.expand?.routine?.title,
                                    })
                                    setHelpModalOpen(true)
                                  }}
                                  className="h-7 px-2 text-xs font-semibold text-indigo-300 border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 gap-1"
                                  title="Pedir ajuda à Íris"
                                >
                                  <Sparkles className="w-3 h-3 text-[#D4AF37]" />
                                  <span>Ajuda</span>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleToggleItem(item)}
                                  className="h-7 px-2 text-xs text-[#D4AF37] hover:text-[#F8FAFC] hover:bg-[#D4AF37]/10"
                                >
                                  {item.completed ? 'Desmarcar' : 'Marcar'}
                                </Button>
                              </div>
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
        <TabsContent value="routines" className="space-y-6 pt-4 animate-fade-in pb-16 min-h-0">
          <div className="bg-[#161922] rounded-xl border border-white/10 p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h3 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
                  <Settings2 className="w-5 h-5 text-[#D4AF37]" />
                  Template de Rotinas Recorrentes — Setor {selectedSector}
                </h3>
                <p className="text-xs text-[#CBD5E1]">
                  Estas são as tarefas padrão que alimentam automaticamente o checklist a cada novo
                  mês.
                </p>
              </div>

              <Button
                onClick={() => {
                  setRoutineToEdit(null)
                  setIsRoutineModalOpen(true)
                }}
                className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs font-semibold gap-1.5 shadow-xs shimmer-sheen"
              >
                <Plus className="w-4 h-4" />
                Adicionar Rotina ao Template
              </Button>
            </div>

            {/* List of active template routines */}
            <div className="divide-y divide-white/5">
              {routines.length === 0 ? (
                <div className="py-14 text-center text-[#CBD5E1] space-y-3 px-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#0B0C11] border border-white/10 flex items-center justify-center mx-auto text-[#CBD5E1]">
                    <Settings2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#F8FAFC]">
                      Nenhuma rotina cadastrada para {selectedSector}
                    </h4>
                    <p className="text-xs text-[#CBD5E1] max-w-sm mx-auto mt-0.5">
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
                    className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs h-8 gap-1.5 shimmer-sheen"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Cadastrar Primeira Rotina
                  </Button>
                </div>
              ) : (
                routines.map((r, index) => (
                  <div
                    key={r.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#1B1F2A] px-2 rounded-lg transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-[#0B0C11] border border-white/10 text-[#D4AF37] flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        {r.order || index + 1}
                      </span>
                      <div className="space-y-0.5">
                        <h5 className="text-sm font-bold text-[#F8FAFC]">{r.title}</h5>
                        {r.description && (
                          <p className="text-xs text-[#CBD5E1] leading-relaxed max-w-3xl">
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
                        className="h-8 text-xs font-semibold border-white/10 bg-[#0B0C11] text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-[#1B1F2A]"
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

      {/* Modal de Confirmação para Repetir Itens do Mês Anterior quando já existem itens */}
      <AlertDialog open={isRepeatConfirmOpen} onOpenChange={setIsRepeatConfirmOpen}>
        <AlertDialogContent className="bg-[#161922] border-white/10 text-[#F8FAFC] max-w-md">
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-amber-400 mb-1">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <AlertDialogTitle className="text-base font-bold text-[#F8FAFC]">
                O mês de {currentMonthLabel} já possui {repeatConflictCount} item(ns)
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-[#CBD5E1] leading-relaxed">
              Deseja importar os itens de <strong>{previousMonthInfo?.label}</strong> para{' '}
              <strong>{currentMonthLabel}</strong>? Os novos itens nascerão como{' '}
              <strong className="text-amber-400">pendentes</strong> (não concluídos) para nova
              execução. Itens com o mesmo título não serão duplicados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel
              disabled={isRepeatingMonth}
              className="border-white/10 bg-[#0B0C11] text-[#CBD5E1] hover:bg-[#1B1F2A] hover:text-[#F8FAFC] text-xs h-9"
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isRepeatingMonth}
              onClick={() => {
                if (previousMonthInfo) {
                  executeRepeatPreviousMonth(previousMonthInfo.yearMonth, previousMonthInfo.label)
                }
              }}
              className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-bold text-xs h-9 gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              {isRepeatingMonth ? 'Importando...' : 'Confirmar e Importar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modal do Agente de Ajuda Infolegis para atividades do Checklist */}
      {helpActivity && (
        <InfolegisHelpModal
          isOpen={helpModalOpen}
          onClose={() => {
            setHelpModalOpen(false)
            setHelpActivity(null)
          }}
          activityTitle={helpActivity.title}
          activityDescription={helpActivity.description}
          activitySector={helpActivity.sector}
          routineId={helpActivity.routineId}
          routineTitle={helpActivity.routineTitle}
        />
      )}
    </div>
  )
}
