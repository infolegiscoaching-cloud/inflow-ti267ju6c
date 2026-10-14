import React, { useState, useEffect } from 'react'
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
  MessageSquare,
  Search,
  Save,
  RotateCcw,
  FileText,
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
import type { InfolegisKnowledgeRecord, InfolegisKnowledgeCategory } from '@/types'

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
}

interface KnowledgeBaseAreaProps {
  isGestor: boolean
}

export const KnowledgeBaseArea: React.FC<KnowledgeBaseAreaProps> = ({ isGestor }) => {
  const { toast } = useToast()
  const [items, setItems] = useState<InfolegisKnowledgeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('todos')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<InfolegisKnowledgeRecord | null>(null)

  // Form states
  const [formCategory, setFormCategory] = useState<InfolegisKnowledgeCategory>('sobre_empresa')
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

  const handleOpenCreate = () => {
    setEditingItem(null)
    setFormCategory('sobre_empresa')
    setFormTitle('')
    setFormContent('')
    setFormNotes('')
    setFormOrder(items.length + 1)
    setFormActive(true)
    setModalOpen(true)
  }

  const handleOpenEdit = (item: InfolegisKnowledgeRecord) => {
    setEditingItem(item)
    setFormCategory(item.category)
    setFormTitle(item.title)
    setFormContent(item.content)
    setFormNotes(item.notes || '')
    setFormOrder(item.order || 1)
    setFormActive(item.is_active ?? true)
    setModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formTitle.trim() || !formContent.trim()) {
      toast({
        title: 'Campos obrigatórios',
        description: 'Preencha o título e o conteúdo.',
        variant: 'destructive',
      })
      return
    }

    setSaving(true)
    try {
      if (editingItem) {
        await knowledgeService.update(editingItem.id, {
          category: formCategory,
          title: formTitle.trim(),
          content: formContent.trim(),
          notes: formNotes.trim(),
          order: formOrder,
          is_active: formActive,
        })
        toast({
          title: 'Registro atualizado',
          description: 'A base de conhecimento foi atualizada com sucesso.',
        })
      } else {
        await knowledgeService.create({
          category: formCategory,
          title: formTitle.trim(),
          content: formContent.trim(),
          notes: formNotes.trim(),
          order: formOrder,
          is_active: formActive,
        })
        toast({
          title: 'Registro adicionado',
          description: 'Novo conhecimento cadastrado para a Natasha (Atendente Virtual).',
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
    if (!confirm(`Deseja realmente remover o tópico "${title}"?`)) return
    try {
      await knowledgeService.delete(id)
      toast({
        title: 'Registro removido',
        description: 'Tópico excluído da base de conhecimento.',
      })
      await loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao excluir',
        description: err.message || 'Falha ao remover registro.',
        variant: 'destructive',
      })
    }
  }

  const filteredItems = items.filter((item) => {
    if (selectedCategory !== 'todos' && item.category !== selectedCategory) return false
    if (search.trim()) {
      const q = search.toLowerCase()
      const inTitle = item.title.toLowerCase().includes(q)
      const inContent = item.content.toLowerCase().includes(q)
      const inNotes = (item.notes || '').toLowerCase().includes(q)
      if (!inTitle && !inContent && !inNotes) return false
    }
    return true
  })

  return (
    <div className="space-y-3 sm:space-y-3.5">
      {/* Barra de Título Compacta e Busca */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-[#151821] p-3 rounded-lg border border-[#222736]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#1B1F2A] border border-[#222736] text-[#D4AF37] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs sm:text-sm font-bold text-[#F3F4F6]">
                Base da Íris (Atendente Virtual)
              </h3>
              <span className="bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 text-[10px] font-bold px-1.5 py-0.2 rounded uppercase">
                Treinada
              </span>
            </div>
            <p className="text-[11px] text-[#A7ADBA]">
              Fontes oficiais consultadas pela Íris para responder no WhatsApp em tempo real.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 self-end sm:self-auto">
          {isGestor && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs h-8 px-3 rounded-lg gap-1.5 shrink-0 font-semibold inline-flex items-center transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Adicionar Tópico</span>
            </button>
          )}
        </div>
      </div>

      {/* Barra de Filtro e Busca */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-[#151821] p-2.5 rounded-lg border border-[#222736]">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#A7ADBA]" />
          <input
            placeholder="Buscar por conteúdo, cursos, serviços..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 h-8 text-xs rounded-lg bg-[#0B0C11] border border-[#222736] text-[#F3F4F6] placeholder:text-[#A7ADBA]/60 focus:border-[#D4AF37]/50 transition-colors"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="h-8 px-2.5 rounded-lg border border-[#222736] bg-[#0B0C11] text-xs text-[#F3F4F6] font-medium cursor-pointer"
          >
            <option value="todos">Todas Categorias</option>
            <option value="sobre_empresa">Sobre a Empresa</option>
            <option value="servicos">Serviços Oferecidos</option>
            <option value="cursos">Cursos & Capacitações</option>
            <option value="contato_endereco">Contato & Endereço</option>
            <option value="script_vendas">Script de Vendas</option>
            <option value="faq_geral">FAQ Geral</option>
          </select>
        </div>
      </div>

      {/* Grid de Cards de Conhecimento */}
      {loading ? (
        <div className="p-12 text-center text-xs text-[#64748B]">
          Carregando base de conhecimento da Infolegis...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-[#161922] rounded-xl p-12 text-center border border-white/10 space-y-3">
          <BookOpen className="w-10 h-10 text-[#475569] mx-auto" />
          <p className="font-semibold text-[#CBD5E1] text-sm">Nenhum tópico encontrado</p>
          <p className="text-xs text-[#64748B] max-w-md mx-auto">
            Cadastre os tópicos institucionais e comerciais da Infolegis para que a Íris (Atendente
            Virtual) possa orientar os clientes de forma precisa.
          </p>
          {isGestor && (
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              Cadastrar Primeiro Tópico
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const catConfig = CATEGORY_MAP[item.category] || CATEGORY_MAP.sobre_empresa
            const Icon = catConfig.icon
            const isPendingManager = (item.notes || '').includes('[PREENCHER PELO GESTOR]')

            return (
              <div
                key={item.id}
                className="bg-[#151821] rounded-lg border border-[#222736] transition-all flex flex-col overflow-hidden"
              >
                {/* Header do Card */}
                <div className="p-4 border-b border-[#222736] bg-[#1B1F2A]/50 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#1B1F2A] border border-[#222736] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-[#D4AF37]" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[#F3F4F6] leading-tight truncate">
                        {item.title}
                      </h4>
                      <span
                        className={`inline-block text-[10px] px-1.5 py-0.2 mt-1 rounded font-semibold border ${catConfig.color}`}
                      >
                        {catConfig.label}
                      </span>
                    </div>
                  </div>

                  {isGestor && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-lg text-[#A7ADBA] hover:text-[#D4AF37] hover:bg-[#1B1F2A] transition-colors"
                        title="Editar tópico"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id, item.title)}
                        className="p-1.5 rounded-lg text-[#A7ADBA] hover:text-[#EF4444] hover:bg-[#1B1F2A] transition-colors"
                        title="Excluir tópico"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Conteúdo */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="text-xs text-[#F3F4F6]/90 whitespace-pre-wrap leading-relaxed">
                    {item.content}
                  </div>

                  {item.notes && (
                    <div
                      className={`p-2.5 rounded-lg text-[11px] flex items-start gap-2 ${
                        isPendingManager
                          ? 'bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] font-medium'
                          : 'bg-[#1B1F2A] border border-[#222736] text-[#A7ADBA]'
                      }`}
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#F59E0B]" />
                      <span>{item.notes}</span>
                    </div>
                  )}
                </div>

                {/* Footer status */}
                <div className="px-4 py-2.5 bg-[#1B1F2A]/40 border-t border-[#222736] flex items-center justify-between text-[11px] text-[#A7ADBA]">
                  <span className="flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        item.is_active ? 'bg-[#10B981]' : 'bg-[#222736]'
                      }`}
                    />
                    <span>{item.is_active ? 'Ativo para IA' : 'Inativo'}</span>
                  </span>
                  <span>Ordem: {item.order || 1}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal de Criação / Edição de Tópico da Base de Conhecimento */}
      <Dialog open={modalOpen} onOpenChange={(open) => !open && setModalOpen(false)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-[#151821] text-[#F3F4F6] border border-[#222736]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#F3F4F6] flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#D4AF37]" />
              {editingItem ? 'Editar Conhecimento da Infolegis' : 'Novo Conhecimento da Infolegis'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#A7ADBA]">
              Essas informações alimentam a Íris (Atendente Virtual) para responder clientes no
              WhatsApp com fidelidade e sem alucinações.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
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
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#F3F4F6]">Ordem de Exibição</Label>
                <Input
                  type="number"
                  value={formOrder}
                  onChange={(e) => setFormOrder(parseInt(e.target.value, 10) || 1)}
                  className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-[#F3F4F6]"
                  min={1}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#F3F4F6]">Título do Tópico</Label>
              <Input
                placeholder="Ex: Cursos de Gestão Pública e Licitações"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-[#F3F4F6]"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#F3F4F6]">
                Conteúdo Oficial Detalhado
              </Label>
              <Textarea
                rows={6}
                placeholder="Descreva detalhadamente o que a Infolegis oferece, valores, prazos, carga horária, formatos online/presencial..."
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                className="text-xs leading-relaxed bg-[#0B0C11] border-[#222736] text-[#F3F4F6]"
              />
              <span className="text-[11px] text-[#A7ADBA]">
                O agente usará este texto exato como fonte de verdade para dialogar com os clientes.
              </span>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#F3F4F6]">
                Notas ou Instruções para o Gestor (Opcional)
              </Label>
              <Input
                placeholder="Ex: Atualizar quando lançar a turma do 2º semestre"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-[#F3F4F6]"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="kb_active"
                checked={formActive}
                onChange={(e) => setFormActive(e.target.checked)}
                className="rounded border-[#222736] bg-[#0B0C11] text-[#D4AF37] focus:ring-[#D4AF37]"
              />
              <label
                htmlFor="kb_active"
                className="text-xs font-medium text-[#F3F4F6] cursor-pointer"
              >
                Tópico ativo (visível e utilizado pela Íris)
              </label>
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                className="text-xs px-3 py-1.5 rounded-lg border border-[#222736] bg-[#1B1F2A] hover:bg-[#222736] text-[#A7ADBA] hover:text-[#F3F4F6] transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold text-xs px-3.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'Gravando...' : 'Salvar no Treinamento'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
