import React, { useState, useEffect, useMemo } from 'react'
import {
  TrendingUp,
  Search,
  Plus,
  DollarSign,
  Calendar,
  Building2,
  Phone,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  ArrowRight,
  Edit2,
  Trash2,
  Briefcase,
  Layers,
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

  const openCreateModal = () => {
    setEditingDeal(null)
    setFormTitle('')
    setFormCustomerName('')
    setFormCustomerContact('')
    setFormLeadId('')
    setFormStage('Proposta')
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

  const handleQuickAdvanceStage = async (deal: ComercialDealRecord) => {
    const currentIndex = STAGES.indexOf(deal.stage)
    if (currentIndex < STAGES.length - 2) {
      // Avança para a próxima etapa normal
      const nextStage = STAGES[currentIndex + 1]
      try {
        await dealService.update(deal.id, { stage: nextStage })
        toast({ title: `Avançado para ${nextStage}!` })
        loadData()
      } catch (err: any) {
        toast({
          title: 'Erro ao atualizar etapa',
          description: err.message,
          variant: 'destructive',
        })
      }
    } else if (deal.stage !== 'Ganha') {
      try {
        await dealService.update(deal.id, { stage: 'Ganha' })
        toast({ title: 'Venda Concluída com Sucesso! 🎉' })
        loadData()
      } catch (err: any) {
        toast({
          title: 'Erro ao finalizar venda',
          description: err.message,
          variant: 'destructive',
        })
      }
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

  const getStageBadge = (stage: DealStage) => {
    switch (stage) {
      case 'Prospecção':
        return <Badge className="bg-slate-100 text-slate-700 border-slate-200">Prospecção</Badge>
      case 'Qualificação':
        return <Badge className="bg-blue-50 text-blue-700 border-blue-200">Qualificação</Badge>
      case 'Apresentação':
        return (
          <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200">Apresentação</Badge>
        )
      case 'Proposta':
        return <Badge className="bg-purple-50 text-purple-700 border-purple-200">Proposta</Badge>
      case 'Negociação':
        return <Badge className="bg-amber-50 text-amber-700 border-amber-200">Negociação</Badge>
      case 'Ganha':
        return (
          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">
            Venda Ganha 🎉
          </Badge>
        )
      case 'Perdida':
        return <Badge className="bg-rose-50 text-rose-700 border-rose-200">Perdida</Badge>
    }
  }

  return (
    <div className="space-y-5">
      {/* Cards de Métricas de Vendas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Vendas em Andamento
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-slate-900">
              {deals.filter((d) => d.stage !== 'Ganha' && d.stage !== 'Perdida').length}
            </span>
            <span className="text-xs text-slate-400 font-medium">pipeline</span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
          <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider block">
            Vendas Ganhas (Fechadas)
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-emerald-600">
              {deals.filter((d) => d.stage === 'Ganha').length}
            </span>
            <span className="text-xs text-emerald-600/80 font-medium">contratos</span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
          <span className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wider block">
            Valor em Negociação
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl sm:text-2xl font-black text-indigo-700 truncate">
              {valorEmAberto.toLocaleString('pt-BR', {
                style: 'currency',
                currency: 'BRL',
                maximumFractionDigits: 0,
              })}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
          <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider block">
            Receita Realizada (Ganha)
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl sm:text-2xl font-black text-emerald-700 truncate">
              {valorGanhos.toLocaleString('pt-BR', {
                style: 'currency',
                currency: 'BRL',
                maximumFractionDigits: 0,
              })}
            </span>
          </div>
        </div>
      </div>

      {/* Barra de Filtros e Nova Venda */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Buscar por título, cliente ou telefone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          {/* Filtro Etapa */}
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-medium"
          >
            <option value="todos">Todas as Etapas</option>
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
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-medium"
          >
            <option value="todos">Todos os Setores</option>
            <option value="Administrativo">Administrativo</option>
            <option value="Cursos">Cursos</option>
            <option value="Contábil">Contábil</option>
            <option value="Fiscal">Fiscal</option>
            <option value="RH">RH</option>
          </select>

          <Button
            size="sm"
            onClick={openCreateModal}
            className="text-xs h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1.5 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova Oportunidade
          </Button>
        </div>
      </div>

      {/* Lista de Vendas */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Pipeline de Vendas & Oportunidades</h3>
            <p className="text-xs text-slate-500">
              Acompanhamento de propostas, fechamentos e conversão comercial
            </p>
          </div>
          <span className="text-xs text-slate-500 font-medium">
            {filtrados.length} {filtrados.length === 1 ? 'oportunidade' : 'oportunidades'}
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">Carregando oportunidades...</div>
        ) : filtrados.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 space-y-2">
            <TrendingUp className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="font-semibold text-slate-700">Nenhuma oportunidade encontrada</p>
            <p className="text-slate-400 max-w-sm mx-auto">
              Crie uma nova oportunidade de venda ou converta leads captados diretamente para o
              pipeline.
            </p>
            <Button
              size="sm"
              onClick={openCreateModal}
              className="text-xs mt-2 bg-emerald-600 text-white"
            >
              Cadastrar Oportunidade
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtrados.map((deal) => {
              const assignedUser = allUsers.find((u) => u.id === deal.assignee)
              return (
                <div
                  key={deal.id}
                  className="p-4 hover:bg-slate-50/80 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-slate-900">{deal.title}</span>
                      {getStageBadge(deal.stage)}
                      {deal.channel && (
                        <Badge
                          variant="outline"
                          className="text-[10px] text-slate-600 border-slate-200"
                        >
                          Canal: {deal.channel}
                        </Badge>
                      )}
                      {deal.sector && (
                        <Badge
                          variant="outline"
                          className="text-[10px] text-slate-600 border-slate-200"
                        >
                          Setor {deal.sector}
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                      <span className="font-semibold text-slate-700 flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        Cliente: {deal.customer_name}
                      </span>
                      {deal.customer_contact && (
                        <span className="flex items-center gap-1 text-slate-500">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {deal.customer_contact}
                        </span>
                      )}
                      {deal.value !== undefined && deal.value > 0 && (
                        <span className="font-bold text-emerald-700 flex items-center gap-1">
                          <DollarSign className="w-3.5 h-3.5" />
                          {deal.value.toLocaleString('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                          })}
                        </span>
                      )}
                      {deal.expected_close_date && (
                        <span className="flex items-center gap-1 text-slate-400">
                          <Calendar className="w-3.5 h-3.5" />
                          Previsão: {new Date(deal.expected_close_date).toLocaleDateString('pt-BR')}
                        </span>
                      )}
                      {assignedUser && (
                        <span className="text-slate-400">
                          Vendedor: <strong className="text-slate-700">{assignedUser.name}</strong>
                        </span>
                      )}
                    </div>

                    {deal.notes && (
                      <p className="text-xs text-slate-600 italic line-clamp-1">
                        &quot;{deal.notes}&quot;
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {deal.stage !== 'Ganha' && deal.stage !== 'Perdida' && (
                      <Button
                        size="sm"
                        onClick={() => handleQuickAdvanceStage(deal)}
                        className="text-xs h-8 bg-indigo-600 hover:bg-indigo-700 text-white gap-1"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        {deal.stage === 'Negociação' ? 'Concluir Venda' : 'Avançar Etapa'}
                      </Button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(deal)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 transition-colors"
                      title="Editar Venda"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>

                    {(isGestor || deal.assignee === currentUser?.id) && (
                      <button
                        type="button"
                        onClick={() => handleDelete(deal.id, deal.title)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 transition-colors"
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

      {/* Modal Criar/Editar Venda */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">
                {editingDeal ? 'Editar Oportunidade' : 'Nova Oportunidade de Venda'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="p-4 space-y-3.5 overflow-y-auto">
              {!editingDeal && leads.length > 0 && (
                <div>
                  <label className="text-xs font-semibold text-indigo-700 block mb-1">
                    Vincular a um Lead Existente (Opcional)
                  </label>
                  <select
                    value={formLeadId}
                    onChange={(e) => handleLeadSelected(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-indigo-200 bg-indigo-50/40 text-xs text-slate-800 font-medium"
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
                <label className="text-xs font-semibold text-slate-700 block mb-1">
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
                <label className="text-xs font-semibold text-slate-700 block mb-1">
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
                <label className="text-xs font-semibold text-slate-700 block mb-1">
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
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Etapa Atual
                  </label>
                  <select
                    value={formStage}
                    onChange={(e) => setFormStage(e.target.value as DealStage)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 font-medium"
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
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
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Canal Comercial
                  </label>
                  <select
                    value={formChannel}
                    onChange={(e) => setFormChannel(e.target.value as LeadChannel)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 font-medium"
                  >
                    {CHANNELS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Setor Envolvido
                  </label>
                  <select
                    value={formSector}
                    onChange={(e) => setFormSector(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 font-medium"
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
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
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
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Vendedor Responsável
                  </label>
                  <select
                    value={formAssignee}
                    onChange={(e) => setFormAssignee(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 font-medium"
                  >
                    <option value="">Não atribuído</option>
                    {allUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.sector || 'Geral'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Notas / Condições da Negociação
                </label>
                <textarea
                  rows={3}
                  placeholder="Itens da proposta, desconto negociado, forma de pagamento, prazo de entrega..."
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                  className="text-xs"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  size="sm"
                  className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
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
