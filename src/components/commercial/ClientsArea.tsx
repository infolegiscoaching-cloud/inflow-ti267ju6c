import React, { useState, useEffect, useMemo } from 'react'
import {
  Building2,
  Search,
  Plus,
  Phone,
  Mail,
  Edit2,
  Trash2,
  MessageCircle,
  Wallet,
  Calendar,
  Sparkles,
  FileText,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'
import { clientService } from '@/services/dataService'
import type { ClientRecord, UserRecord } from '@/types'

const STATUS_OPTIONS: Array<{ value: string; label: string; badge: string }> = [
  {
    value: 'ativo',
    label: 'Ativo',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    value: 'onboarding',
    label: 'Onboarding',
    badge: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
  },
  {
    value: 'prospect',
    label: 'Prospect',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  {
    value: 'inativo',
    label: 'Inativo',
    badge: 'bg-[#1B1F2A] text-[#94A3B8] border-white/10',
  },
]

const SECTORS = ['Administrativo', 'Cursos', 'Contábil', 'Fiscal', 'RH', 'Geral']

interface ClientsAreaProps {
  currentUser: UserRecord | null
  allUsers: UserRecord[]
  isGestor: boolean
}

// Carteira de empresas clientes — fecha o ciclo comercial: lead → venda → cliente.
// Clientes também entram automaticamente aqui quando uma oportunidade é marcada como "Ganha".
export const ClientsArea: React.FC<ClientsAreaProps> = ({ currentUser, allUsers, isGestor }) => {
  const { toast } = useToast()
  const [clients, setClients] = useState<ClientRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('todos')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingClient, setEditingClient] = useState<ClientRecord | null>(null)
  const [formName, setFormName] = useState('')
  const [formContactName, setFormContactName] = useState('')
  const [formPhone, setFormPhone] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formDocument, setFormDocument] = useState('')
  const [formSector, setFormSector] = useState('Geral')
  const [formStatus, setFormStatus] = useState('ativo')
  const [formMonthlyValue, setFormMonthlyValue] = useState('')
  const [formNotes, setFormNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const loadData = async () => {
    try {
      setLoading(true)
      const list = await clientService.getAll()
      setClients(list)
    } catch (err) {
      console.error('Erro ao carregar clientes:', err)
      toast({
        title: 'Erro ao carregar clientes',
        description: 'Não foi possível carregar a carteira de clientes.',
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
    setEditingClient(null)
    setFormName('')
    setFormContactName('')
    setFormPhone('')
    setFormEmail('')
    setFormDocument('')
    setFormSector(
      currentUser?.sector && currentUser.sector !== 'Geral' ? currentUser.sector : 'Geral',
    )
    setFormStatus('ativo')
    setFormMonthlyValue('')
    setFormNotes('')
    setModalOpen(true)
  }

  const openEditModal = (client: ClientRecord) => {
    setEditingClient(client)
    setFormName(client.name || '')
    setFormContactName(client.contact_name || '')
    setFormPhone(client.phone || '')
    setFormEmail(client.email || '')
    setFormDocument(client.document || '')
    setFormSector(client.sector || 'Geral')
    setFormStatus(client.status || 'ativo')
    setFormMonthlyValue(client.monthly_value !== undefined ? String(client.monthly_value) : '')
    setFormNotes(client.notes || '')
    setModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formName.trim()) {
      toast({ title: 'Informe o nome da empresa', variant: 'destructive' })
      return
    }
    try {
      setSaving(true)
      const payload: Partial<ClientRecord> = {
        name: formName.trim(),
        contact_name: formContactName.trim() || undefined,
        phone: formPhone.trim() || undefined,
        email: formEmail.trim() || undefined,
        document: formDocument.trim() || undefined,
        sector: formSector,
        status: formStatus as ClientRecord['status'],
        monthly_value: formMonthlyValue ? Number(formMonthlyValue) : undefined,
        notes: formNotes.trim() || undefined,
      }
      if (editingClient) {
        await clientService.update(editingClient.id, payload)
        toast({ title: 'Cliente atualizado!' })
      } else {
        await clientService.create(payload)
        toast({ title: 'Cliente cadastrado na carteira!' })
      }
      setModalOpen(false)
      loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar cliente',
        description: err.message,
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Deseja remover o cliente "${name}" da carteira?`)) return
    try {
      await clientService.delete(id)
      toast({ title: 'Cliente removido' })
      loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao remover',
        description: err.message,
        variant: 'destructive',
      })
    }
  }

  const waLink = (phone?: string) => {
    if (!phone) return ''
    const digits = phone.replace(/\D/g, '')
    if (digits.length === 10 || digits.length === 11) return `https://wa.me/55${digits}`
    return `https://wa.me/${digits}`
  }

  const filtrados = useMemo(() => {
    return clients.filter((c) => {
      if (statusFilter !== 'todos' && (c.status || 'ativo') !== statusFilter) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        const matchName = (c.name || '').toLowerCase().includes(q)
        const matchContact = (c.contact_name || '').toLowerCase().includes(q)
        const matchPhone = (c.phone || '').toLowerCase().includes(q)
        const matchEmail = (c.email || '').toLowerCase().includes(q)
        const matchDoc = (c.document || '').toLowerCase().includes(q)
        if (!matchName && !matchContact && !matchPhone && !matchEmail && !matchDoc) return false
      }
      return true
    })
  }, [clients, statusFilter, search])

  const totalCarteira = clients.length
  const totalAtivos = clients.filter((c) => (c.status || 'ativo') === 'ativo').length
  const mrr = clients
    .filter((c) => (c.status || 'ativo') === 'ativo')
    .reduce((acc, c) => acc + (c.monthly_value || 0), 0)
  const novosMes = clients.filter((c) => {
    if (!c.created) return false
    const d = new Date(c.created)
    const now = new Date()
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  }).length

  const formatCurrency = (val?: number) => {
    if (val === undefined || isNaN(val)) return 'R$ 0'
    return val.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    })
  }

  const getStatusBadge = (status?: string) => {
    const cfg = STATUS_OPTIONS.find((s) => s.value === (status || 'ativo')) || STATUS_OPTIONS[0]
    return (
      <Badge variant="outline" className={`text-[10px] ${cfg.badge}`}>
        {cfg.label}
      </Badge>
    )
  }

  return (
    <div className="space-y-3 sm:space-y-3.5">
      {/* Métricas da carteira */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3.5 rounded-lg bg-[#161922] border border-white/10">
          <span className="text-[11px] font-medium text-[#94A3B8] uppercase tracking-wider block">
            Clientes na Carteira
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-xl sm:text-2xl font-black text-[#F8FAFC]">{totalCarteira}</span>
            <span className="text-[11px] text-[#94A3B8] font-medium">empresas</span>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-[#161922] border border-white/10">
          <span className="text-[11px] font-medium text-[#10B981] uppercase tracking-wider block">
            Contratos Ativos
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-xl sm:text-2xl font-black text-[#10B981]">{totalAtivos}</span>
            <span className="text-[11px] text-[#10B981]/80 font-medium">ativos</span>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-[#161922] border border-white/10">
          <span className="text-[11px] font-medium text-[#D4AF37] uppercase tracking-wider block">
            Valor Recorrente (MRR)
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-lg sm:text-xl font-black text-[#D4AF37] truncate">
              {formatCurrency(mrr)}
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-[#161922] border border-white/10">
          <span className="text-[11px] font-medium text-[#3B82F6] uppercase tracking-wider block">
            Novos no Mês
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-xl sm:text-2xl font-black text-[#F8FAFC]">{novosMes}</span>
            <span className="text-[11px] text-[#3B82F6]/80 font-medium">
              {novosMes === 1 ? 'cliente' : 'clientes'}
            </span>
          </div>
        </div>
      </div>

      {/* Barra de filtros e novo cliente */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-[#161922] p-2.5 rounded-lg border border-white/10">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input
            placeholder="Buscar por empresa, contato, telefone, e-mail..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 h-8 text-xs rounded-lg bg-[#0B0C11] border border-white/10 text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#D4AF37]/50 transition-colors"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 px-2.5 rounded-lg border border-[#222736] bg-[#0B0C11] text-xs text-[#F8FAFC] font-medium cursor-pointer"
          >
            <option value="todos">Todos Status</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={openCreateModal}
            className="text-xs h-8 px-3 bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold gap-1.5 shrink-0 inline-flex items-center rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Novo Cliente</span>
          </button>
        </div>
      </div>

      {/* Lista de clientes */}
      {loading ? (
        <div className="p-16 text-center text-xs text-[#64748B] bg-[#161922] rounded-xl border border-white/10">
          Carregando carteira de clientes...
        </div>
      ) : filtrados.length === 0 ? (
        <div className="p-12 text-center text-xs text-[#94A3B8] bg-[#161922] rounded-xl border border-white/10 space-y-2">
          <Building2 className="w-8 h-8 text-[#475569] mx-auto" />
          <p className="font-semibold text-[#F8FAFC]/90">Nenhum cliente encontrado</p>
          <p className="text-[#64748B] max-w-md mx-auto">
            Cadastre a carteira de empresas aqui ou deixe que o sistema crie automaticamente: toda
            oportunidade marcada como <strong>Ganha</strong> no pipeline de Vendas entra nesta
            carteira.
          </p>
          <Button
            size="sm"
            onClick={openCreateModal}
            className="text-xs mt-2 bg-emerald-600 text-white"
          >
            Cadastrar Primeiro Cliente
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtrados.map((client) => {
            const createdBy = allUsers.find((u) => u.id === client.created_by)
            return (
              <div
                key={client.id}
                className="bg-[#151821] rounded-lg border border-[#222736] transition-all flex flex-col overflow-hidden"
              >
                {/* Header */}
                <div className="p-4 border-b border-[#222736] bg-[#1B1F2A]/50">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#1B1F2A] border border-[#222736] text-[#D4AF37] flex items-center justify-center shrink-0">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#F8FAFC] leading-tight truncate">
                          {client.name}
                        </h3>
                        {client.contact_name && (
                          <p className="text-[11px] text-[#94A3B8] truncate">
                            Contato: {client.contact_name}
                          </p>
                        )}
                      </div>
                    </div>
                    {getStatusBadge(client.status)}
                  </div>

                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-white/10">
                    <span className="text-[10px] text-[#64748B] font-medium">Valor mensal:</span>
                    <span className="font-black text-xs text-emerald-700">
                      {formatCurrency(client.monthly_value)}
                    </span>
                  </div>
                </div>

                {/* Dados de contato */}
                <div className="p-4 flex-1 space-y-2">
                  {client.phone && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-[#94A3B8]">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="font-mono text-[#F8FAFC]/90">{client.phone}</span>
                      </span>
                      {waLink(client.phone) && (
                        <a
                          href={waLink(client.phone)}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                        >
                          <MessageCircle className="w-3 h-3" />
                          WhatsApp
                        </a>
                      )}
                    </div>
                  )}

                  {client.email && (
                    <div className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{client.email}</span>
                    </div>
                  )}

                  {client.document && (
                    <div className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
                      <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono">{client.document}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    {client.sector && (
                      <Badge
                        variant="outline"
                        className="text-[10px] text-[#94A3B8] border-white/10"
                      >
                        Setor {client.sector}
                      </Badge>
                    )}
                    {client.origin_deal && (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-purple-50 text-purple-700 border-purple-200 gap-1"
                      >
                        <Sparkles className="w-2.5 h-2.5" />
                        Via venda
                      </Badge>
                    )}
                    {client.origin_lead && (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-sky-50 text-sky-700 border-sky-200 gap-1"
                      >
                        <Sparkles className="w-2.5 h-2.5" />
                        Via lead
                      </Badge>
                    )}
                  </div>

                  {client.notes && (
                    <p className="text-[11px] text-[#94A3B8] italic line-clamp-2 pt-1">
                      {client.notes}
                    </p>
                  )}

                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400 pt-1">
                    <Calendar className="w-3 h-3" />
                    <span>
                      Cliente desde{' '}
                      {client.created ? new Date(client.created).toLocaleDateString('pt-BR') : '—'}
                      {createdBy ? ` • por ${createdBy.name}` : ''}
                    </span>
                  </div>
                </div>

                {/* Footer */}
                <div className="p-3 bg-[#1B1F2A]/40 border-t border-[#222736] flex items-center justify-between gap-2">
                  {waLink(client.phone) ? (
                    <a
                      href={waLink(client.phone)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1"
                    >
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full text-xs h-8 bg-[#161922] hover:bg-[#1B1F2A] text-[#F8FAFC]/90 gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                        Abrir WhatsApp
                      </Button>
                    </a>
                  ) : (
                    <span className="flex-1 text-[10px] text-slate-400">
                      Sem telefone cadastrado
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => openEditModal(client)}
                    className="p-2 rounded-lg text-[#64748B] hover:text-indigo-400 hover:bg-[#1B1F2A] border border-transparent hover:border-white/10 transition-colors"
                    title="Editar cliente"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>

                  {isGestor && (
                    <button
                      type="button"
                      onClick={() => handleDelete(client.id, client.name)}
                      className="p-2 rounded-lg text-[#64748B] hover:text-rose-400 hover:bg-[#1B1F2A] border border-transparent hover:border-white/10 transition-colors"
                      title="Remover cliente"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal Criar/Editar Cliente */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#161922] rounded-xl max-w-md w-full shadow-2xl border border-white/10 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-[#1B1F2A]/60">
              <h3 className="text-sm font-bold text-[#F8FAFC]">
                {editingClient ? 'Editar Cliente' : 'Novo Cliente na Carteira'}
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
                  Nome da Empresa / Cliente *
                </label>
                <Input
                  required
                  placeholder="Ex: Contabilidade Alfa ME"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                  Pessoa de Contato
                </label>
                <Input
                  placeholder="Ex: João Silva (sócio)"
                  value={formContactName}
                  onChange={(e) => setFormContactName(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Telefone / WhatsApp
                  </label>
                  <Input
                    placeholder="Ex: (67) 99999-9999"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">E-mail</label>
                  <Input
                    type="email"
                    placeholder="Ex: contato@empresa.com.br"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    CNPJ / CPF
                  </label>
                  <Input
                    placeholder="Ex: 12.345.678/0001-90"
                    value={formDocument}
                    onChange={(e) => setFormDocument(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Status do Contrato
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#0B0C11] text-xs text-[#F8FAFC] font-medium"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                    Valor Mensal (R$)
                  </label>
                  <Input
                    type="number"
                    placeholder="Ex: 1500"
                    value={formMonthlyValue}
                    onChange={(e) => setFormMonthlyValue(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#94A3B8] block mb-1">Setor</label>
                  <select
                    value={formSector}
                    onChange={(e) => setFormSector(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#0B0C11] text-xs text-[#F8FAFC] font-medium"
                  >
                    {SECTORS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                  Observações
                </label>
                <textarea
                  rows={3}
                  placeholder="Serviços contratados, particularidades do contrato, aniversário do cliente..."
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-white/10 bg-[#0B0C11] text-[#F8FAFC] text-xs focus:ring-2 focus:ring-[#D4AF37] focus:outline-hidden"
                />
              </div>

              <div className="pt-2 border-t border-white/5 flex items-center justify-end gap-2">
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
                    : editingClient
                      ? 'Atualizar Cliente'
                      : 'Cadastrar Cliente'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
