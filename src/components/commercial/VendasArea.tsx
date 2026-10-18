import React, { useState, useEffect, useMemo } from 'react'
import {
  TrendingUp,
  Search,
  Plus,
  DollarSign,
  Calendar,
  Building2,
  Phone,
  User,
  ArrowRight,
  Edit2,
  Trash2,
  Layers,
  LayoutGrid,
  List,
  GripVertical,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Clock,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'
import { dealService, leadService } from '@/services/dataService'
import type { ComercialDealRecord, DealStage, LeadChannel, LeadRecord, UserRecord } from '@/types'

const STAGES: DealStage[] = [
  'Prospecção',
  'Qualificação',
  'Apresentação',
  'Proposta',
  'Negociação',
  'Ganha',
  'Perdida',
]

const CHANNELS: LeadChannel[] = [
  'WhatsApp',
  'Instagram',
  'Telefone',
  'Presencial',
  'Indicação',
  'Site / Outro',
]

interface StageConfig {
  title: DealStage
  badgeColor: string
  columnHeaderBg: string
  accentColor: string
  borderColor: string
}

const STAGE_CONFIGS: Record<DealStage, StageConfig> = {
  Prospecção: {
    title: 'Prospecção',
    badgeColor: 'bg-[#1B1F2A] text-[#A7ADBA] border-[#222736]',
    columnHeaderBg: 'bg-[#151821] text-[#F3F4F6] border-[#222736]',
    accentColor: 'border-l-[#A7ADBA]',
    borderColor: 'border-[#222736]',
  },
  Qualificação: {
    title: 'Qualificação',
    badgeColor: 'bg-[#3B82F6]/15 text-[#3B82F6] border-[#3B82F6]/30',
    columnHeaderBg: 'bg-[#151821] text-[#3B82F6] border-[#222736]',
    accentColor: 'border-l-[#3B82F6]',
    borderColor: 'border-[#222736]',
  },
  Apresentação: {
    title: 'Apresentação',
    badgeColor: 'bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/30',
    columnHeaderBg: 'bg-[#151821] text-[#D4AF37] border-[#222736]',
    accentColor: 'border-l-[#D4AF37]',
    borderColor: 'border-[#222736]',
  },
  Proposta: {
    title: 'Proposta',
    badgeColor: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30',
    columnHeaderBg: 'bg-[#151821] text-[#F59E0B] border-[#222736]',
    accentColor: 'border-l-[#F59E0B]',
    borderColor: 'border-[#222736]',
  },
  Negociação: {
    title: 'Negociação',
    badgeColor: 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/40',
    columnHeaderBg: 'bg-[#151821] text-[#D4AF37] border-[#222736]',
    accentColor: 'border-l-[#D4AF37]',
    borderColor: 'border-[#222736]',
  },
  Ganha: {
    title: 'Ganha',
    badgeColor: 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30',
    columnHeaderBg: 'bg-[#151821] text-[#10B981] border-[#222736]',
    accentColor: 'border-l-[#10B981]',
    borderColor: 'border-[#222736]',
  },
  Perdida: {
    title: 'Perdida',
    badgeColor: 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30',
    columnHeaderBg: 'bg-[#151821] text-[#EF4444] border-[#222736]',
    accentColor: 'border-l-[#EF4444]',
    borderColor: 'border-[#222736]',
  },
}

interface VendasAreaProps {
  currentUser: UserRecord | null
  allUsers: UserRecord[]
  isGestor: boolean
}

export const VendasArea: React.FC<VendasAreaProps> = ({ currentUser, allUsers, isGestor }) => {
  const { toast } = useToast()
  const [deals, setDeals] = useState<ComercialDealRecord[]>([])
  const [leads, setLeads] = useState<LeadRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState<string>('todos')
  const [sectorFilter, setSectorFilter] = useState<string>('todos')
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban')

  // Drag and drop states
  const [draggedDealId, setDraggedDealId] = useState<string | null>(null)
  const [dragOverStage, setDragOverStage] = useState<DealStage | null>(null)

  // Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editingDeal, setEditingDeal] = useState<ComercialDealRecord | null>(null)
  const [formTitle, setFormTitle] = useState('')
  const [formCustomerName, setFormCustomerName] = useState('')
  const [formCustomerContact, setFormCustomerContact] = useState('')
  const [formLeadId, setFormLeadId] = useState('')
  const [formStage, setFormStage] = useState<DealStage>('Proposta')
  const [formValue, setFormValue] = useState('')
  const [formChannel, setFormChannel] = useState<LeadChannel>('WhatsApp')
  const [formSector, setFormSector] = useState('Cursos')
  const [formExpectedDate, setFormExpectedDate] = useState('')
  const [formAssignee, setFormAssignee] = useState('')
  const [formNotes, setFormNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const loadData = async () => {
    try {
      setLoading(true)
      const [allDeals, allLeads] = await Promise.all([dealService.getAll(), leadService.getAll()])
      setDeals(allDeals)
      setLeads(allLeads)
    } catch (err) {
      console.error('Erro ao carregar dados de vendas:', err)
      toast({
        title: 'Erro ao carregar vendas',
        description: 'Não foi possível carregar as oportunidades comerciais.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const openCreateModal = (preselectedStage?: DealStage) => {
    setEditingDeal(null)
    setFormTitle('')
    setFormCustomerName('')
    setFormCustomerContact('')
    setFormLeadId('')
    setFormStage(preselectedStage || 'Prospecção')
    setFormValue('')
    setFormChannel('WhatsApp')
    setFormSector(currentUser?.sector || 'Cursos')
    setFormExpectedDate('')
    setFormAssignee(currentUser?.id || '')
    setFormNotes('')
    setModalOpen(true)
  }

  const openEditModal = (deal: ComercialDealRecord) => {
    setEditingDeal(deal)
    setFormTitle(deal.title)
    setFormCustomerName(deal.customer_name)
    setFormCustomerContact(deal.customer_contact || '')
    setFormLeadId(deal.lead || '')
    setFormStage(deal.stage)
    setFormValue(deal.value !== undefined ? String(deal.value) : '')
    setFormChannel(deal.channel || 'WhatsApp')
    setFormSector(deal.sector || 'Geral')
    setFormExpectedDate(deal.expected_close_date ? deal.expected_close_date.slice(0, 10) : '')
    setFormAssignee(deal.assignee || '')
    setFormNotes(deal.notes || '')
    setModalOpen(true)
  }

  const handleLeadSelected = (leadId: string) => {
    setFormLeadId(leadId)
    const selected = leads.find((l) => l.id === leadId)
    if (selected) {
      if (!formCustomerName) setFormCustomerName(selected.name)
      if (!formCustomerContact && selected.contact) setFormCustomerContact(selected.contact)
      if (!formTitle) setFormTitle(`Oportunidade - ${selected.company || selected.name}`)
      if (selected.value && !formValue) setFormValue(String(selected.value))
      if (selected.sector) setFormSector(selected.sector)
      if (selected.channel) setFormChannel(selected.channel)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formTitle.trim() || !formCustomerName.trim()) {
      toast({ title: 'Preencha os campos obrigatórios', variant: 'destructive' })
      return
    }

    try {
      setSaving(true)
      const payload: Partial<ComercialDealRecord> = {
        title: formTitle.trim(),
        customer_name: formCustomerName.trim(),
        customer_contact: formCustomerContact.trim() || undefined,
        lead: formLeadId || undefined,
        stage: formStage,
        value: formValue ? Number(formValue) : undefined,
        channel: formChannel,
        sector: formSector,
        expected_close_date: formExpectedDate
          ? new Date(formExpectedDate).toISOString()
          : undefined,
        assignee: formAssignee || undefined,
        notes: formNotes.trim() || undefined,
      }

      if (editingDeal) {
        await dealService.update(editingDeal.id, payload)
        toast({ title: 'Venda atualizada!' })
      } else {
        await dealService.create(payload)
        toast({ title: 'Oportunidade de venda registrada!' })
      }

      setModalOpen(false)
      loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar oportunidade',
        description: err.message,
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string, title: string) => {
    if (!confirm(`Deseja excluir a oportunidade "${title}"?`)) return
    try {
      await dealService.delete(id)
      toast({ title: 'Oportunidade excluída' })
      loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao excluir',
        description: err.message,
        variant: 'destructive',
      })
    }
  }

  // Mudança de etapa com Drag and Drop ou botões: atualização otimista + persistência + reversão em falha
  const handleStageChange = async (dealId: string, newStage: DealStage) => {
    const targetDeal = deals.find((d) => d.id === dealId)
    if (!targetDeal || targetDeal.stage === newStage) return

    const previousStage = targetDeal.stage

    // Atualização otimista
    setDeals((prev) => prev.map((d) => (d.id === dealId ? { ...d, stage: newStage } : d)))

    try {
      await dealService.update(dealId, { stage: newStage })
      if (newStage === 'Ganha') {
        toast({
          title: 'Venda Concluída com Sucesso! 🎉',
          description: `"${targetDeal.title}" marcada como Ganha.`,
        })
      } else {
        toast({
          title: `Etapa atualizada para ${newStage}`,
          description: `Venda "${targetDeal.title}" movida com sucesso.`,
        })
      }
    } catch (err: any) {
      // Reverter estado otimista
      setDeals((prev) => prev.map((d) => (d.id === dealId ? { ...d, stage: previousStage } : d)))
      toast({
        title: 'Erro ao atualizar etapa',
        description: err.message || 'Não foi possível mover a venda.',
        variant: 'destructive',
      })
    }
  }

  // Handlers HTML5 Drag and Drop
  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, dealId: string) => {
    e.dataTransfer.setData('text/plain', dealId)
    e.dataTransfer.effectAllowed = 'move'
    setDraggedDealId(dealId)
  }

  const handleDragEnd = () => {
    setDraggedDealId(null)
    setDragOverStage(null)
  }

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, stage: DealStage) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (dragOverStage !== stage) {
      setDragOverStage(stage)
    }
  }

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>, stage: DealStage) => {
    // Evita resetar se ainda estiver dentro de nós filhos da coluna
    if (e.currentTarget.contains(e.relatedTarget as Node)) return
    if (dragOverStage === stage) {
      setDragOverStage(null)
    }
  }

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>, targetStage: DealStage) => {
    e.preventDefault()
    setDragOverStage(null)
    const dealId = e.dataTransfer.getData('text/plain') || draggedDealId
    setDraggedDealId(null)
    if (!dealId) return
    await handleStageChange(dealId, targetStage)
  }

  const handleQuickAdvanceStage = async (deal: ComercialDealRecord) => {
    const currentIndex = STAGES.indexOf(deal.stage)
    if (currentIndex < STAGES.length - 2) {
      const nextStage = STAGES[currentIndex + 1]
      await handleStageChange(deal.id, nextStage)
    } else if (deal.stage !== 'Ganha') {
      await handleStageChange(deal.id, 'Ganha')
    }
  }

  const filtrados = useMemo(() => {
    return deals.filter((d) => {
      if (stageFilter !== 'todos' && d.stage !== stageFilter) return false
      if (sectorFilter !== 'todos' && d.sector?.toLowerCase() !== sectorFilter.toLowerCase())
        return false
      if (search.trim()) {
        const q = search.toLowerCase()
        const matchTitle = d.title.toLowerCase().includes(q)
        const matchCustomer = d.customer_name.toLowerCase().includes(q)
        const matchContact = d.customer_contact?.toLowerCase().includes(q)
        if (!matchTitle && !matchCustomer && !matchContact) return false
      }
      return true
    })
  }, [deals, stageFilter, sectorFilter, search])

  // Métricas reativas aos negócios filtrados/atuais
  const valorGanhos = useMemo(() => {
    return deals
      .filter((d) => d.stage === 'Ganha')
      .reduce((acc, curr) => acc + (curr.value || 0), 0)
  }, [deals])

  const valorEmAberto = useMemo(() => {
    return deals
      .filter((d) => d.stage !== 'Ganha' && d.stage !== 'Perdida')
      .reduce((acc, curr) => acc + (curr.value || 0), 0)
  }, [deals])

  const totalEmAndamento = useMemo(() => {
    return deals.filter((d) => d.stage !== 'Ganha' && d.stage !== 'Perdida').length
  }, [deals])

  const totalGanhas = useMemo(() => {
    return deals.filter((d) => d.stage === 'Ganha').length
  }, [deals])

  // Agrupamento por etapa para o Kanban
  const dealsByStage = useMemo(() => {
    const map: Record<DealStage, ComercialDealRecord[]> = {
      Prospecção: [],
      Qualificação: [],
      Apresentação: [],
      Proposta: [],
      Negociação: [],
      Ganha: [],
      Perdida: [],
    }
    for (const d of filtrados) {
      if (map[d.stage]) {
        map[d.stage].push(d)
      } else {
        map['Prospecção'].push(d)
      }
    }
    return map
  }, [filtrados])

  const formatCurrency = (val?: number) => {
    if (val === undefined || isNaN(val)) return 'R$ 0'
    return val.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    })
  }

  const getStageBadge = (stage: DealStage) => {
    const config = STAGE_CONFIGS[stage] || STAGE_CONFIGS['Prospecção']
    return (
      <Badge className={`${config.badgeColor}`}>
        {stage === 'Ganha' ? 'Venda Ganha 🎉' : stage}
      </Badge>
    )
  }

  return (
    <div className="space-y-3 sm:space-y-3.5">
      {/* 4 Cards de Métricas do Pipeline */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3.5 rounded-lg bg-[#151821] border border-[#222736]">
          <span className="text-[11px] font-medium text-[#A7ADBA] uppercase tracking-wider block">
            Em Andamento
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-xl sm:text-2xl font-black text-[#F3F4F6]">
              {totalEmAndamento}
            </span>
            <span className="text-[11px] text-[#A7ADBA] font-medium">pipeline</span>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-[#151821] border border-[#222736]">
          <span className="text-[11px] font-medium text-[#10B981] uppercase tracking-wider block">
            Vendas Ganhas
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-xl sm:text-2xl font-black text-[#10B981]">{totalGanhas}</span>
            <span className="text-[11px] text-[#10B981]/80 font-medium">contratos</span>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-[#151821] border border-[#222736]">
          <span className="text-[11px] font-medium text-[#D4AF37] uppercase tracking-wider block">
            Valor em Negociação
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-lg sm:text-xl font-black text-[#D4AF37] truncate">
              {formatCurrency(valorEmAberto)}
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-[#151821] border border-[#222736]">
          <span className="text-[11px] font-medium text-[#10B981] uppercase tracking-wider block">
            Receita Realizada
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-lg sm:text-xl font-black text-[#10B981] truncate">
              {formatCurrency(valorGanhos)}
            </span>
          </div>
        </div>
      </div>

      {/* Barra de Filtros, Alternância Kanban/Lista e Nova Venda */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-[#151821] p-2.5 rounded-lg border border-[#222736]">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#A7ADBA]" />
          <input
            placeholder="Buscar por título, cliente ou telefone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 h-8 text-xs rounded-lg bg-[#0B0C11] border border-[#222736] text-[#F3F4F6] placeholder:text-[#A7ADBA]/60 focus:border-[#D4AF37]/50 transition-colors"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
          {/* Alternância Kanban / Lista */}
          <div className="flex items-center bg-[#0B0C11] p-0.5 rounded-lg border border-[#222736] shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-[#151821] text-[#D4AF37] border border-[#222736]'
                  : 'text-[#A7ADBA] hover:text-[#F3F4F6]'
              }`}
              title="Visualização Kanban por Etapas"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#151821] text-[#D4AF37] border border-[#222736]'
                  : 'text-[#A7ADBA] hover:text-[#F3F4F6]'
              }`}
              title="Visualização em Lista"
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lista</span>
            </button>
          </div>

          {/* Filtro Etapa */}
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="h-8 px-2.5 rounded-lg border border-[#222736] bg-[#0B0C11] text-xs text-[#F3F4F6] font-medium cursor-pointer"
          >
            <option value="todos">Todas Etapas</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {/* Filtro Setor */}
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="h-8 px-2.5 rounded-lg border border-[#222736] bg-[#0B0C11] text-xs text-[#F3F4F6] font-medium cursor-pointer"
          >
            <option value="todos">Todos Setores</option>
            <option value="Administrativo">Administrativo</option>
            <option value="Cursos">Cursos</option>
            <option value="Contábil">Contábil</option>
            <option value="Fiscal">Fiscal</option>
            <option value="RH">RH</option>
          </select>

          <button
            type="button"
            onClick={() => openCreateModal()}
            className="text-xs h-8 px-3 bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold gap-1.5 shrink-0 inline-flex items-center rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Nova Venda</span>
          </button>
        </div>
      </div>
      {/* QUADRO KANBAN DE VENDAS */}
      {viewMode === 'kanban' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[#F8FAFC]">
                Quadro de Oportunidades (Pipeline)
              </h3>
              <span className="text-xs text-[#94A3B8]">
                • Arraste os cartões entre as colunas para atualizar a etapa
              </span>
            </div>
            <span className="text-xs text-[#94A3B8] font-medium">
              {filtrados.length} {filtrados.length === 1 ? 'oportunidade' : 'oportunidades'}
            </span>
          </div>

          {loading ? (
            <div className="p-16 text-center text-xs text-[#64748B] bg-[#161922] rounded-xl border border-white/10">
              Carregando pipeline de vendas...
            </div>
          ) : (
            <div className="overflow-x-auto pb-4 pt-1">
              <div className="flex gap-3 min-w-[1300px]">
                {STAGES.map((stage) => {
                  const stageDeals = dealsByStage[stage] || []
                  const config = STAGE_CONFIGS[stage]
                  const isOver = dragOverStage === stage
                  const stageTotalValue = stageDeals.reduce((sum, d) => sum + (d.value || 0), 0)

                  return (
                    <div
                      key={stage}
                      onDragOver={(e) => handleDragOver(e, stage)}
                      onDragLeave={(e) => handleDragLeave(e, stage)}
                      onDrop={(e) => handleDrop(e, stage)}
                      className={`flex-1 min-w-[210px] max-w-[280px] rounded-lg flex flex-col transition-all duration-150 ${
                        isOver
                          ? 'bg-[#151821] ring-2 ring-[#D4AF37] border-[#D4AF37]'
                          : 'bg-[#151821] border border-[#222736]'
                      }`}
                    >
                      {/* Cabeçalho da Coluna */}
                      <div
                        className={`p-3 rounded-t-lg border-b flex flex-col gap-1 ${config.columnHeaderBg}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs flex items-center gap-1.5 text-[#F3F4F6]">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                stage === 'Ganha'
                                  ? 'bg-[#10B981]'
                                  : stage === 'Perdida'
                                    ? 'bg-[#EF4444]'
                                    : 'bg-[#D4AF37]'
                              }`}
                            />
                            {stage}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1B1F2A] border border-[#222736] text-[#F3F4F6]">
                            {stageDeals.length}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-[#A7ADBA] font-medium">
                          <span>Subtotal:</span>
                          <span className="font-bold text-[#F3F4F6]">
                            {formatCurrency(stageTotalValue)}
                          </span>
                        </div>
                      </div>

                      {/* Lista de Cartões da Coluna */}
                      <div className="p-2 space-y-2.5 flex-1 min-h-[360px] max-h-[70vh] overflow-y-auto">
                        {stageDeals.length === 0 ? (
                          <div
                            className={`h-28 rounded-xl border border-dashed flex flex-col items-center justify-center p-3 text-center transition-colors ${
                              isOver
                                ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#D4AF37]'
                                : 'border-white/10 text-[#475569]'
                            }`}
                          >
                            <span className="text-[11px] font-medium">
                              {isOver ? 'Solte para mover aqui' : 'Nenhuma venda'}
                            </span>
                            <button
                              type="button"
                              onClick={() => openCreateModal(stage)}
                              className="text-[10px] text-[#D4AF37] hover:underline mt-1 font-semibold"
                            >
                              + Adicionar aqui
                            </button>
                          </div>
                        ) : (
                          stageDeals.map((deal) => {
                            const assignedUser = allUsers.find((u) => u.id === deal.assignee)
                            const isBeingDragged = draggedDealId === deal.id

                            return (
                              <div
                                key={deal.id}
                                draggable
                                onDragStart={(e) => handleDragStart(e, deal.id)}
                                onDragEnd={handleDragEnd}
                                className={`p-3 rounded-lg bg-[#1B1F2A] border border-[#222736] transition-all cursor-grab active:cursor-grabbing border-l-4 ${
                                  config.accentColor
                                } ${isBeingDragged ? 'opacity-40 scale-95' : 'opacity-100'}`}
                              >
                                {/* Barra Superior do Cartão */}
                                <div className="flex items-start justify-between gap-1 mb-1.5">
                                  <h4 className="font-bold text-xs text-[#F3F4F6] line-clamp-2 leading-tight">
                                    {deal.title}
                                  </h4>
                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(deal)}
                                      className="p-1 rounded text-[#64748B] hover:text-[#D4AF37] hover:bg-[#161922] transition-colors"
                                      title="Editar"
                                    >
                                      <Edit2 className="w-3 h-3" />
                                    </button>
                                    {(isGestor || deal.assignee === currentUser?.id) && (
                                      <button
                                        type="button"
                                        onClick={() => handleDelete(deal.id, deal.title)}
                                        className="p-1 rounded text-[#64748B] hover:text-rose-400 hover:bg-[#161922] transition-colors"
                                        title="Excluir"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Cliente / Lead */}
                                <div className="text-xs text-[#F3F4F6] font-semibold flex items-center gap-1.5 mb-1">
                                  <Building2 className="w-3.5 h-3.5 text-[#A7ADBA] shrink-0" />
                                  <span className="truncate">{deal.customer_name}</span>
                                </div>

                                {deal.customer_contact && (
                                  <div className="text-[11px] text-[#A7ADBA] flex items-center gap-1.5 mb-2 truncate">
                                    <Phone className="w-3 h-3 text-[#A7ADBA] shrink-0" />
                                    <span>{deal.customer_contact}</span>
                                  </div>
                                )}

                                {/* Valor da Oportunidade */}
                                <div className="mt-2 pt-2 border-t border-[#222736] flex items-center justify-between">
                                  <span className="text-[10px] text-[#A7ADBA] font-medium">
                                    Valor:
                                  </span>
                                  <span className="font-black text-xs text-[#10B981]">
                                    {formatCurrency(deal.value)}
                                  </span>
                                </div>

                                {/* Responsável e Tags */}
                                <div className="mt-1.5 pt-1.5 border-t border-white/5 flex items-center justify-between text-[10px] text-[#94A3B8] gap-1">
                                  <div
                                    className="flex items-center gap-1 truncate"
                                    title={assignedUser ? assignedUser.name : 'Não atribuído'}
                                  >
                                    <User className="w-3 h-3 text-[#64748B] shrink-0" />
                                    <span className="truncate font-medium text-[#CBD5E1]">
                                      {assignedUser ? assignedUser.name.split(' ')[0] : 'Sem resp.'}
                                    </span>
                                  </div>

                                  {deal.sector && (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] bg-[#1B1F2A] text-[#94A3B8] border border-white/10 shrink-0 font-medium">
                                      {deal.sector}
                                    </span>
                                  )}
                                </div>

                                {/* Mudança rápida de etapa pelo botão inferior */}
                                <div className="mt-2.5 pt-1.5 border-t border-white/5 flex items-center justify-between gap-1">
                                  <select
                                    value={deal.stage}
                                    onChange={(e) =>
                                      handleStageChange(deal.id, e.target.value as DealStage)
                                    }
                                    className="h-6 text-[10px] font-semibold text-[#CBD5E1] bg-[#0F111A] border border-white/10 rounded px-1.5 py-0 w-full focus:outline-hidden focus:ring-1 focus:ring-[#D4AF37]"
                                    title="Mover para outra etapa"
                                  >
                                    {STAGES.map((s) => (
                                      <option key={s} value={s}>
                                        → {s}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>

                      {/* Botão de adicionar no rodapé da coluna */}
                      <div className="p-2 border-t border-white/10 bg-[#0F111A]/60 rounded-b-xl">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openCreateModal(stage)}
                          className="w-full h-7 text-[11px] text-[#94A3B8] hover:text-[#D4AF37] hover:bg-[#1B1F2A] gap-1 font-semibold"
                        >
                          <Plus className="w-3 h-3" />
                          Adicionar {stage}
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VISÃO EM LISTA (Alternativa à visão Kanban) */}
      {viewMode === 'list' && (
        <div className="bg-[#161922] rounded-xl border border-white/10 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-white/5 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#F8FAFC]">Pipeline de Vendas (Visão Lista)</h3>
              <p className="text-xs text-[#94A3B8]">
                Acompanhamento detalhado em tabela com ações diretas
              </p>
            </div>
            <span className="text-xs text-[#94A3B8] font-medium">
              {filtrados.length} {filtrados.length === 1 ? 'oportunidade' : 'oportunidades'}
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-xs text-[#64748B]">
              Carregando oportunidades...
            </div>
          ) : filtrados.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#94A3B8] space-y-2">
              <TrendingUp className="w-8 h-8 text-[#475569] mx-auto" />
              <p className="font-semibold text-[#CBD5E1]">Nenhuma oportunidade encontrada</p>
              <p className="text-[#64748B] max-w-sm mx-auto">
                Crie uma nova oportunidade de venda ou converta leads captados diretamente para o
                pipeline.
              </p>
              <Button
                size="sm"
                onClick={() => openCreateModal()}
                className="text-xs mt-2 bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11]"
              >
                Cadastrar Oportunidade
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {filtrados.map((deal) => {
                const assignedUser = allUsers.find((u) => u.id === deal.assignee)
                return (
                  <div
                    key={deal.id}
                    className="p-4 hover:bg-[#1B1F2A]/60 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-[#F8FAFC]">{deal.title}</span>
                        {getStageBadge(deal.stage)}
                        {deal.channel && (
                          <Badge
                            variant="outline"
                            className="text-[10px] text-[#94A3B8] border-white/10"
                          >
                            Canal: {deal.channel}
                          </Badge>
                        )}
                        {deal.sector && (
                          <Badge
                            variant="outline"
                            className="text-[10px] text-[#94A3B8] border-white/10"
                          >
                            Setor {deal.sector}
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-[#94A3B8] flex-wrap">
                        <span className="font-semibold text-[#CBD5E1] flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-[#64748B]" />
                          Cliente: {deal.customer_name}
                        </span>
                        {deal.customer_contact && (
                          <span className="flex items-center gap-1 text-[#94A3B8]">
                            <Phone className="w-3.5 h-3.5 text-[#64748B]" />
                            {deal.customer_contact}
                          </span>
                        )}
                        {deal.value !== undefined && deal.value > 0 && (
                          <span className="font-bold text-emerald-400 flex items-center gap-1">
                            <DollarSign className="w-3.5 h-3.5" />
                            {formatCurrency(deal.value)}
                          </span>
                        )}
                        {deal.expected_close_date && (
                          <span className="flex items-center gap-1 text-[#64748B]">
                            <Calendar className="w-3.5 h-3.5" />
                            Previsão:{' '}
                            {new Date(deal.expected_close_date).toLocaleDateString('pt-BR')}
                          </span>
                        )}
                        {assignedUser && (
                          <span className="text-[#64748B]">
                            Vendedor:{' '}
                            <strong className="text-[#CBD5E1]">{assignedUser.name}</strong>
                          </span>
                        )}
                      </div>

                      {deal.notes && (
                        <p className="text-xs text-[#94A3B8] italic line-clamp-1">
                          &quot;{deal.notes}&quot;
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {deal.stage !== 'Ganha' && deal.stage !== 'Perdida' && (
                        <Button
                          size="sm"
                          onClick={() => handleQuickAdvanceStage(deal)}
                          className="text-xs h-8 bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] gap-1"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          {deal.stage === 'Negociação' ? 'Concluir Venda' : 'Avançar Etapa'}
                        </Button>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditModal(deal)}
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-[#D4AF37] hover:bg-[#1B1F2A] transition-colors"
                        title="Editar Venda"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>

                      {(isGestor || deal.assignee === currentUser?.id) && (
                        <button
                          type="button"
                          onClick={() => handleDelete(deal.id, deal.title)}
                          className="p-1.5 rounded-lg text-[#64748B] hover:text-rose-400 hover:bg-[#1B1F2A] transition-colors"
                          title="Excluir Oportunidade"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Criar/Editar Venda */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#161922] rounded-xl max-w-md w-full shadow-2xl border border-white/10 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-[#1B1F2A]/60">
              <h3 className="text-sm font-bold text-[#F8FAFC]">
                {editingDeal ? 'Editar Oportunidade' : 'Nova Oportunidade de Venda'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-[#64748B] hover:text-[#F8FAFC] text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="p-4 space-y-3.5 overflow-y-auto">
              {!editingDeal && leads.length > 0 && (
                <div>
                  <label className="text-xs font-semibold text-[#D4AF37] block mb-1">
                    Vincular a um Lead Existente (Opcional)
                  </label>
                  <select
                    value={formLeadId}
                    onChange={(e) => handleLeadSelected(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4AF37]/30 bg-[#0B0C11] text-xs text-[#F8FAFC] font-medium"
                  >
                    <option value="">Selecione um lead para preenchimento rápido...</option>
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} {l.company ? `(${l.company})` : ''} - {l.stage}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                  Título da Oportunidade / Proposta *
                </label>
                <Input
                  required
                  placeholder="Ex: Contrato Gestão Cursos 2025"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                  Nome do Cliente / Empresa *
                </label>
                <Input
                  required
                  placeholder="Ex: Instituto Educar ou Dra. Patrícia"
                  value={formCustomerName}
                  onChange={(e) => setFormCustomerName(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                  Telefone / WhatsApp / E-mail de Contato
                </label>
                <Input
                  placeholder="Ex: (11) 98765-4321"
                  value={formCustomerContact}
                  onChange={(e) => setFormCustomerContact(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Etapa Atual
                  </label>
                  <select
                    value={formStage}
                    onChange={(e) => setFormStage(e.target.value as DealStage)}
                    className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#0B0C11] text-xs text-[#F8FAFC] font-medium"
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Valor da Venda (R$)
                  </label>
                  <Input
                    type="number"
                    placeholder="Ex: 12000"
                    value={formValue}
                    onChange={(e) => setFormValue(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Canal Comercial
                  </label>
                  <select
                    value={formChannel}
                    onChange={(e) => setFormChannel(e.target.value as LeadChannel)}
                    className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#0B0C11] text-xs text-[#F8FAFC] font-medium"
                  >
                    {CHANNELS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Setor Envolvido
                  </label>
                  <select
                    value={formSector}
                    onChange={(e) => setFormSector(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#0B0C11] text-xs text-[#F8FAFC] font-medium"
                  >
                    <option value="Administrativo">Administrativo</option>
                    <option value="Cursos">Cursos</option>
                    <option value="Contábil">Contábil</option>
                    <option value="Fiscal">Fiscal</option>
                    <option value="RH">RH</option>
                    <option value="Geral">Geral</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Previsão de Fechamento
                  </label>
                  <Input
                    type="date"
                    value={formExpectedDate}
                    onChange={(e) => setFormExpectedDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Vendedor Responsável
                  </label>
                  <select
                    value={formAssignee}
                    onChange={(e) => setFormAssignee(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#0B0C11] text-xs text-[#F8FAFC] font-medium"
                  >
                    <option value="">Não atribuído</option>
                    {allUsers.map((u) => {
                      const uSecs =
                        Array.isArray(u.setores) && u.setores.length > 0
                          ? u.setores.join(', ')
                          : u.sector || 'Geral'
                      return (
                        <option key={u.id} value={u.id}>
                          {u.name} ({uSecs})
                        </option>
                      )
                    })}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                  Notas / Condições da Negociação
                </label>
                <textarea
                  rows={3}
                  placeholder="Itens da proposta, desconto negociado, forma de pagamento, prazo de entrega..."
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-white/10 bg-[#0B0C11] text-[#F8FAFC] text-xs focus:ring-2 focus:ring-[#D4AF37] focus:outline-hidden"
                />
              </div>

              <div className="pt-2 border-t border-white/10 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                  className="text-xs border-white/10 bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  size="sm"
                  className="text-xs bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11]"
                >
                  {saving ? 'Salvando...' : editingDeal ? 'Atualizar Venda' : 'Registrar Venda'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
