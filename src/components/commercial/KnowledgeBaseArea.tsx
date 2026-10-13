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
  Building,
  GraduationCap,
  Briefcase,
  MapPin,
  MessageSquare,
  Search,
  Save,
  RotateCcw,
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
    icon: Building,
    color: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  servicos: {
    label: 'Serviços Oferecidos',
    icon: Briefcase,
    color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  cursos: {
    label: 'Cursos & Capacitações',
    icon: GraduationCap,
    color: 'bg-purple-50 text-purple-700 border-purple-200',
  },
  contato_endereco: {
    label: 'Contato & Endereço',
    icon: MapPin,
    color: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  script_vendas: {
    label: 'Script & Tom de Vendas',
    icon: MessageSquare,
    color: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  faq_geral: {
    label: 'Perguntas Frequentes (FAQ)',
    icon: HelpCircle,
    color: 'bg-slate-50 text-slate-700 border-slate-200',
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
    <div className="space-y-5">
      {/* Banner Explicativo sobre a Natasha */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 text-white shadow-xs border border-indigo-700/40">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0 mt-0.5">
              <Sparkles className="w-5 h-5 text-indigo-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">
                  Base de Conhecimento da Natasha • Atendente Virtual
                </h3>
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/30 text-[10px]">
                  Treinamento Ativo
                </Badge>
              </div>
              <p className="text-xs text-indigo-200 mt-1 leading-relaxed max-w-2xl">
                A Natasha (Atendente Virtual) consulta esta base para atender os clientes no
                WhatsApp em tempo real. Preencha e personalize as informações sobre o que a
                Infolegis faz, serviços, cursos, contatos e o script de vendas. Ela nunca inventará
                informações fora desta base.
              </p>
            </div>
          </div>

          {isGestor && (
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-9 gap-1.5 shrink-0 font-medium"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar Tópico</span>
            </Button>
          )}
        </div>
      </div>

      {/* Barra de Filtro e Busca */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Buscar por conteúdo, cursos, serviços..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-medium"
          >
            <option value="todos">Todas as Categorias</option>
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
        <div className="p-12 text-center text-xs text-slate-400">
          Carregando base de conhecimento da Infolegis...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 space-y-3">
          <BookOpen className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="font-semibold text-slate-700 text-sm">Nenhum tópico encontrado</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Cadastre os tópicos institucionais e comerciais da Infolegis para que a Natasha
            (Atendente Virtual) possa orientar os clientes de forma precisa.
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
                className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-xs transition-all flex flex-col overflow-hidden"
              >
                {/* Header do Card */}
                <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-indigo-600" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900 leading-tight truncate">
                        {item.title}
                      </h4>
                      <Badge className={`text-[10px] px-1.5 py-0.2 mt-1 border ${catConfig.color}`}>
                        {catConfig.label}
                      </Badge>
                    </div>
                  </div>

                  {isGestor && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 transition-colors"
                        title="Editar tópico"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id, item.title)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 transition-colors"
                        title="Excluir tópico"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Conteúdo */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {item.content}
                  </div>

                  {item.notes && (
                    <div
                      className={`p-2.5 rounded-xl text-[11px] flex items-start gap-2 ${
                        isPendingManager
                          ? 'bg-amber-50 border border-amber-200 text-amber-900 font-medium'
                          : 'bg-slate-50 border border-slate-100 text-slate-500'
                      }`}
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                      <span>{item.notes}</span>
                    </div>
                  )}
                </div>

                {/* Footer status */}
                <div className="px-4 py-2.5 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        item.is_active ? 'bg-emerald-500' : 'bg-slate-300'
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
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-white">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-600" />
              {editingItem ? 'Editar Conhecimento da Infolegis' : 'Novo Conhecimento da Infolegis'}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Essas informações alimentam a Natasha (Atendente Virtual) para responder clientes no
              WhatsApp com fidelidade e sem alucinações.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Categoria</Label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as InfolegisKnowledgeCategory)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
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
                <Label className="text-xs font-semibold text-slate-700">Ordem de Exibição</Label>
                <Input
                  type="number"
                  value={formOrder}
                  onChange={(e) => setFormOrder(parseInt(e.target.value, 10) || 1)}
                  className="text-xs h-9"
                  min={1}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">Título do Tópico</Label>
              <Input
                placeholder="Ex: Cursos de Gestão Pública e Licitações"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="text-xs h-9"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Conteúdo Oficial Detalhado
              </Label>
              <Textarea
                rows={6}
                placeholder="Descreva detalhadamente o que a Infolegis oferece, valores, prazos, carga horária, formatos online/presencial..."
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                className="text-xs leading-relaxed"
              />
              <span className="text-[11px] text-slate-400">
                O agente usará este texto exato como fonte de verdade para dialogar com os clientes.
              </span>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Notas ou Instruções para o Gestor (Opcional)
              </Label>
              <Input
                placeholder="Ex: Atualizar quando lançar a turma do 2º semestre"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="text-xs h-9"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="kb_active"
                checked={formActive}
                onChange={(e) => setFormActive(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <label
                htmlFor="kb_active"
                className="text-xs font-medium text-slate-700 cursor-pointer"
              >
                Tópico ativo (visível e utilizado pela Natasha)
              </label>
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-3">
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
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'Gravando...' : 'Salvar no Treinamento'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
