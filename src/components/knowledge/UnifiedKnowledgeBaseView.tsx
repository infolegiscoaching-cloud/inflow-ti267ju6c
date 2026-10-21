import React, { useState, useEffect, useMemo, useRef } from 'react'
import {
  BookOpen,
  Sparkles,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Building2,
  GraduationCap,
  Briefcase,
  MapPin,
  Search,
  FileText,
  Upload,
  Layers,
  Bot,
  Filter,
  CheckSquare,
  Square,
  ShieldAlert,
  Loader2,
  X,
  FileUp,
  SlidersHorizontal,
  ChevronDown,
  Info,
  Check,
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
import { knowledgeService } from '@/services/dataService'
import type {
  InfolegisKnowledgeRecord,
  InfolegisKnowledgeCategory,
  KnowledgeAgentScope,
} from '@/types'
import { KNOWLEDGE_SKILL_TEMPLATES, type KnowledgeSkillTemplate } from './knowledgeTemplates'
import { splitTextIntoTopics, type ProposedKnowledgeTopic } from './knowledgeImporter'

const CATEGORY_MAP: Record<
  InfolegisKnowledgeCategory,
  { label: string; icon: React.ComponentType<{ className?: string }>; color: string }
> = {
  sobre_empresa: {
    label: 'Sobre a Empresa',
    icon: Building2,
    color: 'bg-[#1B1F2A] text-[#A7ADBA] border-[#222736]',
  },
  servicos: {
    label: 'Serviços Oferecidos',
    icon: Briefcase,
    color: 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30',
  },
  cursos: {
    label: 'Cursos & Capacitações',
    icon: GraduationCap,
    color: 'bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/30',
  },
  contato_endereco: {
    label: 'Contato & Endereço',
    icon: MapPin,
    color: 'bg-[#3B82F6]/15 text-[#3B82F6] border-[#3B82F6]/30',
  },
  script_vendas: {
    label: 'Script de Vendas',
    icon: FileText,
    color: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30',
  },
  faq_geral: {
    label: 'FAQ Geral',
    icon: HelpCircle,
    color: 'bg-[#EC4899]/15 text-[#EC4899] border-[#EC4899]/30',
  },
  politicas: {
    label: 'Políticas da Empresa',
    icon: ShieldAlert,
    color: 'bg-[#8B5CF6]/15 text-[#8B5CF6] border-[#8B5CF6]/30',
  },
}

const AGENT_BADGES: Record<
  KnowledgeAgentScope,
  { label: string; className: string; description: string }
> = {
  iris: {
    label: 'Íris (Comercial)',
    className: 'bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/30',
    description: 'Atendente Virtual no WhatsApp e Comercial',
  },
  secretaria: {
    label: 'Secretária Infolegis',
    className: 'bg-[#3B82F6]/15 text-[#3B82F6] border-[#3B82F6]/30',
    description: 'Assistente Executiva do Inflow e Chat Interno',
  },
  ambas: {
    label: 'Ambas as IAs',
    className: 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30',
    description: 'Íris e Secretária compartilham este conhecimento',
  },
}

interface UnifiedKnowledgeBaseViewProps {
  isGestor: boolean
}

export const UnifiedKnowledgeBaseView: React.FC<UnifiedKnowledgeBaseViewProps> = ({ isGestor }) => {
  const { toast } = useToast()
  const [items, setItems] = useState<InfolegisKnowledgeRecord[]>([])
  const [loading, setLoading] = useState(true)

  // Filtros
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('todos')
  const [selectedAgent, setSelectedAgent] = useState<string>('todos')
  const [selectedStatus, setSelectedStatus] = useState<string>('todos') // todos | ativos | inativos

  // Seleção em massa
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [batchActionLoading, setBatchActionLoading] = useState(false)

  // Modais
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<InfolegisKnowledgeRecord | null>(null)

  // Modal de Upload de Arquivo
  const [uploadModalOpen, setUploadModalOpen] = useState(false)
  const [uploadingFile, setUploadingFile] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Modal de Importação em Lote / Revisão
  const [batchImportModalOpen, setBatchImportModalOpen] = useState(false)
  const [rawPastedText, setRawPastedText] = useState('')
  const [proposedTopics, setProposedTopics] = useState<ProposedKnowledgeTopic[]>([])
  const [previewingTopics, setPreviewingTopics] = useState(false)
  const [savingBatch, setSavingBatch] = useState(false)

  // Modal de Templates / Modelos Prontos
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false)

  // Form states do editor
  const [formCategory, setFormCategory] = useState<InfolegisKnowledgeCategory>('sobre_empresa')
  const [formAgent, setFormAgent] = useState<KnowledgeAgentScope>('ambas')
  const [formTitle, setFormTitle] = useState('')
  const [formContent, setFormContent] = useState('')
  const [formNotes, setFormNotes] = useState('')
  const [formOrder, setFormOrder] = useState<number>(1)
  const [formActive, setFormActive] = useState<boolean>(true)
  const [saving, setSaving] = useState(false)

  const loadData = async () => {
    try {
      setLoading(true)
      const data = await knowledgeService.getAll()
      setItems(data)
    } catch (err: any) {
      toast({
        title: 'Erro ao carregar base de conhecimento',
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

  // Contadores
  const counts = useMemo(() => {
    const total = items.length
    const ativos = items.filter((i) => i.is_active ?? true).length
    const inativos = total - ativos
    const byAgent = {
      iris: items.filter((i) => i.agent === 'iris').length,
      secretaria: items.filter((i) => i.agent === 'secretaria').length,
      ambas: items.filter((i) => !i.agent || i.agent === 'ambas').length,
    }
    const byCategory: Record<string, number> = {}
    items.forEach((i) => {
      byCategory[i.category] = (byCategory[i.category] || 0) + 1
    })
    return { total, ativos, inativos, byAgent, byCategory }
  }, [items])

  // Filtragem
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (selectedCategory !== 'todos' && item.category !== selectedCategory) return false

      if (selectedAgent !== 'todos') {
        const itemAgent = item.agent || 'ambas'
        if (selectedAgent === 'iris' && itemAgent !== 'iris' && itemAgent !== 'ambas') return false
        if (selectedAgent === 'secretaria' && itemAgent !== 'secretaria' && itemAgent !== 'ambas')
          return false
        if (selectedAgent === 'apenas_iris' && itemAgent !== 'iris') return false
        if (selectedAgent === 'apenas_secretaria' && itemAgent !== 'secretaria') return false
        if (selectedAgent === 'apenas_ambas' && itemAgent !== 'ambas') return false
      }

      const isActive = item.is_active ?? true
      if (selectedStatus === 'ativos' && !isActive) return false
      if (selectedStatus === 'inativos' && isActive) return false

      if (search.trim()) {
        const q = search.toLowerCase()
        const inTitle = (item.title || '').toLowerCase().includes(q)
        const inContent = (item.content || '').toLowerCase().includes(q)
        const inNotes = (item.notes || '').toLowerCase().includes(q)
        if (!inTitle && !inContent && !inNotes) return false
      }
      return true
    })
  }, [items, selectedCategory, selectedAgent, selectedStatus, search])

  // Abertura do editor
  const handleOpenCreate = () => {
    setEditingItem(null)
    setFormCategory('sobre_empresa')
    setFormAgent('ambas')
    setFormTitle('')
    setFormContent('')
    setFormNotes('')
    setFormOrder(items.length + 1)
    setFormActive(true)
    setEditorOpen(true)
  }

  const handleOpenEdit = (item: InfolegisKnowledgeRecord) => {
    setEditingItem(item)
    setFormCategory(item.category)
    setFormAgent(item.agent || 'ambas')
    setFormTitle(item.title)
    setFormContent(item.content)
    setFormNotes(item.notes || '')
    setFormOrder(item.order || 1)
    setFormActive(item.is_active ?? true)
    setEditorOpen(true)
  }

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formTitle.trim() || !formContent.trim()) {
      toast({
        title: 'Campos obrigatórios',
        description: 'Preencha o título e o conteúdo do tópico.',
        variant: 'destructive',
      })
      return
    }

    setSaving(true)
    try {
      if (editingItem) {
        await knowledgeService.update(editingItem.id, {
          category: formCategory,
          agent: formAgent,
          title: formTitle.trim(),
          content: formContent.trim(),
          notes: formNotes.trim(),
          order: formOrder,
          is_active: formActive,
        })
        toast({
          title: 'Tópico atualizado',
          description: 'Conhecimento atualizado com sucesso.',
        })
      } else {
        await knowledgeService.create({
          category: formCategory,
          agent: formAgent,
          title: formTitle.trim(),
          content: formContent.trim(),
          notes: formNotes.trim(),
          order: formOrder,
          is_active: formActive,
        })
        toast({
          title: 'Tópico cadastrado',
          description: 'Novo conhecimento disponível para a IA.',
        })
      }
      setEditorOpen(false)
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
    if (!confirm(`Deseja realmente remover o tópico "${title}"?`)) return
    try {
      await knowledgeService.delete(id)
      toast({
        title: 'Tópico removido',
        description: 'Item excluído da base de conhecimento.',
      })
      setSelectedIds((prev) => prev.filter((item) => item !== id))
      await loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao excluir',
        description: err.message || 'Falha ao remover registro.',
        variant: 'destructive',
      })
    }
  }

  // Ações em massa
  const handleToggleSelectAll = () => {
    if (selectedIds.length === filteredItems.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(filteredItems.map((i) => i.id))
    }
  }

  const handleToggleSelectItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const handleBatchToggleActive = async (active: boolean) => {
    if (selectedIds.length === 0) return
    setBatchActionLoading(true)
    try {
      await knowledgeService.batchToggleActive(selectedIds, active)
      toast({
        title: active ? 'Tópicos ativados' : 'Tópicos desativados',
        description: `${selectedIds.length} tópicos foram atualizados.`,
      })
      await loadData()
    } catch (err: any) {
      toast({
        title: 'Erro na alteração em massa',
        description: err.message || 'Falha ao atualizar tópicos.',
        variant: 'destructive',
      })
    } finally {
      setBatchActionLoading(false)
    }
  }

  // Upload de Arquivo
  const handleFileUploadSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploadingFile(true)
    try {
      const res = await knowledgeService.extractFileText(file)
      if (!res.text || res.text.trim().length === 0) {
        toast({
          title: 'Texto não encontrado',
          description: 'O arquivo não contém texto selecionável extraível.',
          variant: 'destructive',
        })
        return
      }

      // Sugere divisão automática em tópicos
      const topics = splitTextIntoTopics(res.text, 'ambas')
      setProposedTopics(topics)
      setRawPastedText(res.text)
      setPreviewingTopics(true)
      setUploadModalOpen(false)
      setBatchImportModalOpen(true)
      toast({
        title: 'Arquivo processado com sucesso',
        description: `Extraído texto de "${file.name}". ${topics.length} tópico(s) sugerido(s) para revisão.`,
      })
    } catch (err: any) {
      // Extrair mensagem exata devolvida pelo servidor PocketBase
      const serverMsg =
        err?.response?.error ||
        err?.response?.message ||
        err?.data?.error ||
        err?.data?.message ||
        err?.message ||
        'Falha ao ler o arquivo.'

      toast({
        title: 'Erro na extração do arquivo',
        description: serverMsg,
        variant: 'destructive',
      })
    } finally {
      setUploadingFile(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  // Importar Texto em Lote
  const handleProcessPastedText = () => {
    if (!rawPastedText.trim()) {
      toast({
        title: 'Texto vazio',
        description: 'Cole um texto com títulos ou seções para dividir em tópicos.',
        variant: 'destructive',
      })
      return
    }
    const topics = splitTextIntoTopics(rawPastedText, 'ambas')
    setProposedTopics(topics)
    setPreviewingTopics(true)
  }

  const handleSaveProposedTopics = async () => {
    const selected = proposedTopics.filter((t) => t.selected)
    if (selected.length === 0) {
      toast({
        title: 'Nenhum tópico selecionado',
        description: 'Selecione pelo menos um tópico para salvar.',
        variant: 'destructive',
      })
      return
    }

    setSavingBatch(true)
    try {
      let createdCount = 0
      const baseOrder = items.length
      for (let i = 0; i < selected.length; i++) {
        const item = selected[i]
        await knowledgeService.create({
          category: item.category,
          agent: item.agent,
          title: item.title.trim(),
          content: item.content.trim(),
          notes: item.notes || 'Importado via lote/arquivo',
          order: baseOrder + i + 1,
          is_active: true,
        })
        createdCount++
      }

      toast({
        title: 'Tópicos salvos com sucesso',
        description: `${createdCount} novos tópicos foram adicionados à Base de Conhecimento.`,
      })
      setBatchImportModalOpen(false)
      setPreviewingTopics(false)
      setRawPastedText('')
      setProposedTopics([])
      await loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar tópicos em lote',
        description: err.message || 'Falha durante a gravação.',
        variant: 'destructive',
      })
    } finally {
      setSavingBatch(false)
    }
  }

  // Aplicar modelo pronto / template
  const handleApplyTemplate = (template: KnowledgeSkillTemplate) => {
    setEditingItem(null)
    setFormCategory(template.category)
    setFormAgent(template.agent)
    setFormTitle(template.title)
    setFormContent(template.defaultContent)
    setFormNotes(template.defaultNotes)
    setFormOrder(items.length + 1)
    setFormActive(true)
    setTemplatesModalOpen(false)
    setEditorOpen(true)
    toast({
      title: 'Modelo aplicado',
      description: `Estrutura de "${template.title}" carregada no editor. Ajuste e salve.`,
    })
  }

  return (
    <div className="space-y-4">
      {/* HEADER PRINCIPAL */}
      <div className="p-4 sm:p-5 rounded-xl bg-[#151821] text-white border border-[#222736] shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#1B1F2A] border border-[#222736] text-[#D4AF37] flex items-center justify-center shrink-0 mt-0.5">
              <BookOpen className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-[#F3F4F6] tracking-tight">
                  Base de Conhecimento Geral da Infolegis
                </h2>
                <Badge className="bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/30 text-[10px] font-bold uppercase">
                  Gestão Unificada
                </Badge>
                <Badge className="bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30 text-[10px] font-bold">
                  {counts.ativos} Ativos para IA
                </Badge>
              </div>
              <p className="text-xs text-[#A7ADBA] mt-1 leading-relaxed max-w-3xl">
                Administre todo o acervo institucional e regras de atendimento em um só lugar.
                Defina o escopo de cada tópico para a <strong>Íris</strong> (Atendente Virtual /
                Comercial), a <strong>Secretária Infolegis</strong> (Inflow / Interno) ou{' '}
                <strong>ambas</strong>.
              </p>
            </div>
          </div>

          {/* AÇÕES SUPERIORES */}
          {isGestor && (
            <div className="flex items-center gap-2 flex-wrap self-start lg:self-auto">
              {/* Botão Modelos Prontos */}
              <button
                type="button"
                onClick={() => setTemplatesModalOpen(true)}
                className="h-8 px-2.5 rounded-lg bg-[#1B1F2A] hover:bg-[#222736] text-[#F3F4F6] border border-[#222736] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Ver modelos prontos de treino"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span className="hidden sm:inline">Modelos Prontos</span>
                <span className="sm:hidden">Modelos</span>
              </button>

              {/* Botão Upload de Arquivo */}
              <button
                type="button"
                onClick={() => setUploadModalOpen(true)}
                className="h-8 px-2.5 rounded-lg bg-[#1B1F2A] hover:bg-[#222736] text-[#F3F4F6] border border-[#222736] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Subir PDF, DOCX ou TXT para extração"
              >
                <FileUp className="w-3.5 h-3.5 text-[#3B82F6]" />
                <span className="hidden sm:inline">Subir Arquivo</span>
                <span className="sm:hidden">Upload</span>
              </button>

              {/* Botão Importar em Lote */}
              <button
                type="button"
                onClick={() => {
                  setRawPastedText('')
                  setProposedTopics([])
                  setPreviewingTopics(false)
                  setBatchImportModalOpen(true)
                }}
                className="h-8 px-2.5 rounded-lg bg-[#1B1F2A] hover:bg-[#222736] text-[#F3F4F6] border border-[#222736] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Colar texto longo e dividir em tópicos"
              >
                <Layers className="w-3.5 h-3.5 text-[#10B981]" />
                <span className="hidden sm:inline">Importar em Lote</span>
                <span className="sm:hidden">Lote</span>
              </button>

              {/* Botão Novo Tópico */}
              <button
                type="button"
                onClick={handleOpenCreate}
                className="h-8 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Novo Tópico</span>
              </button>
            </div>
          )}
        </div>

        {/* METRICS STRIP / CONTADORES */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 pt-3.5 border-t border-[#222736]">
          <div className="p-2 rounded-lg bg-[#0B0C11]/60 border border-[#222736]/60">
            <span className="text-[10px] text-[#A7ADBA] font-medium block">Total de Tópicos</span>
            <span className="text-sm sm:text-base font-bold text-[#F3F4F6]">{counts.total}</span>
          </div>
          <div className="p-2 rounded-lg bg-[#0B0C11]/60 border border-[#222736]/60">
            <span className="text-[10px] text-[#D4AF37] font-medium block flex items-center gap-1">
              <Bot className="w-3 h-3 text-[#D4AF37]" /> Íris (Comercial)
            </span>
            <span className="text-sm sm:text-base font-bold text-[#F3F4F6]">
              {counts.byAgent.iris + counts.byAgent.ambas}
              <span className="text-[10px] text-[#A7ADBA] font-normal ml-1">
                ({counts.byAgent.iris} exclus.)
              </span>
            </span>
          </div>
          <div className="p-2 rounded-lg bg-[#0B0C11]/60 border border-[#222736]/60">
            <span className="text-[10px] text-[#3B82F6] font-medium block flex items-center gap-1">
              <Bot className="w-3 h-3 text-[#3B82F6]" /> Secretária Infolegis
            </span>
            <span className="text-sm sm:text-base font-bold text-[#F3F4F6]">
              {counts.byAgent.secretaria + counts.byAgent.ambas}
              <span className="text-[10px] text-[#A7ADBA] font-normal ml-1">
                ({counts.byAgent.secretaria} exclus.)
              </span>
            </span>
          </div>
          <div className="p-2 rounded-lg bg-[#0B0C11]/60 border border-[#222736]/60">
            <span className="text-[10px] text-[#10B981] font-medium block flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#10B981]" /> Ambas as IAs
            </span>
            <span className="text-sm sm:text-base font-bold text-[#10B981]">
              {counts.byAgent.ambas}
            </span>
          </div>
        </div>
      </div>

      {/* BARRA DE FILTROS, BUSCA E AÇÕES EM MASSA */}
      <div className="p-3 bg-[#151821] rounded-xl border border-[#222736] space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
          {/* Busca Global */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#A7ADBA]" />
            <input
              placeholder="Busca global em títulos, conteúdos e observações..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 h-8 text-xs rounded-lg bg-[#0B0C11] border border-[#222736] text-[#F3F4F6] placeholder:text-[#A7ADBA]/60 focus:border-[#D4AF37]/50 transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A7ADBA] hover:text-[#F3F4F6]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Dropdowns de Filtro */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Filtro por Categoria */}
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-[#222736] bg-[#0B0C11] text-xs text-[#F3F4F6] font-medium cursor-pointer"
            >
              <option value="todos">Todas Categorias ({counts.total})</option>
              <option value="sobre_empresa">
                Sobre a Empresa ({counts.byCategory.sobre_empresa || 0})
              </option>
              <option value="servicos">
                Serviços Oferecidos ({counts.byCategory.servicos || 0})
              </option>
              <option value="cursos">
                Cursos & Capacitações ({counts.byCategory.cursos || 0})
              </option>
              <option value="contato_endereco">
                Contato & Endereço ({counts.byCategory.contato_endereco || 0})
              </option>
              <option value="script_vendas">
                Script de Vendas ({counts.byCategory.script_vendas || 0})
              </option>
              <option value="faq_geral">FAQ Geral ({counts.byCategory.faq_geral || 0})</option>
              <option value="politicas">
                Políticas da Empresa ({counts.byCategory.politicas || 0})
              </option>
            </select>

            {/* Filtro por Escopo de Agente */}
            <select
              value={selectedAgent}
              onChange={(e) => setSelectedAgent(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-[#222736] bg-[#0B0C11] text-xs text-[#F3F4F6] font-medium cursor-pointer"
            >
              <option value="todos">Todos os Agentes</option>
              <option value="iris">Lido pela Íris (Comercial)</option>
              <option value="secretaria">Lido pela Secretária Infolegis</option>
              <option value="apenas_iris">Exclusivo: Íris</option>
              <option value="apenas_secretaria">Exclusivo: Secretária</option>
              <option value="apenas_ambas">Compartilhado: Ambas</option>
            </select>

            {/* Filtro por Status */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-[#222736] bg-[#0B0C11] text-xs text-[#F3F4F6] font-medium cursor-pointer"
            >
              <option value="todos">Todos os Status</option>
              <option value="ativos">Apenas Ativos para IA ({counts.ativos})</option>
              <option value="inativos">Apenas Inativos ({counts.inativos})</option>
            </select>
          </div>
        </div>

        {/* Barra de Seleção em Massa quando itens são marcados */}
        {isGestor && (
          <div className="flex items-center justify-between text-xs pt-2 border-t border-[#222736] flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="inline-flex items-center gap-1.5 text-xs text-[#A7ADBA] hover:text-[#F3F4F6] transition-colors"
              >
                {selectedIds.length === filteredItems.length && filteredItems.length > 0 ? (
                  <CheckSquare className="w-4 h-4 text-[#D4AF37]" />
                ) : (
                  <Square className="w-4 h-4 text-[#A7ADBA]" />
                )}
                <span>
                  {selectedIds.length > 0
                    ? `${selectedIds.length} selecionado(s)`
                    : 'Selecionar todos os listados'}
                </span>
              </button>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#A7ADBA]">Ação em massa:</span>
                <button
                  type="button"
                  disabled={batchActionLoading}
                  onClick={() => handleBatchToggleActive(true)}
                  className="px-2.5 py-1 rounded-md bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 hover:bg-[#10B981]/25 font-semibold text-[11px] transition-colors"
                >
                  Ativar para IA
                </button>
                <button
                  type="button"
                  disabled={batchActionLoading}
                  onClick={() => handleBatchToggleActive(false)}
                  className="px-2.5 py-1 rounded-md bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30 hover:bg-[#EF4444]/25 font-semibold text-[11px] transition-colors"
                >
                  Desativar para IA
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-2 py-1 rounded-md text-[#A7ADBA] hover:text-[#F3F4F6] text-[11px]"
                >
                  Limpar
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* GRID DE CARDS */}
      {loading ? (
        <div className="p-12 text-center text-xs text-[#A7ADBA] flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
          <span>Carregando Base de Conhecimento...</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-[#151821] rounded-xl p-12 text-center border border-[#222736] space-y-3">
          <BookOpen className="w-10 h-10 text-[#A7ADBA]/40 mx-auto" />
          <p className="font-semibold text-[#F3F4F6] text-sm">Nenhum tópico encontrado</p>
          <p className="text-xs text-[#A7ADBA] max-w-md mx-auto">
            {search ||
            selectedCategory !== 'todos' ||
            selectedAgent !== 'todos' ||
            selectedStatus !== 'todos'
              ? 'Tente ajustar os filtros ou a busca para localizar os tópicos.'
              : 'Cadastre os primeiros tópicos institucionais, scripts e cursos para orientar a Íris e a Secretária Infolegis.'}
          </p>
          {isGestor && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button
                size="sm"
                onClick={handleOpenCreate}
                className="text-xs bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold"
              >
                Cadastrar Primeiro Tópico
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setTemplatesModalOpen(true)}
                className="text-xs border-[#222736] text-[#F3F4F6] hover:bg-[#1B1F2A]"
              >
                Usar Modelo Pronto
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredItems.map((item) => {
            const catConfig = CATEGORY_MAP[item.category] || CATEGORY_MAP.sobre_empresa
            const CatIcon = catConfig.icon
            const agentScope: KnowledgeAgentScope = item.agent || 'ambas'
            const agentBadge = AGENT_BADGES[agentScope]
            const isSelected = selectedIds.includes(item.id)
            const isActive = item.is_active ?? true

            return (
              <div
                key={item.id}
                className={`bg-[#151821] rounded-xl border transition-all flex flex-col overflow-hidden group ${
                  isSelected
                    ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]/50 shadow-md'
                    : 'border-[#222736] hover:border-[#222736]/90'
                } ${!isActive ? 'opacity-70 bg-[#151821]/60' : ''}`}
              >
                {/* Header do Card */}
                <div className="p-3.5 border-b border-[#222736] bg-[#1B1F2A]/50 flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {isGestor && (
                      <button
                        type="button"
                        onClick={() => handleToggleSelectItem(item.id)}
                        className="mt-1 text-[#A7ADBA] hover:text-[#D4AF37] transition-colors"
                        title={isSelected ? 'Desmarcar' : 'Selecionar'}
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-[#D4AF37]" />
                        ) : (
                          <Square className="w-4 h-4 text-[#A7ADBA]" />
                        )}
                      </button>
                    )}
                    <div className="w-8 h-8 rounded-lg bg-[#1B1F2A] border border-[#222736] flex items-center justify-center shrink-0 mt-0.5">
                      <CatIcon className="w-4 h-4 text-[#D4AF37]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs sm:text-sm font-bold text-[#F3F4F6] leading-snug line-clamp-2">
                        {item.title}
                      </h4>
                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                        <span
                          className={`inline-block text-[9px] px-1.5 py-0.2 rounded font-semibold border ${catConfig.color}`}
                        >
                          {catConfig.label}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[9px] px-1.5 py-0.2 rounded font-semibold border ${agentBadge.className}`}
                          title={agentBadge.description}
                        >
                          <Bot className="w-2.5 h-2.5" />
                          <span>{agentBadge.label}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {isGestor && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-md text-[#A7ADBA] hover:text-[#D4AF37] hover:bg-[#1B1F2A] transition-colors"
                        title="Editar tópico"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id, item.title)}
                        className="p-1.5 rounded-md text-[#A7ADBA] hover:text-[#EF4444] hover:bg-[#1B1F2A] transition-colors"
                        title="Excluir tópico"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Conteúdo */}
                <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2.5 text-xs">
                  <div className="text-[#F3F4F6]/90 whitespace-pre-wrap leading-relaxed line-clamp-6 text-[11px] sm:text-xs">
                    {item.content}
                  </div>

                  {item.notes && (
                    <div className="p-2 rounded-lg bg-[#0B0C11] border border-[#222736] text-[10px] sm:text-[11px] flex items-start gap-1.5 text-[#A7ADBA]">
                      <Info className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{item.notes}</span>
                    </div>
                  )}
                </div>

                {/* Footer do Card */}
                <div className="px-3.5 py-2 bg-[#1B1F2A]/40 border-t border-[#222736] flex items-center justify-between text-[11px] text-[#A7ADBA]">
                  <span className="flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isActive ? 'bg-[#10B981]' : 'bg-[#EF4444]'
                      }`}
                    />
                    <span className={isActive ? 'text-[#10B981] font-medium' : 'text-[#EF4444]'}>
                      {isActive ? 'Ativo para IA' : 'Inativo'}
                    </span>
                  </span>
                  <span>Ordem: {item.order || 1}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* MODAL 1: EDITOR DE TÓPICO (CRIAR / EDITAR) */}
      <Dialog open={editorOpen} onOpenChange={(open) => !open && setEditorOpen(false)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-[#151821] text-[#F3F4F6] border border-[#222736]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#F3F4F6] flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#D4AF37]" />
              {editingItem ? 'Editar Tópico de Conhecimento' : 'Novo Tópico de Conhecimento'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#A7ADBA]">
              Defina a categoria, o escopo de atuação do agente e o conteúdo que servirá como fonte
              de verdade para as respostas da IA.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEditor} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Categoria */}
              <div className="space-y-1.5 sm:col-span-1">
                <Label className="text-xs font-semibold text-[#F3F4F6]">Categoria</Label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as InfolegisKnowledgeCategory)}
                  className="w-full h-9 px-3 rounded-lg border border-[#222736] bg-[#0B0C11] text-xs text-[#F3F4F6]"
                >
                  <option value="sobre_empresa">Sobre a Empresa</option>
                  <option value="servicos">Serviços Oferecidos</option>
                  <option value="cursos">Cursos & Capacitações</option>
                  <option value="contato_endereco">Contato & Endereço</option>
                  <option value="script_vendas">Script de Vendas</option>
                  <option value="faq_geral">FAQ Geral</option>
                  <option value="politicas">Políticas da Empresa</option>
                </select>
              </div>

              {/* Agente / Escopo */}
              <div className="space-y-1.5 sm:col-span-1">
                <Label className="text-xs font-semibold text-[#F3F4F6]">Agente / Escopo</Label>
                <select
                  value={formAgent}
                  onChange={(e) => setFormAgent(e.target.value as KnowledgeAgentScope)}
                  className="w-full h-9 px-3 rounded-lg border border-[#222736] bg-[#0B0C11] text-xs text-[#F3F4F6]"
                >
                  <option value="ambas">Ambas as IAs (Íris + Secretária)</option>
                  <option value="iris">Apenas Íris (Comercial / WhatsApp)</option>
                  <option value="secretaria">Apenas Secretária Infolegis (Interno)</option>
                </select>
              </div>

              {/* Ordem */}
              <div className="space-y-1.5 sm:col-span-1">
                <Label className="text-xs font-semibold text-[#F3F4F6]">Ordem</Label>
                <Input
                  type="number"
                  value={formOrder}
                  onChange={(e) => setFormOrder(parseInt(e.target.value, 10) || 1)}
                  className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-[#F3F4F6]"
                  min={1}
                />
              </div>
            </div>

            {/* Título */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#F3F4F6]">Título do Tópico</Label>
              <Input
                placeholder="Ex: Cursos de Gestão Pública e Licitações com Valores"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-[#F3F4F6]"
              />
            </div>

            {/* Conteúdo */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-[#F3F4F6]">
                  Conteúdo Oficial Detalhado
                </Label>
                <span className="text-[11px] text-[#A7ADBA]">{formContent.length} caracteres</span>
              </div>
              <Textarea
                rows={7}
                placeholder="Descreva detalhadamente regras, cursos, valores, procedimentos, horários, scripts ou políticas..."
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                className="text-xs leading-relaxed bg-[#0B0C11] border-[#222736] text-[#F3F4F6]"
              />
              <span className="text-[11px] text-[#A7ADBA] block">
                O assistente selecionado utilizará este texto como fonte de dados ao responder
                dúvidas.
              </span>
            </div>

            {/* Observações / Notas */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#F3F4F6]">
                Observações ou Lembrete do Gestor (Opcional)
              </Label>
              <Input
                placeholder="Ex: Atualizar quando lançar a turma do 2º semestre"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-[#F3F4F6]"
              />
            </div>

            {/* Toggle Ativo para IA */}
            <div className="flex items-center gap-2 pt-1 bg-[#1B1F2A]/60 p-2.5 rounded-lg border border-[#222736]">
              <input
                type="checkbox"
                id="kb_active_field"
                checked={formActive}
                onChange={(e) => setFormActive(e.target.checked)}
                className="rounded border-[#222736] bg-[#0B0C11] text-[#D4AF37] focus:ring-[#D4AF37] w-4 h-4 cursor-pointer"
              />
              <label
                htmlFor="kb_active_field"
                className="text-xs font-medium text-[#F3F4F6] cursor-pointer flex-1"
              >
                Ativo para IA (disponível para alimentar as respostas da Íris e da Secretária)
              </label>
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-3">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                disabled={saving}
                className="text-xs px-3 py-1.5 rounded-lg border border-[#222736] bg-[#1B1F2A] hover:bg-[#222736] text-[#A7ADBA] hover:text-[#F3F4F6] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold text-xs px-3.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'Gravando...' : 'Salvar Tópico'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 2: UPLOAD DE ARQUIVOS (PDF, DOCX, TXT, MD) */}
      <Dialog open={uploadModalOpen} onOpenChange={(open) => !open && setUploadModalOpen(false)}>
        <DialogContent className="max-w-md bg-[#151821] text-[#F3F4F6] border border-[#222736]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#F3F4F6] flex items-center gap-2">
              <FileUp className="w-5 h-5 text-[#3B82F6]" />
              Upload de Documento para a Base
            </DialogTitle>
            <DialogDescription className="text-xs text-[#A7ADBA]">
              Suba arquivos em formato <strong>PDF, DOCX, TXT ou MD</strong>. O servidor extrairá o
              texto com tabelas e formatação preservadas para você revisar e criar tópicos.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.txt,.md"
              onChange={handleFileUploadSelected}
              className="hidden"
            />

            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-[#222736] hover:border-[#D4AF37]/50 rounded-xl p-8 text-center cursor-pointer bg-[#0B0C11]/50 hover:bg-[#1B1F2A]/30 transition-all space-y-2"
            >
              {uploadingFile ? (
                <div className="space-y-2">
                  <Loader2 className="w-8 h-8 animate-spin text-[#D4AF37] mx-auto" />
                  <p className="text-xs font-semibold text-[#F3F4F6]">
                    Extraindo texto do documento...
                  </p>
                  <p className="text-[11px] text-[#A7ADBA]">
                    Preservando tabelas e parágrafos estruturados
                  </p>
                </div>
              ) : (
                <>
                  <Upload className="w-8 h-8 text-[#D4AF37] mx-auto" />
                  <p className="text-xs font-semibold text-[#F3F4F6]">
                    Clique para selecionar um arquivo do seu computador
                  </p>
                  <p className="text-[11px] text-[#A7ADBA]">
                    Suporta PDF selecionável, DOCX, XLSX, TXT e Markdown (até 10MB)
                  </p>
                </>
              )}
            </div>

            <div className="text-[11px] text-[#A7ADBA] bg-[#1B1F2A] p-2.5 rounded-lg border border-[#222736] flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-[#3B82F6] shrink-0 mt-0.5" />
              <span>
                Após a extração, você poderá pré-visualizar e editar os tópicos sugeridos antes de
                salvar na base oficial.
              </span>
            </div>
          </div>

          <DialogFooter>
            <button
              type="button"
              onClick={() => setUploadModalOpen(false)}
              className="text-xs px-3 py-1.5 rounded-lg border border-[#222736] bg-[#1B1F2A] text-[#A7ADBA] hover:text-[#F3F4F6]"
            >
              Fechar
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL 3: IMPORTAÇÃO EM LOTE / REVISÃO DE TÓPICOS SUGERIDOS */}
      <Dialog
        open={batchImportModalOpen}
        onOpenChange={(open) => !open && setBatchImportModalOpen(false)}
      >
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto bg-[#151821] text-[#F3F4F6] border border-[#222736]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#F3F4F6] flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#10B981]" />
              {previewingTopics ? 'Revisão dos Tópicos Sugeridos' : 'Importação de Texto em Lote'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#A7ADBA]">
              {previewingTopics
                ? 'Revise os tópicos gerados, ajuste títulos, categorias ou escopo do agente antes de confirmar a gravação.'
                : 'Cole um texto longo com seções, títulos ou tópicos numerados. O sistema sugerirá a divisão automática.'}
            </DialogDescription>
          </DialogHeader>

          {!previewingTopics ? (
            <div className="space-y-3 py-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-[#F3F4F6]">
                    Texto Completo para Divisão
                  </Label>
                  <span className="text-[11px] text-[#A7ADBA]">
                    {rawPastedText.length} caracteres
                  </span>
                </div>
                <Textarea
                  rows={12}
                  placeholder="Cole aqui o texto completo (manuais, propostas de cursos, políticas, FAQs)... Ex:
# Sobre a Empresa
A Infolegis atua com consultoria e treinamento...

# Cursos Oferecidos
Curso de Licitações (32h, R$ 1.890)..."
                  value={rawPastedText}
                  onChange={(e) => setRawPastedText(e.target.value)}
                  className="text-xs leading-relaxed bg-[#0B0C11] border-[#222736] text-[#F3F4F6] font-mono"
                />
              </div>

              <div className="p-2.5 rounded-lg bg-[#1B1F2A] border border-[#222736] text-[11px] text-[#A7ADBA] flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                <span>
                  O divisor identifica títulos em Markdown (<strong># Título</strong>), numeração (
                  <strong>1. Tópico</strong>) ou quebras de seção por linha em branco para criar
                  cards pré-estruturados.
                </span>
              </div>
            </div>
          ) : (
            /* LISTAGEM PARA REVISÃO DOS TÓPICOS SUGERIDOS */
            <div className="space-y-3 py-2">
              <div className="flex items-center justify-between bg-[#1B1F2A] p-2.5 rounded-lg border border-[#222736]">
                <span className="text-xs text-[#F3F4F6] font-medium">
                  {proposedTopics.filter((t) => t.selected).length} de {proposedTopics.length}{' '}
                  tópico(s) selecionado(s) para salvar
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setProposedTopics((prev) => prev.map((t) => ({ ...t, selected: true })))
                    }
                    className="text-[11px] text-[#D4AF37] hover:underline"
                  >
                    Marcar Todos
                  </button>
                  <span className="text-[#A7ADBA]">•</span>
                  <button
                    type="button"
                    onClick={() =>
                      setProposedTopics((prev) => prev.map((t) => ({ ...t, selected: false })))
                    }
                    className="text-[11px] text-[#A7ADBA] hover:underline"
                  >
                    Desmarcar
                  </button>
                </div>
              </div>

              <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
                {proposedTopics.map((topic, idx) => (
                  <div
                    key={topic.id}
                    className={`p-3 rounded-lg border transition-all space-y-2.5 ${
                      topic.selected
                        ? 'bg-[#151821] border-[#D4AF37]/50'
                        : 'bg-[#0B0C11]/50 border-[#222736] opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={topic.selected}
                          onChange={(e) =>
                            setProposedTopics((prev) =>
                              prev.map((t, i) =>
                                i === idx ? { ...t, selected: e.target.checked } : t,
                              ),
                            )
                          }
                          className="rounded border-[#222736] bg-[#0B0C11] text-[#D4AF37] w-4 h-4 cursor-pointer"
                        />
                        <span className="text-xs font-bold text-[#A7ADBA]">#{idx + 1}</span>
                        <input
                          value={topic.title}
                          onChange={(e) =>
                            setProposedTopics((prev) =>
                              prev.map((t, i) => (i === idx ? { ...t, title: e.target.value } : t)),
                            )
                          }
                          className="flex-1 h-8 px-2 text-xs font-bold bg-[#0B0C11] border border-[#222736] rounded text-[#F3F4F6]"
                          placeholder="Título do tópico"
                        />
                      </div>

                      {/* Dropdowns categoria e agente */}
                      <div className="flex items-center gap-1.5">
                        <select
                          value={topic.category}
                          onChange={(e) =>
                            setProposedTopics((prev) =>
                              prev.map((t, i) =>
                                i === idx
                                  ? { ...t, category: e.target.value as InfolegisKnowledgeCategory }
                                  : t,
                              ),
                            )
                          }
                          className="h-8 px-2 text-[11px] rounded bg-[#0B0C11] border border-[#222736] text-[#F3F4F6]"
                        >
                          <option value="sobre_empresa">Sobre a Empresa</option>
                          <option value="servicos">Serviços</option>
                          <option value="cursos">Cursos</option>
                          <option value="contato_endereco">Contato</option>
                          <option value="script_vendas">Script de Vendas</option>
                          <option value="faq_geral">FAQ Geral</option>
                          <option value="politicas">Políticas</option>
                        </select>

                        <select
                          value={topic.agent}
                          onChange={(e) =>
                            setProposedTopics((prev) =>
                              prev.map((t, i) =>
                                i === idx
                                  ? { ...t, agent: e.target.value as KnowledgeAgentScope }
                                  : t,
                              ),
                            )
                          }
                          className="h-8 px-2 text-[11px] rounded bg-[#0B0C11] border border-[#222736] text-[#F3F4F6]"
                        >
                          <option value="ambas">Ambas as IAs</option>
                          <option value="iris">Apenas Íris</option>
                          <option value="secretaria">Apenas Secretária</option>
                        </select>
                      </div>
                    </div>

                    <textarea
                      rows={3}
                      value={topic.content}
                      onChange={(e) =>
                        setProposedTopics((prev) =>
                          prev.map((t, i) => (i === idx ? { ...t, content: e.target.value } : t)),
                        )
                      }
                      className="w-full p-2 text-xs bg-[#0B0C11] border border-[#222736] rounded text-[#F3F4F6] font-mono leading-relaxed"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0 pt-3">
            {!previewingTopics ? (
              <>
                <button
                  type="button"
                  onClick={() => setBatchImportModalOpen(false)}
                  className="text-xs px-3 py-1.5 rounded-lg border border-[#222736] bg-[#1B1F2A] text-[#A7ADBA]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleProcessPastedText}
                  className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold text-xs px-3.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Sugerir Divisão em Tópicos</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setPreviewingTopics(false)}
                  className="text-xs px-3 py-1.5 rounded-lg border border-[#222736] bg-[#1B1F2A] text-[#A7ADBA]"
                >
                  Voltar ao Texto
                </button>
                <button
                  type="button"
                  disabled={savingBatch}
                  onClick={handleSaveProposedTopics}
                  className="bg-[#10B981] hover:bg-[#059669] text-white font-semibold text-xs px-3.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {savingBatch ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Salvando Tópicos...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        Confirmar e Salvar ({proposedTopics.filter((t) => t.selected).length})
                        Tópicos
                      </span>
                    </>
                  )}
                </button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL 4: MODELOS PRONTOS DE TREINO ("SKILLS" INTERNAS) */}
      <Dialog
        open={templatesModalOpen}
        onOpenChange={(open) => !open && setTemplatesModalOpen(false)}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-[#151821] text-[#F3F4F6] border border-[#222736]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#F3F4F6] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#D4AF37]" />
              Modelos Prontos de Treino (Templates Internos)
            </DialogTitle>
            <DialogDescription className="text-xs text-[#A7ADBA]">
              Selecione um template pré-estruturado por categoria para carregar no editor.
              Personalize com as regras reais da Infolegis antes de salvar.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-2.5 py-3">
            {KNOWLEDGE_SKILL_TEMPLATES.map((tmpl) => {
              const catConfig = CATEGORY_MAP[tmpl.category]
              const Icon = catConfig.icon
              const agentBadge = AGENT_BADGES[tmpl.agent]

              return (
                <div
                  key={tmpl.id}
                  className="p-3.5 rounded-xl bg-[#1B1F2A]/60 hover:bg-[#1B1F2A] border border-[#222736] transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#0B0C11] border border-[#222736] flex items-center justify-center text-[#D4AF37] shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-[#F3F4F6]">{tmpl.title}</h4>
                      <p className="text-[11px] text-[#A7ADBA] mt-0.5">{tmpl.description}</p>
                      <div className="flex items-center gap-1.5 mt-2">
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded font-semibold border ${catConfig.color}`}
                        >
                          {catConfig.label}
                        </span>
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded font-semibold border ${agentBadge.className}`}
                        >
                          {agentBadge.label}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleApplyTemplate(tmpl)}
                    className="h-8 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                  >
                    <span>Usar Modelo</span>
                  </button>
                </div>
              )
            })}
          </div>

          <DialogFooter>
            <button
              type="button"
              onClick={() => setTemplatesModalOpen(false)}
              className="text-xs px-3 py-1.5 rounded-lg border border-[#222736] bg-[#1B1F2A] text-[#A7ADBA]"
            >
              Fechar
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default UnifiedKnowledgeBaseView
