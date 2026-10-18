import React, { useState, useEffect, useMemo } from 'react'
import {
  UserCheck,
  Search,
  Plus,
  Filter,
  Phone,
  Mail,
  Building2,
  Calendar,
  DollarSign,
  Tag,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowRight,
  Edit2,
  Trash2,
  ChevronDown,
  Instagram,
  MessageSquare,
  Activity,
  Flame,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'
import { leadService } from '@/services/dataService'
import type { LeadRecord, LeadStage, LeadChannel, LeadStatus, UserRecord } from '@/types'

const STAGES: LeadStage[] = [
  'Novo Lead',
  'Contato Feito',
  'Proposta',
  'Negociação',
  'Fechado/Ganho',
  'Fechado/Perdido',
]

const CHANNELS: LeadChannel[] = [
  'WhatsApp',
  'Instagram',
  'Telefone',
  'Presencial',
  'Indicação',
  'Site / Outro',
]

const STATUS_LIST: LeadStatus[] = [
  'Novo',
  'Em Atendimento',
  'Qualificado',
  'Convertido em Venda',
  'Perdido',
  'Inativo',
]

interface LeadsAreaProps {
  currentUser: UserRecord | null
  allUsers: UserRecord[]
  isGestor: boolean
  onConvertToDeal?: (lead: LeadRecord) => void
}

export const LeadsArea: React.FC<LeadsAreaProps> = ({
  currentUser,
  allUsers,
  isGestor,
  onConvertToDeal,
}) => {
  const { toast } = useToast()
  const [leads, setLeads] = useState<LeadRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState<string>('todos')
  const [channelFilter, setChannelFilter] = useState<string>('todos')
  const [sectorFilter, setSectorFilter] = useState<string>('todos')

  // Modal de Criar / Editar
  const [modalOpen, setModalOpen] = useState(false)
  const [editingLead, setEditingLead] = useState<LeadRecord | null>(null)
  const [formName, setFormName] = useState('')
  const [formCompany, setFormCompany] = useState('')
  const [formContact, setFormContact] = useState('')
  const [formStage, setFormStage] = useState<LeadStage>('Novo Lead')
  const [formChannel, setFormChannel] = useState<LeadChannel>('WhatsApp')
  const [formStatus, setFormStatus] = useState<LeadStatus>('Novo')
  const [formValue, setFormValue] = useState<string>('')
  const [formSector, setFormSector] = useState<string>('Cursos')
  const [formAssignee, setFormAssignee] = useState<string>('')
  const [formDeadline, setFormDeadline] = useState<string>('')
  const [formNotes, setFormNotes] = useState<string>('')
  const [formIgUsername, setFormIgUsername] = useState<string>('')
  const [saving, setSaving] = useState(false)

  const loadLeads = async () => {
    try {
      setLoading(true)
      const data = await leadService.getAll()
      setLeads(data)
    } catch (err) {
      console.error('Erro ao carregar leads:', err)
      toast({
        title: 'Erro ao carregar leads',
        description: 'Não foi possível carregar a base de leads.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLeads()
  }, [])

  const openCreateModal = () => {
    setEditingLead(null)
    setFormName('')
    setFormCompany('')
    setFormContact('')
    setFormStage('Novo Lead')
    setFormChannel('WhatsApp')
    setFormStatus('Novo')
    setFormValue('')
    setFormSector(currentUser?.sector || 'Cursos')
    setFormAssignee(currentUser?.id || '')
    setFormDeadline('')
    setFormNotes('')
    setFormIgUsername('')
    setModalOpen(true)
  }

  const openEditModal = (lead: LeadRecord) => {
    setEditingLead(lead)
    setFormName(lead.name)
    setFormCompany(lead.company || '')
    setFormContact(lead.contact || '')
    setFormStage(lead.stage)
    setFormChannel(lead.channel || 'WhatsApp')
    setFormStatus(lead.status || 'Em Atendimento')
    setFormValue(lead.value !== undefined ? String(lead.value) : '')
    setFormSector(lead.sector || 'Geral')
    setFormAssignee(lead.assignee || '')
    setFormDeadline(lead.deadline ? lead.deadline.slice(0, 10) : '')
    setFormNotes(lead.notes || '')
    setFormIgUsername(lead.instagram_username || '')
    setModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formName.trim()) {
      toast({ title: 'Nome obrigatório', variant: 'destructive' })
      return
    }

    try {
      setSaving(true)
      const payload: Partial<LeadRecord> = {
        name: formName.trim(),
        company: formCompany.trim() || undefined,
        contact: formContact.trim() || undefined,
        stage: formStage,
        channel: formChannel,
        status: formStatus,
        value: formValue ? Number(formValue) : undefined,
        sector: formSector,
        assignee: formAssignee || undefined,
        deadline: formDeadline ? new Date(formDeadline).toISOString() : undefined,
        notes: formNotes.trim() || undefined,
        instagram_username: formIgUsername.trim() || undefined,
      }

      if (editingLead) {
        await leadService.update(editingLead.id, payload)
        toast({ title: 'Lead atualizado com sucesso!' })
      } else {
        await leadService.create(payload)
        toast({ title: 'Lead captado cadastrado com sucesso!' })
      }

      setModalOpen(false)
      loadLeads()
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar lead',
        description: err.message || 'Falha ao comunicar com o servidor.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Deseja remover o lead "${name}"?`)) return
    try {
      await leadService.delete(id)
      toast({ title: 'Lead removido' })
      loadLeads()
    } catch (err: any) {
      toast({
        title: 'Erro ao excluir',
        description: err.message,
        variant: 'destructive',
      })
    }
  }

  const filtrados = useMemo(() => {
    return leads.filter((item) => {
      if (stageFilter !== 'todos' && item.stage !== stageFilter) return false
      if (channelFilter !== 'todos' && item.channel !== channelFilter) return false
      if (sectorFilter !== 'todos' && item.sector?.toLowerCase() !== sectorFilter.toLowerCase())
        return false
      if (search.trim()) {
        const q = search.toLowerCase()
        const matchName = item.name.toLowerCase().includes(q)
        const matchCompany = item.company?.toLowerCase().includes(q)
        const matchContact = item.contact?.toLowerCase().includes(q)
        if (!matchName && !matchCompany && !matchContact) return false
      }
      return true
    })
  }, [leads, stageFilter, channelFilter, sectorFilter, search])

  const getStageBadge = (stage: LeadStage) => {
    switch (stage) {
      case 'Novo Lead':
        return <Badge className="bg-blue-50 text-blue-700 border-blue-200">Novo Lead</Badge>
      case 'Contato Feito':
        return <Badge className="bg-sky-50 text-sky-700 border-sky-200">Contato Feito</Badge>
      case 'Proposta':
        return <Badge className="bg-purple-50 text-purple-700 border-purple-200">Proposta</Badge>
      case 'Negociação':
        return <Badge className="bg-amber-50 text-amber-700 border-amber-200">Negociação</Badge>
      case 'Fechado/Ganho':
        return <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">Ganho 🎉</Badge>
      case 'Fechado/Perdido':
        return <Badge className="bg-rose-50 text-rose-700 border-rose-200">Perdido</Badge>
      default:
        return <Badge variant="outline">{stage}</Badge>
    }
  }

  return (
    <div className="space-y-3 sm:space-y-3.5">
      {/* Cards de Métricas de Leads */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3.5 rounded-lg bg-[#151821] border border-[#222736]">
          <span className="text-[11px] font-medium text-[#A7ADBA] uppercase tracking-wider block">
            Total de Leads
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-xl sm:text-2xl font-black text-[#F3F4F6]">{leads.length}</span>
            <span className="text-[11px] text-[#A7ADBA] font-medium">cadastrados</span>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-[#151821] border border-[#222736]">
          <span className="text-[11px] font-medium text-[#E2C06B] uppercase tracking-wider block">
            Em Proposta / Negociação
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-xl sm:text-2xl font-black text-[#E2C06B]">
              {leads.filter((l) => l.stage === 'Proposta' || l.stage === 'Negociação').length}
            </span>
            <span className="text-[11px] text-[#A7ADBA] font-medium">aquecidos</span>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-[#151821] border border-[#222736]">
          <span className="text-[11px] font-medium text-[#10B981] uppercase tracking-wider block">
            Fechados / Ganhos
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-xl sm:text-2xl font-black text-[#10B981]">
              {leads.filter((l) => l.stage === 'Fechado/Ganho').length}
            </span>
            <span className="text-[11px] text-[#10B981]/80 font-medium">convertidos</span>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-[#151821] border border-[#222736]">
          <span className="text-[11px] font-medium text-[#3B82F6] uppercase tracking-wider block">
            Valor em Pipeline
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-lg sm:text-xl font-black text-[#F3F4F6] truncate">
              {leads
                .reduce((acc, curr) => acc + (curr.value || 0), 0)
                .toLocaleString('pt-BR', {
                  style: 'currency',
                  currency: 'BRL',
                  maximumFractionDigits: 0,
                })}
            </span>
          </div>
        </div>
      </div>

      {/* Barra de Filtros e Novo Lead */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-[#151821] p-2.5 rounded-lg border border-[#222736]">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#A7ADBA]" />
          <input
            placeholder="Buscar por nome, empresa ou contato..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 h-8 text-xs rounded-lg bg-[#0B0C11] border border-[#222736] text-[#F3F4F6] placeholder:text-[#A7ADBA]/60 focus:border-[#E2C06B]/50 transition-colors"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
          {/* Filtro Etapa */}
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="h-8 px-2.5 rounded-lg border border-[#222736] bg-[#0B0C11] text-xs text-[#F3F4F6] font-medium cursor-pointer"
          >
            <option value="todos">Todas as Etapas</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {/* Filtro Canal de Origem */}
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="h-8 px-2.5 rounded-lg border border-[#222736] bg-[#0B0C11] text-xs text-[#F3F4F6] font-medium cursor-pointer"
          >
            <option value="todos">Todos Canais</option>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={openCreateModal}
            className="text-xs h-8 px-3 bg-[#E2C06B] hover:bg-[#B8962E] text-[#0B0C11] font-semibold gap-1.5 shrink-0 inline-flex items-center rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Cadastrar Lead</span>
          </button>
        </div>
      </div>

      {/* Tabela / Lista de Leads */}
      <div className="bg-[#151821] rounded-lg border border-[#222736] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#222736] flex items-center justify-between">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#F3F4F6]">Base de Leads Captados</h3>
            <p className="text-[11px] text-[#A7ADBA]">
              Prospects e contatos integrados aos canais de entrada
            </p>
          </div>
          <span className="text-[11px] text-[#A7ADBA] font-medium">
            {filtrados.length} {filtrados.length === 1 ? 'lead' : 'leads'}
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-[#64748B]">Carregando leads...</div>
        ) : filtrados.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#94A3B8] space-y-2">
            <UserCheck className="w-8 h-8 text-[#475569] mx-auto" />
            <p className="font-semibold text-[#CBD5E1]">Nenhum lead encontrado</p>
            <p className="text-[#64748B] max-w-sm mx-auto">
              Cadastre novos contatos ou utilize a Secretária Infolegis para registrar oportunidades
              captadas.
            </p>
            <Button
              size="sm"
              onClick={openCreateModal}
              className="text-xs mt-2 bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11]"
            >
              Cadastrar Primeiro Lead
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-[#222736]">
            {filtrados.map((lead) => {
              const assignedUser = allUsers.find((u) => u.id === lead.assignee)
              return (
                <div
                  key={lead.id}
                  className="p-3 sm:px-4 sm:py-3 hover:bg-[#1B1F2A]/60 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-[#F3F4F6]">{lead.name}</span>
                      {lead.company && (
                        <span className="text-xs font-semibold text-[#A7ADBA] bg-[#1B1F2A] border border-[#222736] px-2 py-0.5 rounded flex items-center gap-1">
                          <Building2 className="w-3 h-3 text-[#A7ADBA]/60" />
                          {lead.company}
                        </span>
                      )}
                      {getStageBadge(lead.stage)}
                      {lead.channel && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            lead.channel === 'WhatsApp'
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                              : lead.channel === 'Instagram'
                                ? 'bg-pink-500/10 text-pink-400 border-pink-500/20'
                                : 'bg-[#1B1F2A] text-[#CBD5E1] border-white/10'
                          }`}
                        >
                          {lead.channel === 'WhatsApp' ? (
                            <MessageSquare className="w-3 h-3 text-emerald-400" />
                          ) : lead.channel === 'Instagram' ? (
                            <Instagram className="w-3 h-3 text-pink-400" />
                          ) : null}
                          {lead.channel}
                        </span>
                      )}
                      {lead.status && (
                        <Badge variant="secondary" className="text-[10px]">
                          {lead.status}
                        </Badge>
                      )}
                      {Boolean(lead.interaction_count && lead.interaction_count > 0) && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                          <Activity className="w-3 h-3 text-indigo-400" />
                          {lead.interaction_count}{' '}
                          {lead.interaction_count === 1 ? 'interação' : 'interações'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-[#94A3B8] flex-wrap">
                      {lead.contact && (
                        <span className="flex items-center gap-1 font-mono text-[#94A3B8]">
                          {lead.channel === 'Instagram' || lead.instagram_username ? (
                            <Instagram className="w-3.5 h-3.5 text-pink-500" />
                          ) : (
                            <Phone className="w-3.5 h-3.5 text-emerald-500" />
                          )}
                          {lead.contact}
                        </span>
                      )}
                      {lead.value !== undefined && lead.value > 0 && (
                        <span className="font-semibold text-emerald-400 flex items-center gap-1">
                          <DollarSign className="w-3.5 h-3.5" />
                          {lead.value.toLocaleString('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                          })}
                        </span>
                      )}
                      {lead.sector && <span className="text-[#64748B]">Setor: {lead.sector}</span>}
                      {assignedUser && (
                        <span className="text-[#64748B]">
                          Responsável:{' '}
                          <strong className="text-[#CBD5E1]">{assignedUser.name}</strong>
                        </span>
                      )}
                      {lead.last_interaction_at && (
                        <span className="text-[11px] text-indigo-400 font-medium flex items-center gap-1 bg-indigo-500/10 px-2 py-0.5 rounded-md">
                          <Clock className="w-3 h-3 text-indigo-400" />
                          Última interação (
                          {lead.last_interaction_channel || lead.channel || 'Canal'}):{' '}
                          {new Date(lead.last_interaction_at).toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
                    </div>

                    {lead.last_interaction_text && (
                      <p className="text-[11px] text-[#CBD5E1] bg-[#0F111A] p-2 rounded-lg border border-white/10 line-clamp-2">
                        <strong className="text-[#94A3B8] font-semibold">Mensagem recente: </strong>
                        &quot;{lead.last_interaction_text}&quot;
                      </p>
                    )}

                    {lead.notes && (
                      <p className="text-xs text-[#94A3B8] italic line-clamp-1">
                        &quot;{lead.notes}&quot;
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {onConvertToDeal && lead.stage !== 'Fechado/Ganho' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onConvertToDeal(lead)}
                        className="text-xs h-8 text-indigo-400 border-indigo-500/30 hover:bg-indigo-500/10 gap-1"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        Criar Venda
                      </Button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(lead)}
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-indigo-400 hover:bg-[#1B1F2A] transition-colors"
                      title="Editar Lead"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>

                    {(isGestor || lead.assignee === currentUser?.id) && (
                      <button
                        type="button"
                        onClick={() => handleDelete(lead.id, lead.name)}
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-rose-400 hover:bg-[#1B1F2A] transition-colors"
                        title="Excluir Lead"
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

      {/* Modal Criar/Editar Lead */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#161922] rounded-xl max-w-md w-full shadow-2xl border border-white/10 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-[#1B1F2A]/60">
              <h3 className="text-sm font-bold text-[#F8FAFC]">
                {editingLead ? 'Editar Lead' : 'Cadastrar Novo Lead'}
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
              <div>
                <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                  Nome do Lead / Contato *
                </label>
                <Input
                  required
                  placeholder="Ex: Carlos Eduardo ou Dra. Ana"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                  Empresa / Razão Social
                </label>
                <Input
                  placeholder="Ex: Viação Horizonte Sul Ltda"
                  value={formCompany}
                  onChange={(e) => setFormCompany(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Contato (Telefone / WhatsApp)
                  </label>
                  <Input
                    placeholder="Ex: (11) 98765-4321"
                    value={formContact}
                    onChange={(e) => setFormContact(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Usuário Instagram (@)
                  </label>
                  <Input
                    placeholder="@usuario.cliente"
                    value={formIgUsername}
                    onChange={(e) => setFormIgUsername(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Canal de Origem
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
                    Etapa do Pipeline
                  </label>
                  <select
                    value={formStage}
                    onChange={(e) => setFormStage(e.target.value as LeadStage)}
                    className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#0B0C11] text-xs text-[#F8FAFC] font-medium"
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Status do Lead
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as LeadStatus)}
                    className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#0B0C11] text-xs text-[#F8FAFC] font-medium"
                  >
                    {STATUS_LIST.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Valor Estimado (R$)
                  </label>
                  <Input
                    type="number"
                    placeholder="Ex: 5000"
                    value={formValue}
                    onChange={(e) => setFormValue(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Setor Responsável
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

                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Responsável (Operador)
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
                  Prazo / Previsão de Retorno
                </label>
                <Input
                  type="date"
                  value={formDeadline}
                  onChange={(e) => setFormDeadline(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                  Notas / Histórico da Conversa
                </label>
                <textarea
                  rows={3}
                  placeholder="Informações colhidas no WhatsApp, interesse específico, necessidades..."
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
                  {saving ? 'Salvando...' : editingLead ? 'Atualizar Lead' : 'Cadastrar Lead'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
