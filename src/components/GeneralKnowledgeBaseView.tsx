import React, { useState, useEffect } from 'react'
import {
  BookOpen,
  Plus,
  Edit2,
  Trash2,
  Search,
  ExternalLink,
  FileText,
  Paperclip,
  CheckCircle2,
  Building2,
  ListChecks,
  Link as LinkIcon,
  Upload,
  Download,
  AlertCircle,
  HelpCircle,
  Sparkles,
  RefreshCw,
  FileCheck,
  AlertTriangle,
  Loader2,
  Clock,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { knowledgeBaseService, routineService, sectorService } from '@/services/dataService'
import type {
  KnowledgeBaseRecord,
  KnowledgeItemType,
  SectorRoutineRecord,
  SectorRecord,
} from '@/types'

export const GeneralKnowledgeBaseView: React.FC = () => {
  const { toast } = useToast()
  const [items, setItems] = useState<KnowledgeBaseRecord[]>([])
  const [routines, setRoutines] = useState<SectorRoutineRecord[]>([])
  const [sectors, setSectors] = useState<SectorRecord[]>([])
  const [loading, setLoading] = useState(true)

  // Filters
  const [search, setSearch] = useState('')
  const [selectedType, setSelectedType] = useState<string>('todos')
  const [selectedSector, setSelectedSector] = useState<string>('todos')
  const [selectedRoutine, setSelectedRoutine] = useState<string>('todos')

  // Modal create/edit
  const [modalOpen, setModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<KnowledgeBaseRecord | null>(null)
  const [saving, setSaving] = useState(false)
  const [reindexingId, setReindexingId] = useState<string | null>(null)

  // Form fields
  const [formTitle, setFormTitle] = useState('')
  const [formType, setFormType] = useState<KnowledgeItemType>('link')
  const [formUrl, setFormUrl] = useState('')
  const [formFile, setFormFile] = useState<File | null>(null)
  const [formDescription, setFormDescription] = useState('')
  const [formSector, setFormSector] = useState('')
  const [formRoutine, setFormRoutine] = useState('')
  const [formActive, setFormActive] = useState(true)

  const loadData = async () => {
    try {
      setLoading(true)
      const [kbData, routineData, sectorData] = await Promise.all([
        knowledgeBaseService.getAll(),
        routineService.getAll(),
        sectorService.getAll(),
      ])
      setItems(kbData)
      setRoutines(routineData)
      setSectors(sectorData)
    } catch (err: any) {
      toast({
        title: 'Erro ao carregar Base de Conhecimento',
        description: err.message || 'Falha ao buscar registros.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleOpenCreate = () => {
    setEditingItem(null)
    setFormTitle('')
    setFormType('link')
    setFormUrl('')
    setFormFile(null)
    setFormDescription('')
    setFormSector('')
    setFormRoutine('')
    setFormActive(true)
    setModalOpen(true)
  }

  const handleOpenEdit = (item: KnowledgeBaseRecord) => {
    setEditingItem(item)
    setFormTitle(item.title)
    setFormType(item.type)
    setFormUrl(item.url || '')
    setFormFile(null)
    setFormDescription(item.description || '')
    setFormSector(item.sector || '')
    setFormRoutine(item.checklist_routine || '')
    setFormActive(item.is_active ?? true)
    setModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formTitle.trim()) {
      toast({
        title: 'Título obrigatório',
        description: 'Informe um título para o item de conhecimento.',
        variant: 'destructive',
      })
      return
    }

    if (formType === 'link' && !formUrl.trim()) {
      toast({
        title: 'URL obrigatória',
        description: 'Para o tipo Link, informe o endereço da página ou sistema.',
        variant: 'destructive',
      })
      return
    }

    if (formType === 'documento' && !formFile && !editingItem?.file) {
      toast({
        title: 'Arquivo obrigatório',
        description: 'Selecione um arquivo para upload do documento.',
        variant: 'destructive',
      })
      return
    }

    setSaving(true)
    try {
      const formData = new FormData()
      formData.append('title', formTitle.trim())
      formData.append('type', formType)
      formData.append('description', formDescription.trim())
      formData.append('sector', formSector)
      formData.append('checklist_routine', formRoutine)
      formData.append('is_active', String(formActive))

      if (formType === 'link') {
        let cleanUrl = formUrl.trim()
        if (cleanUrl && !cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
          cleanUrl = `https://${cleanUrl}`
        }
        formData.append('url', cleanUrl)
      } else {
        formData.append('url', '')
      }

      if (formFile) {
        formData.append('file', formFile)
      }

      if (editingItem) {
        await knowledgeBaseService.update(editingItem.id, formData)
        toast({
          title: 'Item atualizado',
          description: 'A base de conhecimento foi atualizada com sucesso.',
        })
      } else {
        await knowledgeBaseService.create(formData)
        toast({
          title: 'Item cadastrado',
          description: 'Novo conhecimento disponível para o agente e equipe.',
        })
      }
      setModalOpen(false)
      await loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar',
        description: err.message || 'Não foi possível gravar o registro.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string, title: string) => {
    if (!confirm(`Deseja realmente remover o item "${title}" da base de conhecimento?`)) {
      return
    }
    try {
      await knowledgeBaseService.delete(id)
      toast({
        title: 'Item removido',
        description: 'Item excluído com sucesso.',
      })
      await loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao excluir',
        description: err.message || 'Falha ao remover item.',
        variant: 'destructive',
      })
    }
  }

  const handleReindex = async (item: KnowledgeBaseRecord) => {
    setReindexingId(item.id)
    try {
      const res = await knowledgeBaseService.reindex(item.id)
      if (res.status === 'indexado') {
        toast({
          title: 'Conteúdo indexado com sucesso',
          description: `Extraídos ${res.content_length} caracteres do ${res.type === 'link' ? 'link' : 'documento'} para consulta da IA.`,
        })
      } else {
        toast({
          title: 'Indexação concluída com aviso',
          description: res.error || 'Não foi possível extrair o texto completo.',
          variant: 'destructive',
        })
      }
      await loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao indexar conteúdo',
        description: err.message || 'Falha ao comunicar com o serviço de indexação.',
        variant: 'destructive',
      })
    } finally {
      setReindexingId(null)
    }
  }

  const filteredItems = items.filter((item) => {
    if (selectedType !== 'todos' && item.type !== selectedType) return false
    if (selectedSector !== 'todos' && item.sector !== selectedSector) return false
    if (selectedRoutine !== 'todos' && item.checklist_routine !== selectedRoutine) return false
    if (search.trim()) {
      const q = search.toLowerCase()
      const inTitle = (item.title || '').toLowerCase().includes(q)
      const inDesc = (item.description || '').toLowerCase().includes(q)
      const inSector = (item.sector || '').toLowerCase().includes(q)
      const inUrl = (item.url || '').toLowerCase().includes(q)
      if (!inTitle && !inDesc && !inSector && !inUrl) return false
    }
    return true
  })

  // Setores disponíveis (vindos do banco ou dos itens cadastrados)
  const availableSectors = Array.from(
    new Set([
      'Gestão',
      'Administrativo',
      'Marketing',
      'Fiscal',
      'Contábil',
      'TI',
      'RH',
      ...sectors.map((s) => s.name),
      ...items.map((i) => i.sector).filter(Boolean),
    ]),
  ).filter(Boolean) as string[]

  return (
    <div className="space-y-6">
      {/* Banner de Apresentação da Base de Conhecimento */}
      <div className="p-5 sm:p-6 rounded-xl bg-gradient-to-r from-[#0F111A] via-[#1B1F2A] to-[#0F111A] text-white shadow-md border border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0 mt-0.5 shadow-inner">
              <BookOpen className="w-6 h-6 text-indigo-300" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black tracking-tight text-white">
                  Base de Conhecimento Inflow
                </h2>
                <Badge className="bg-amber-500/20 text-amber-300 border-amber-400/30 text-[10px] uppercase font-bold">
                  Exclusivo Gestor
                </Badge>
                <Badge className="bg-indigo-500/20 border-indigo-400/30 text-[10px] flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#D4AF37] shrink-0" />
                  <span className="shimmer-text">Alimenta Agente de IA</span>
                </Badge>
              </div>
              <p className="text-xs text-[#94A3B8] mt-1 leading-relaxed max-w-2xl">
                {' '}
                Cadastre procedimentos operacionais, manuais em documento (PDF/DOCX) ou links
                externos associados a cada setor ou rotina de checklist. O Especialista de Ajuda
                Infolegis utiliza esta base para ensinar os colaboradores passo a passo.
              </p>
            </div>
          </div>

          <Button
            onClick={handleOpenCreate}
            className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs h-10 gap-2 shrink-0 font-semibold shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Cadastrar Conhecimento</span>
          </Button>
        </div>
      </div>

      {/* Barra de Busca e Filtros */}
      <div className="bg-[#161922] p-3.5 sm:p-4 rounded-xl border border-white/10 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Busca por texto */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
            <Input
              placeholder="Buscar título, descrição, link..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-xs"
            />
          </div>

          {/* Filtro por Tipo */}
          <div>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#161922] text-xs text-[#94A3B8] font-medium focus:ring-1 focus:ring-indigo-500"
            >
              <option value="todos">Todos os Tipos (Links & Documentos)</option>
              <option value="link">Apenas Links (URL)</option>
              <option value="documento">Apenas Documentos (Arquivos)</option>
            </select>
          </div>

          {/* Filtro por Setor */}
          <div>
            <select
              value={selectedSector}
              onChange={(e) => setSelectedSector(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#161922] text-xs text-[#94A3B8] font-medium focus:ring-1 focus:ring-indigo-500"
            >
              <option value="todos">Todos os Setores</option>
              {availableSectors.map((sec) => (
                <option key={sec} value={sec}>
                  Setor {sec}
                </option>
              ))}
            </select>
          </div>

          {/* Filtro por Checklist/Rotina */}
          <div>
            <select
              value={selectedRoutine}
              onChange={(e) => setSelectedRoutine(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#161922] text-xs text-[#94A3B8] font-medium focus:ring-1 focus:ring-indigo-500"
            >
              <option value="todos">Todas as Rotinas de Checklist</option>
              {routines.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.sector ? `[${r.sector}] ` : ''}
                  {r.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Resumo do filtro */}
        <div className="flex items-center justify-between text-[11px] text-[#94A3B8] pt-1 border-t border-white/5">
          <span>
            Exibindo <strong>{filteredItems.length}</strong> de <strong>{items.length}</strong>{' '}
            itens cadastrados
          </span>
          {(search ||
            selectedType !== 'todos' ||
            selectedSector !== 'todos' ||
            selectedRoutine !== 'todos') && (
            <button
              type="button"
              onClick={() => {
                setSearch('')
                setSelectedType('todos')
                setSelectedSector('todos')
                setSelectedRoutine('todos')
              }}
              className="text-indigo-400 hover:underline font-semibold"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      {/* Grid de Cards de Conhecimento */}
      {loading ? (
        <div className="p-16 text-center text-xs text-[#64748B]">
          Carregando Base de Conhecimento do Inflow...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-[#161922] rounded-xl p-12 text-center border border-white/10 space-y-3">
          <BookOpen className="w-12 h-12 text-[#475569] mx-auto" />
          <h3 className="font-bold text-[#F8FAFC] text-sm">
            Nenhum item de conhecimento encontrado
          </h3>
          <p className="text-xs text-[#94A3B8] max-w-md mx-auto leading-relaxed">
            Cadastre links de sistemas, manuais ou procedimentos operacionais para que os
            colaboradores tenham ajuda inteligente passo a passo nas atividades do checklist.
          </p>
          <Button
            size="sm"
            onClick={handleOpenCreate}
            className="text-xs bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold"
          >
            Cadastrar Primeiro Conhecimento
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const isLink = item.type === 'link'
            const fileUrl = !isLink && item.file ? knowledgeBaseService.getFileUrl(item) : ''
            const associatedRoutine =
              item.expand?.checklist_routine ||
              routines.find((r) => r.id === item.checklist_routine)

            return (
              <div
                key={item.id}
                className="bg-[#161922] rounded-xl border border-white/10 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between overflow-hidden group"
              >
                {/* Header do Card */}
                <div className="p-4 border-b border-white/5 bg-[#0F111A]/60">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                          isLink
                            ? 'bg-sky-500/10 text-sky-400 border-sky-500/20'
                            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        }`}
                      >
                        {isLink ? (
                          <LinkIcon className="w-4 h-4" />
                        ) : (
                          <FileText className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-[#F8FAFC] leading-snug line-clamp-1 group-hover:text-indigo-400 transition-colors">
                          {item.title}
                        </h4>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <Badge
                            className={`text-[10px] px-1.5 py-0 border ${
                              isLink
                                ? 'bg-sky-500/10 text-sky-400 border-sky-500/20'
                                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                            }`}
                          >
                            {isLink ? 'Link Externo' : 'Documento'}
                          </Badge>
                          {item.sector && (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 bg-[#1B1F2A] text-[#94A3B8] border-white/10"
                            >
                              Setor {item.sector}
                            </Badge>
                          )}
                          {/* Selo de Conteúdo Indexado */}
                          {item.indexed_status === 'indexado' ? (
                            <Badge className="text-[10px] px-1.5 py-0 bg-emerald-500/10 text-emerald-400 border-emerald-500/20 flex items-center gap-1">
                              <FileCheck className="w-3 h-3 text-emerald-400" />
                              <span>Conteúdo indexado</span>
                            </Badge>
                          ) : item.indexed_status === 'falha' ? (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 bg-rose-500/10 text-rose-400 border-rose-500/20 flex items-center gap-1"
                              title={item.indexed_error || 'Falha ao extrair texto'}
                            >
                              <AlertTriangle className="w-3 h-3 text-rose-400" />
                              <span>Indexação com pendência</span>
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 bg-amber-500/10 text-amber-300 border-amber-500/20 flex items-center gap-1"
                            >
                              <Clock className="w-3 h-3 text-amber-500" />
                              <span>Aguardando indexação</span>
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReindex(item)}
                        disabled={reindexingId === item.id}
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors disabled:opacity-50"
                        title="Reindexar conteúdo para o Agente de IA"
                      >
                        {reindexingId === item.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-indigo-400 hover:bg-[#1B1F2A] transition-colors"
                        title="Editar item"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id, item.title)}
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-rose-400 hover:bg-[#1B1F2A] transition-colors"
                        title="Excluir item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Corpo do Card */}
                <div className="p-4 flex-1 space-y-3 flex flex-col justify-between">
                  {/* Descrição */}
                  <div className="text-xs text-[#94A3B8] whitespace-pre-wrap leading-relaxed line-clamp-4">
                    {item.description || (
                      <span className="text-[#64748B] italic">Sem descrição detalhada.</span>
                    )}
                  </div>

                  {/* Checklist / Rotina Associada */}
                  {associatedRoutine && (
                    <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-start gap-2 text-[11px] text-indigo-200">
                      <ListChecks className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="font-semibold block text-indigo-300">
                          Rotina de Checklist Associada:
                        </span>
                        <span className="text-indigo-300 line-clamp-1">
                          {associatedRoutine.title}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Ação do Link ou Documento */}
                  <div className="pt-2">
                    {isLink ? (
                      item.url ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-between w-full px-3 py-2 rounded-xl bg-[#0F111A] hover:bg-sky-500/10 border border-white/10 hover:border-sky-500/30 text-xs font-semibold text-sky-400 transition-all group/btn"
                        >
                          <span className="truncate mr-2">{item.url}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 text-sky-400 group-hover/btn:translate-x-0.5 transition-transform" />
                        </a>
                      ) : (
                        <span className="text-xs text-[#64748B] italic">URL não configurada</span>
                      )
                    ) : fileUrl ? (
                      <a
                        href={fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        download={item.file}
                        className="inline-flex items-center justify-between w-full px-3 py-2 rounded-xl bg-[#0F111A] hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-500/30 text-xs font-semibold text-emerald-400 transition-all group/btn"
                      >
                        <span className="truncate mr-2 flex items-center gap-1.5">
                          <Paperclip className="w-3.5 h-3.5 text-emerald-400" />
                          {item.file}
                        </span>
                        <Download className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                      </a>
                    ) : (
                      <span className="text-xs text-[#64748B] italic">Arquivo não anexado</span>
                    )}
                  </div>
                </div>

                {/* Footer status */}
                <div className="px-4 py-2.5 bg-[#0F111A]/50 border-t border-white/5 flex items-center justify-between text-[11px] text-[#64748B]">
                  <span className="flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        item.is_active ? 'bg-emerald-500' : 'bg-[#475569]'
                      }`}
                    />
                    <span>{item.is_active ? 'Ativo na IA' : 'Inativo'}</span>
                  </span>
                  <span>{item.created ? new Date(item.created).toLocaleDateString() : ''}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal de Criação / Edição de Conhecimento */}
      <Dialog open={modalOpen} onOpenChange={(open) => !open && setModalOpen(false)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-[#161922]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-400" />
              {editingItem
                ? 'Editar Item da Base de Conhecimento'
                : 'Novo Item na Base de Conhecimento'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#94A3B8]">
              Cadastre links, manuais ou documentos com orientações passo a passo para auxiliar os
              colaboradores via IA em suas atividades.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4 pt-2">
            {/* Título */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#94A3B8]">
                Título do Conhecimento *
              </Label>
              <Input
                placeholder="Ex: Como Emitir Notas Fiscais de Honorários no Portal da Prefeitura"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="text-xs h-9"
                required
              />
            </div>

            {/* Tipo (Select: link ou documento) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#94A3B8]">Tipo de Conteúdo *</Label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as KnowledgeItemType)}
                  className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#161922] text-xs text-[#F8FAFC] font-medium"
                >
                  <option value="link">Link (URL de sistema ou página web)</option>
                  <option value="documento">Documento (Upload de PDF, DOCX, Planilha)</option>
                </select>
              </div>

              {/* Setor */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#94A3B8]">
                  Setor Relacionado (Opcional)
                </Label>
                <select
                  value={formSector}
                  onChange={(e) => setFormSector(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#161922] text-xs text-[#F8FAFC]"
                >
                  <option value="">Geral / Todos os Setores</option>
                  {availableSectors.map((sec) => (
                    <option key={sec} value={sec}>
                      Setor {sec}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Campo condicional: Link (URL) ou Arquivo (Upload) */}
            {formType === 'link' ? (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#94A3B8] flex items-center gap-1.5">
                  <LinkIcon className="w-3.5 h-3.5 text-sky-400" />
                  Endereço URL do Link *
                </Label>
                <Input
                  placeholder="https://sistema.prefeitura.gov.br ou https://drive.google.com/..."
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  className="text-xs h-9"
                  type="url"
                  required
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#94A3B8] flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-emerald-400" />
                  Arquivo do Documento (PDF, DOCX, XLSX, TXT) *
                </Label>
                <Input
                  type="file"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      setFormFile(e.target.files[0])
                    }
                  }}
                  className="text-xs file:text-xs file:font-semibold file:bg-[#1B1F2A] file:text-[#94A3B8] file:border-0 file:rounded-md file:mr-2"
                />
                {editingItem?.file && !formFile && (
                  <p className="text-[11px] text-[#94A3B8]">
                    Arquivo atual: <strong>{editingItem.file}</strong> (selecione outro apenas se
                    quiser substituir).
                  </p>
                )}
              </div>
            )}

            {/* Checklist / Rotina Associada */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#94A3B8]">
                Rota de Checklist Relacionada (Opcional)
              </Label>{' '}
              <select
                value={formRoutine}
                onChange={(e) => setFormRoutine(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-white/10 bg-[#161922] text-xs text-[#F8FAFC]"
              >
                <option value="">Nenhum (Conhecimento amplo do setor)</option>
                {routines.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.sector ? `[${r.sector}] ` : ''}
                    {r.title}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[#64748B]">
                Ao associar a uma rotina, a IA priorizará este conhecimento quando o colaborador
                pedir ajuda em itens daquela rotina.
              </p>
            </div>

            {/* Descrição / Procedimento passo a passo */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#94A3B8]">
                Descrição ou Procedimento Passo a Passo
              </Label>
              <Textarea
                rows={5}
                placeholder="Descreva detalhadamente o passo a passo de execução, pré-requisitos, instruções ou notas para o colaborador..."
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                className="text-xs leading-relaxed"
              />
              <span className="text-[11px] text-[#64748B]">
                A IA usará este texto e os documentos anexados como instrução principal para sanar
                dúvidas.
              </span>
            </div>

            {/* Flag ativo */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="gen_kb_active"
                checked={formActive}
                onChange={(e) => setFormActive(e.target.checked)}
                className="rounded border-white/15 text-indigo-400 focus:ring-indigo-500"
              />
              <label
                htmlFor="gen_kb_active"
                className="text-xs font-medium text-[#F8FAFC]/90 cursor-pointer"
              >
                Item ativo (disponível para consulta da equipe e utilizado pelo Agente de IA)
              </label>
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-3 border-t border-white/5">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs gap-1.5 font-semibold"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'Gravando...' : 'Salvar Conhecimento'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
export default GeneralKnowledgeBaseView
