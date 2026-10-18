import React, { useState, useEffect, useMemo } from 'react'
import {
  Compass,
  Search,
  Plus,
  Phone,
  User,
  Building2,
  Calendar,
  Share2,
  Edit2,
  Trash2,
  ArrowRight,
  Filter,
  CheckCircle2,
  Clock,
  Sparkles,
  Layers,
  TrendingUp,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'
import { prospectionService } from '@/services/dataService'
import type { SdrProspectionRecord, SdrProspectionStatus, UserRecord } from '@/types'

const SDR_STATUSES: SdrProspectionStatus[] = [
  'a prospectar',
  'em contato',
  'agendado',
  'convertido',
  'descartado',
]

const SDR_ORIGINS = [
  'LinkedIn',
  'Google / Busca Ativa',
  'Indicação',
  'Instagram',
  'WhatsApp Ativo',
  'Evento / Feira',
  'Outro',
]

interface SdrAreaProps {
  currentUser: UserRecord | null
  allUsers: UserRecord[]
  isGestor: boolean
  onConvertToDeal?: (prospection: SdrProspectionRecord) => void
}

export const SdrArea: React.FC<SdrAreaProps> = ({
  currentUser,
  allUsers,
  isGestor,
  onConvertToDeal,
}) => {
  const { toast } = useToast()
  const [prospections, setProspections] = useState<SdrProspectionRecord[]>([])
  const [loading, setLoading] = useState(true)

  // Filtros
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('todos')
  const [assigneeFilter, setAssigneeFilter] = useState<string>('todos')
  const [originFilter, setOriginFilter] = useState<string>('todos')

  // Modal / Drawer de Cadastro e Edição
  const [modalOpen, setModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<SdrProspectionRecord | null>(null)
  const [formName, setFormName] = useState('')
  const [formContact, setFormContact] = useState('')
  const [formOrigin, setFormOrigin] = useState('Google / Busca Ativa')
  const [formStatus, setFormStatus] = useState<SdrProspectionStatus>('a prospectar')
  const [formDate, setFormDate] = useState('')
  const [formAssignee, setFormAssignee] = useState('')
  const [formSector, setFormSector] = useState('Geral')
  const [formNotes, setFormNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const loadData = async () => {
    try {
      setLoading(true)
      const data = await prospectionService.getAll()
      setProspections(data)
    } catch (err: any) {
      console.error('Erro ao carregar prospecções:', err)
      toast({
        title: 'Erro ao carregar prospecções',
        description: err.message || 'Não foi possível carregar a base do SDR.',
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
    setEditingItem(null)
    setFormName('')
    setFormContact('')
    setFormOrigin('Google / Busca Ativa')
    setFormStatus('a prospectar')
    setFormDate(new Date().toISOString().slice(0, 10))
    setFormAssignee(currentUser?.id || '')
    setFormSector(currentUser?.sector || 'Geral')
    setFormNotes('')
    setModalOpen(true)
  }

  const openEditModal = (item: SdrProspectionRecord) => {
    setEditingItem(item)
    setFormName(item.name)
    setFormContact(item.contact || '')
    setFormOrigin(item.origin || 'Outro')
    setFormStatus(item.status)
    setFormDate(item.date ? item.date.slice(0, 10) : '')
    setFormAssignee(item.assignee || '')
    setFormSector(item.sector || 'Geral')
    setFormNotes(item.notes || '')
    setModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formName.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome da empresa ou pessoa prospectada.',
        variant: 'destructive',
      })
      return
    }

    try {
      setSaving(true)
      const payload: Partial<SdrProspectionRecord> = {
        name: formName.trim(),
        contact: formContact.trim() || undefined,
        origin: formOrigin.trim() || undefined,
        status: formStatus,
        date: formDate ? new Date(formDate).toISOString() : undefined,
        assignee: formAssignee || undefined,
        created_by: editingItem ? editingItem.created_by : currentUser?.id || undefined,
        sector: formSector || undefined,
        notes: formNotes.trim() || undefined,
      }

      if (editingItem) {
        await prospectionService.update(editingItem.id, payload)
        toast({ title: 'Prospecção atualizada!' })
      } else {
        await prospectionService.create(payload)
        toast({ title: 'Prospecção registrada com sucesso!' })
      }

      setModalOpen(false)
      loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar prospecção',
        description: err.message || 'Verifique as permissões ou campos informados.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Deseja excluir o registro de prospecção "${name}"?`)) return
    try {
      await prospectionService.delete(id)
      toast({ title: 'Prospecção excluída!' })
      loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao excluir',
        description: err.message || 'Somente gestores podem excluir registros.',
        variant: 'destructive',
      })
    }
  }

  const handleQuickStatusChange = async (
    item: SdrProspectionRecord,
    newStatus: SdrProspectionStatus,
  ) => {
    const prevStatus = item.status
    // Otimista
    setProspections((prev) => prev.map((p) => (p.id === item.id ? { ...p, status: newStatus } : p)))
    try {
      await prospectionService.update(item.id, { status: newStatus })
      toast({ title: `Status alterado para "${newStatus}"` })
    } catch (err: any) {
      setProspections((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, status: prevStatus } : p)),
      )
      toast({
        title: 'Erro ao alterar status',
        description: err.message,
        variant: 'destructive',
      })
    }
  }

  // Lista de origens únicas extraídas do banco + padrões
  const availableOrigins = useMemo(() => {
    const set = new Set<string>(SDR_ORIGINS)
    prospections.forEach((p) => {
      if (p.origin) set.add(p.origin)
    })
    return Array.from(set)
  }, [prospections])

  // Filtragem
  const filtrados = useMemo(() => {
    return prospections.filter((p) => {
      if (statusFilter !== 'todos' && p.status !== statusFilter) return false
      if (assigneeFilter !== 'todos' && p.assignee !== assigneeFilter) return false
      if (originFilter !== 'todos' && p.origin !== originFilter) return false

      if (search.trim()) {
        const q = search.toLowerCase()
        const matchName = p.name.toLowerCase().includes(q)
        const matchContact = p.contact?.toLowerCase().includes(q)
        const matchNotes = p.notes?.toLowerCase().includes(q)
        if (!matchName && !matchContact && !matchNotes) return false
      }
      return true
    })
  }, [prospections, statusFilter, assigneeFilter, originFilter, search])

  // Métricas
  const totalAProspectar = useMemo(
    () => prospections.filter((p) => p.status === 'a prospectar').length,
    [prospections],
  )
  const totalEmContato = useMemo(
    () => prospections.filter((p) => p.status === 'em contato').length,
    [prospections],
  )
  const totalAgendados = useMemo(
    () => prospections.filter((p) => p.status === 'agendado').length,
    [prospections],
  )
  const totalConvertidos = useMemo(
    () => prospections.filter((p) => p.status === 'convertido').length,
    [prospections],
  )

  const getStatusBadge = (status: SdrProspectionStatus) => {
    switch (status) {
      case 'a prospectar':
        return <Badge className="bg-[#1B1F2A] text-[#94A3B8] border-white/10">A Prospectar</Badge>
      case 'em contato':
        return <Badge className="bg-blue-500/10 text-blue-400 border-blue-500/20">Em Contato</Badge>
      case 'agendado':
        return (
          <Badge className="bg-purple-500/10 text-purple-400 border-purple-500/20">
            Agendado 🗓️
          </Badge>
        )
      case 'convertido':
        return (
          <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
            Convertido 🎯
          </Badge>
        )
      case 'descartado':
        return <Badge className="bg-rose-500/10 text-rose-400 border-rose-500/20">Descartado</Badge>
    }
  }

  return (
    <div className="space-y-3 sm:space-y-3.5">
      {/* Métricas do SDR / Captação */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
        <div className="p-2.5 sm:p-3 rounded-xl bg-[#161922] border border-white/10">
          <span className="text-[10px] sm:text-[11px] font-semibold text-[#94A3B8] uppercase tracking-wider block">
            A Prospectar
          </span>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-xl sm:text-2xl font-black text-[#F8FAFC]">
              {totalAProspectar}
            </span>
            <span className="text-[11px] text-[#64748B] font-medium">alvos</span>
          </div>
        </div>

        <div className="p-2.5 sm:p-3 rounded-xl bg-[#161922] border border-white/10">
          <span className="text-[10px] sm:text-[11px] font-semibold text-blue-400 uppercase tracking-wider block">
            Em Contato Ativo
          </span>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-xl sm:text-2xl font-black text-blue-400">{totalEmContato}</span>
            <span className="text-[11px] text-blue-400/80 font-medium">interações</span>
          </div>
        </div>

        <div className="p-2.5 sm:p-3 rounded-xl bg-[#161922] border border-white/10">
          <span className="text-[10px] sm:text-[11px] font-semibold text-purple-400 uppercase tracking-wider block">
            Reuniões Agendadas
          </span>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-xl sm:text-2xl font-black text-purple-400">{totalAgendados}</span>
            <span className="text-[11px] text-purple-400/80 font-medium">agendamentos</span>
          </div>
        </div>

        <div className="p-2.5 sm:p-3 rounded-xl bg-[#161922] border border-white/10">
          <span className="text-[10px] sm:text-[11px] font-semibold text-emerald-400 uppercase tracking-wider block">
            Convertidos
          </span>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-xl sm:text-2xl font-black text-emerald-400">
              {totalConvertidos}
            </span>
            <span className="text-[11px] text-emerald-400/80 font-medium">oportunidades</span>
          </div>
        </div>
      </div>

      {/* Barra de Filtros e Novo Cadastro */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 bg-[#161922] p-2 sm:p-2.5 rounded-xl border border-white/10">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
          <Input
            placeholder="Buscar por empresa, pessoa ou contato..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-8 text-xs bg-[#0B0C11] border-white/10 text-[#F8FAFC] placeholder:text-[#475569]"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
          {/* Filtro Status */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 px-2.5 rounded-lg border border-white/10 bg-[#0B0C11] text-xs text-[#CBD5E1] font-medium cursor-pointer"
          >
            <option value="todos">Todos Status</option>
            {SDR_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st.charAt(0).toUpperCase() + st.slice(1)}
              </option>
            ))}
          </select>

          {/* Filtro Responsável */}
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="h-8 px-2.5 rounded-lg border border-white/10 bg-[#0B0C11] text-xs text-[#CBD5E1] font-medium cursor-pointer"
          >
            <option value="todos">Todos Responsáveis</option>
            {allUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>

          {/* Filtro Origem */}
          <select
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value)}
            className="h-8 px-2.5 rounded-lg border border-white/10 bg-[#0B0C11] text-xs text-[#CBD5E1] font-medium cursor-pointer"
          >
            <option value="todos">Todas Origens</option>
            {availableOrigins.map((orig) => (
              <option key={orig} value={orig}>
                {orig}
              </option>
            ))}
          </select>

          <Button
            size="sm"
            onClick={openCreateModal}
            className="text-xs h-8 px-2.5 bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-medium gap-1.5 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Prospecção</span>
          </Button>
        </div>
      </div>

      {/* Lista / Tabela de Prospecções */}
      <div className="bg-[#161922] rounded-xl border border-white/10 overflow-hidden">
        <div className="p-4 border-b border-white/5 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#F8FAFC]">
              Prospecções Ativas (SDR / Outbound)
            </h3>
            <p className="text-xs text-[#94A3B8]">
              Captação ativa, abordagem inicial e qualificação para o time de vendas
            </p>
          </div>
          <span className="text-xs text-[#94A3B8] font-medium">
            {filtrados.length} {filtrados.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-[#64748B]">
            Carregando prospecções do SDR...
          </div>
        ) : filtrados.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#94A3B8] space-y-2">
            <Compass className="w-8 h-8 text-[#475569] mx-auto" />
            <p className="font-semibold text-[#CBD5E1]">Nenhuma prospecção ativa encontrada</p>
            <p className="text-[#64748B] max-w-sm mx-auto">
              Cadastre pessoas ou empresas para iniciar abordagens pelo LinkedIn, telefone ou busca
              ativa.
            </p>
            <Button
              size="sm"
              onClick={openCreateModal}
              className="text-xs mt-2 bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11]"
            >
              Registrar Primeira Prospecção
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {filtrados.map((item) => {
              const assignedUser = allUsers.find((u) => u.id === item.assignee)
              const canEdit =
                isGestor || item.assignee === currentUser?.id || item.created_by === currentUser?.id

              return (
                <div
                  key={item.id}
                  className="p-4 hover:bg-[#1B1F2A]/60 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-[#F8FAFC] flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-[#64748B]" />
                        {item.name}
                      </span>
                      {getStatusBadge(item.status)}
                      {item.origin && (
                        <Badge
                          variant="outline"
                          className="text-[10px] text-[#94A3B8] border-white/10"
                        >
                          Origem: {item.origin}
                        </Badge>
                      )}
                      {item.sector && (
                        <Badge
                          variant="outline"
                          className="text-[10px] text-[#94A3B8] border-white/10"
                        >
                          Setor: {item.sector}
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-[#94A3B8] flex-wrap">
                      {item.contact && (
                        <span className="flex items-center gap-1 text-[#CBD5E1] font-medium">
                          <Phone className="w-3.5 h-3.5 text-[#64748B]" />
                          {item.contact}
                        </span>
                      )}

                      {item.date && (
                        <span className="flex items-center gap-1 text-[#64748B]">
                          <Calendar className="w-3.5 h-3.5" />
                          Data: {new Date(item.date).toLocaleDateString('pt-BR')}
                        </span>
                      )}

                      {assignedUser && (
                        <span className="text-[#94A3B8]">
                          Responsável:{' '}
                          <strong className="text-[#CBD5E1]">{assignedUser.name}</strong>
                        </span>
                      )}
                    </div>

                    {item.notes && (
                      <p className="text-xs text-[#94A3B8] italic line-clamp-2">
                        &quot;{item.notes}&quot;
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {/* Atalhos rápidos de status */}
                    <select
                      value={item.status}
                      onChange={(e) =>
                        handleQuickStatusChange(item, e.target.value as SdrProspectionStatus)
                      }
                      className="h-8 text-xs font-medium text-[#CBD5E1] bg-[#0B0C11] border border-white/10 rounded-lg px-2 py-0 focus:outline-hidden focus:ring-1 focus:ring-[#D4AF37]"
                      title="Mudar status rapidamente"
                    >
                      {SDR_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.charAt(0).toUpperCase() + st.slice(1)}
                        </option>
                      ))}
                    </select>

                    {item.status === 'convertido' && onConvertToDeal && (
                      <Button
                        size="sm"
                        onClick={() => onConvertToDeal(item)}
                        className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                      >
                        <TrendingUp className="w-3.5 h-3.5" />
                        Ir para Vendas
                      </Button>
                    )}

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-[#D4AF37] hover:bg-[#1B1F2A] transition-colors"
                        title="Editar Prospecção"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    )}

                    {isGestor && (
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id, item.name)}
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-rose-400 hover:bg-[#1B1F2A] transition-colors"
                        title="Excluir Registro"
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

      {/* Modal / Drawer Cadastro e Edição */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#161922] rounded-xl max-w-md w-full shadow-2xl border border-white/10 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-[#1B1F2A]/60">
              <h3 className="text-sm font-bold text-[#F8FAFC]">
                {editingItem ? 'Editar Prospecção (SDR)' : 'Nova Prospecção Ativa'}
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
                  Nome da Empresa ou Pessoa Prospectada *
                </label>
                <Input
                  required
                  placeholder="Ex: Escritório Lima & Associados ou Dr. Marcos"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                  Contato (Telefone / WhatsApp / E-mail / Perfil)
                </label>
                <Input
                  placeholder="Ex: (11) 98765-4321 / marcos@lima.adv.br / linkedin.com/in/..."
                  value={formContact}
                  onChange={(e) => setFormContact(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Origem da Prospecção
                  </label>
                  <select
                    value={formOrigin}
                    onChange={(e) => setFormOrigin(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#0B0C11] text-xs text-[#F8FAFC] font-medium"
                  >
                    {availableOrigins.map((orig) => (
                      <option key={orig} value={orig}>
                        {orig}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Status da Abordagem
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as SdrProspectionStatus)}
                    className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#0B0C11] text-xs text-[#F8FAFC] font-medium"
                  >
                    {SDR_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st.charAt(0).toUpperCase() + st.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Data da Abordagem / Registro
                  </label>
                  <Input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    SDR Responsável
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
                  Setor Comercial Envolvido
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
                  Notas / Resumo da Abordagem
                </label>
                <textarea
                  rows={3}
                  placeholder="Cargo da pessoa, dor mencionada, objeções, data sugerida para reuniões..."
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
                  {saving
                    ? 'Salvando...'
                    : editingItem
                      ? 'Atualizar Prospecção'
                      : 'Salvar Prospecção'}
                </Button>
              </div>{' '}
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
