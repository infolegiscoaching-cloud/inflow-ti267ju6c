import React, { useState } from 'react'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  ListChecks,
  CheckCheck,
  Sparkles,
  Paperclip,
  Download,
  FileIcon,
  X,
  Upload,
  Pencil,
} from 'lucide-react'
import type { TaskAttachmentRecord } from '@/types'

export interface UnifiedChecklistItem {
  id: string
  text: string
  completed: boolean
  completed_at?: string
  completed_by?: string
  completed_by_name?: string
  badgeLabel?: string
  attachments?: TaskAttachmentRecord[]
  description?: string
  sector?: string
  routineId?: string
  routineTitle?: string
}

interface UnifiedChecklistViewProps {
  title?: string
  subtitle?: string
  items: UnifiedChecklistItem[]
  isGestor: boolean
  canAttach?: boolean
  onToggleItem: (item: UnifiedChecklistItem) => void
  onAddItem?: (text: string) => void
  onEditItem?: (id: string, newText: string) => void
  onRemoveItem?: (id: string) => void
  onAttachFiles?: (itemId: string, files: FileList | File[]) => void
  onRemoveAttachment?: (attachmentId: string) => void
  onGetAttachmentUrl?: (attachment: TaskAttachmentRecord) => string
  loading?: boolean
  emptyMessage?: string
  className?: string
  footerHint?: React.ReactNode
  onOpenHelp?: (item: UnifiedChecklistItem) => void
}

export const UnifiedChecklistView: React.FC<UnifiedChecklistViewProps> = ({
  title = 'Checklist de Pontos a Fazer',
  subtitle,
  items,
  isGestor,
  canAttach = true,
  onToggleItem,
  onAddItem,
  onEditItem,
  onRemoveItem,
  onAttachFiles,
  onRemoveAttachment,
  onGetAttachmentUrl,
  loading = false,
  emptyMessage = 'Nenhum ponto adicionado a este checklist.',
  className = '',
  footerHint,
  onOpenHelp,
}) => {
  const [newItemText, setNewItemText] = useState('')
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null)
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [editingText, setEditingText] = useState('')

  const startEditingItem = (item: UnifiedChecklistItem) => {
    setEditingItemId(item.id)
    setEditingText(item.text)
  }

  const cancelEditingItem = () => {
    setEditingItemId(null)
    setEditingText('')
  }

  const saveEditingItem = () => {
    if (!editingItemId || !onEditItem) return
    const trimmed = editingText.trim()
    if (trimmed && trimmed !== items.find((i) => i.id === editingItemId)?.text) {
      onEditItem(editingItemId, trimmed)
    }
    cancelEditingItem()
  }

  const totalItems = items.length
  const completedItems = items.filter((i) => i.completed).length
  const percent = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0
  const isAllDone = totalItems > 0 && completedItems === totalItems

  const handleAdd = () => {
    if (!newItemText.trim() || !onAddItem) return
    onAddItem(newItemText.trim())
    setNewItemText('')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleAdd()
    }
  }

  return (
    <div
      className={`rounded-xl border border-white/10 bg-[#1B1F2A]/60 p-3.5 sm:p-4 space-y-3.5 transition-all shadow-xs ${className}`}
    >
      {/* 1. TÍTULO DO CHECKLIST EM DESTAQUE E PERCENTUAL */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0">
              <ListChecks className="w-4 h-4" />
            </div>
            <h3 className="text-sm sm:text-base font-bold text-[#F8FAFC] tracking-tight">
              {title}
            </h3>
          </div>
          {subtitle && <p className="text-xs text-[#CBD5E1] pl-9">{subtitle}</p>}
        </div>

        {/* Badge do percentual final */}
        <div className="flex items-center gap-2 pl-9 sm:pl-0">
          <Badge
            variant="outline"
            className={`text-xs font-bold px-2.5 py-1 transition-all ${
              isAllDone
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : percent > 0
                  ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30'
                  : 'bg-[#161922] text-[#CBD5E1] border-white/10'
            }`}
          >
            {isAllDone ? (
              <span className="flex items-center gap-1">
                <CheckCheck className="w-3.5 h-3.5" />
                100% Concluído
              </span>
            ) : (
              <span>{percent}% Concluído</span>
            )}
          </Badge>
          <span className="text-xs text-[#CBD5E1] font-medium whitespace-nowrap">
            ({completedItems}/{totalItems})
          </span>
        </div>
      </div>

      {/* 2. BARRA DE PERCENTUAL DE CONCLUSÃO (avança automaticamente) */}
      <div className="space-y-1">
        <Progress
          value={percent}
          className={`h-2.5 bg-white/10 transition-all rounded-full overflow-hidden ${
            isAllDone ? '[&>div]:bg-emerald-500' : '[&>div]:bg-[#D4AF37]'
          }`}
        />
        <div className="flex items-center justify-between text-[11px] text-[#CBD5E1] px-0.5">
          <span>
            {totalItems === 0
              ? 'Nenhum ponto cadastrado'
              : completedItems === 0
                ? 'Nenhum ponto concluído ainda'
                : `${completedItems} de ${totalItems} ${
                    totalItems === 1 ? 'ponto marcado' : 'pontos marcados'
                  }`}
          </span>
          {isAllDone && (
            <span className="text-emerald-400 font-semibold flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              Todos os pontos concluídos!
            </span>
          )}
        </div>
      </div>

      {/* 3. LISTA DOS PONTOS A SEREM FEITOS */}
      <div className="space-y-1.5 min-h-0 max-h-[460px] overflow-y-auto pr-0.5 custom-scrollbar pb-16">
        {items.length === 0 ? (
          <div className="py-6 text-center text-[#CBD5E1] bg-[#161922]/70 rounded-xl border border-dashed border-white/10 px-3">
            <p className="text-xs font-medium text-[#CBD5E1]">{emptyMessage}</p>
            {isGestor && (
              <p className="text-[11px] text-[#64748B] mt-0.5">
                Utilize o campo abaixo para criar e salvar os pontos deste checklist.
              </p>
            )}
          </div>
        ) : (
          items.map((item, index) => {
            const isCompleted = !!item.completed
            const isEditingItem = editingItemId === item.id
            const itemAttachments = item.attachments || []

            return (
              <div
                key={item.id || index}
                className={`group rounded-xl border text-xs transition-all duration-150 select-none ${
                  isCompleted
                    ? 'bg-emerald-500/5 border-emerald-500/20 text-[#CBD5E1]'
                    : 'bg-[#161922] border-white/10 hover:border-[#D4AF37]/40 hover:shadow-2xs text-[#F8FAFC]'
                }`}
              >
                <div className="flex items-start sm:items-center justify-between gap-3 p-2.5 sm:p-3">
                  {/* Modo edição (renomear ponto): editor fora do botão de marcar */}
                  {isEditingItem ? (
                    <div className="flex items-center gap-1.5 flex-1 min-w-0 py-0.5">
                      <Input
                        autoFocus
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            saveEditingItem()
                          } else if (e.key === 'Escape') {
                            e.preventDefault()
                            cancelEditingItem()
                          }
                        }}
                        className="h-7 text-xs sm:text-sm bg-[#0B0C11] border-[#D4AF37]/40 text-[#F8FAFC] focus-visible:ring-[#D4AF37]/60"
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={saveEditingItem}
                        disabled={!editingText.trim()}
                        className="h-7 px-2.5 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white gap-1 shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Salvar
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={cancelEditingItem}
                        className="h-7 px-2 text-[11px] text-[#CBD5E1] hover:text-[#F8FAFC] shrink-0"
                      >
                        Cancelar
                      </Button>
                    </div>
                  ) : (
                    /* Botão de toque confortável (área mínima 40px no mobile para acessibilidade) */
                    <button
                      type="button"
                      onClick={() => onToggleItem(item)}
                      disabled={loading}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]/60 rounded-md"
                    >
                      <div className="shrink-0 mt-0.5 sm:mt-0">
                        {isCompleted ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400 fill-emerald-500/20 transition-transform active:scale-95" />
                        ) : (
                          <Circle className="w-5 h-5 text-[#475569] group-hover:text-[#D4AF37] transition-colors" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <span
                          className={`text-xs sm:text-sm leading-snug break-words transition-all duration-150 ${
                            isCompleted
                              ? 'line-through text-[#64748B] italic'
                              : 'text-[#F8FAFC] font-medium'
                          }`}
                        >
                          {item.text}
                        </span>

                        {/* Metadata: quem marcou e quando (se houver) */}
                        {(item.completed_by_name || item.completed_at || item.badgeLabel) && (
                          <div className="flex items-center gap-2 mt-0.5 text-[10px] text-[#CBD5E1] flex-wrap">
                            {item.badgeLabel && (
                              <span className="font-semibold text-[#D4AF37]">
                                {item.badgeLabel}
                              </span>
                            )}
                            {item.completed_by_name && isCompleted && (
                              <span>Marcado por {item.completed_by_name}</span>
                            )}
                          </div>
                        )}
                      </div>
                    </button>
                  )}

                  <div className="flex items-center gap-1 shrink-0 self-center">
                    {isEditingItem && onRemoveItem && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => onRemoveItem(item.id)}
                        className="h-7 w-7 text-[#CBD5E1] hover:text-rose-400 hover:bg-rose-500/10 shrink-0 transition-colors"
                        title="Remover ponto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                    {/* Botão de Editar Ponto (renomear) */}
                    {onEditItem && !isEditingItem && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => startEditingItem(item)}
                        className="h-7 w-7 text-[#CBD5E1] hover:text-[#D4AF37] hover:bg-[#D4AF37]/10 shrink-0 transition-colors"
                        title="Editar texto deste ponto"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                    )}

                    {/* Botão de Ajuda Infolegis */}
                    {onOpenHelp && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpenHelp(item)
                        }}
                        className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 hover:text-indigo-200 border border-indigo-500/25 shadow-2xs text-[11px] font-semibold transition-all group/help"
                        title="Dúvida nesta atividade? Pedir ajuda à Íris"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] group-hover/help:rotate-12 transition-transform" />
                        <span className="font-bold">Infolegis</span>
                        <span className="text-[10px] text-indigo-400 font-medium hidden sm:inline">
                          Ajuda
                        </span>
                      </button>
                    )}

                    {/* Botão de Anexar Arquivo no Item do Checklist */}
                    {canAttach && onAttachFiles && (
                      <label
                        className="cursor-pointer inline-flex items-center justify-center h-7 px-2 rounded-lg text-[#CBD5E1] hover:text-[#D4AF37] hover:bg-[#D4AF37]/10 border border-transparent hover:border-[#D4AF37]/25 transition-all text-[11px] font-medium gap-1"
                        title="Anexar arquivo a este ponto do checklist"
                      >
                        <Paperclip className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span className="hidden sm:inline">Anexar</span>
                        <input
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files && e.target.files.length > 0) {
                              setUploadingItemId(item.id)
                              onAttachFiles(item.id, e.target.files)
                              e.target.value = ''
                            }
                          }}
                        />
                      </label>
                    )}

                    {/* Apenas Gestor pode remover itens já cadastrados */}
                    {isGestor && onRemoveItem && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => onRemoveItem(item.id)}
                        className="h-7 w-7 text-[#CBD5E1] hover:text-rose-400 hover:bg-rose-500/10 shrink-0 transition-colors"
                        title="Remover ponto (exclusivo para gestor)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                {/* Lista de Arquivos Anexados ao Item do Checklist */}
                {itemAttachments.length > 0 && (
                  <div className="px-3 pb-2.5 pt-0.5 border-t border-white/5 flex flex-wrap gap-1.5 items-center">
                    <span className="text-[10px] font-bold text-[#CBD5E1] flex items-center gap-1 mr-1">
                      <Paperclip className="w-3 h-3 text-[#D4AF37]" />
                      Anexos ({itemAttachments.length}):
                    </span>
                    {itemAttachments.map((att) => {
                      const fileUrl = onGetAttachmentUrl ? onGetAttachmentUrl(att) : '#'
                      const fileName = att.name || att.file || 'Arquivo'

                      return (
                        <div
                          key={att.id}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-[#161922] border border-white/10 text-[#CBD5E1] text-[11px] hover:border-[#D4AF37]/40 transition-all max-w-[200px]"
                        >
                          <FileIcon className="w-3 h-3 text-[#D4AF37] shrink-0" />
                          <a
                            href={fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            download={fileName}
                            title={`Baixar ou abrir: ${fileName}`}
                            className="truncate text-[11px] hover:text-[#D4AF37] hover:underline flex-1"
                          >
                            {fileName}
                          </a>
                          <a
                            href={fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            download={fileName}
                            title="Baixar arquivo"
                            className="text-[#CBD5E1] hover:text-[#D4AF37] shrink-0"
                          >
                            <Download className="w-3 h-3" />
                          </a>
                          {canAttach && onRemoveAttachment && (
                            <button
                              type="button"
                              onClick={() => onRemoveAttachment(att.id)}
                              className="text-[#CBD5E1] hover:text-rose-400 ml-0.5 shrink-0"
                              title="Remover este anexo"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* 4. CRIAÇÃO DE NOVOS PONTOS (EXCLUSIVO PARA GESTOR) */}
      {isGestor && onAddItem && (
        <div className="pt-1 border-t border-white/10">
          <div className="flex items-center gap-2">
            <Input
              placeholder="Adicionar novo ponto ao checklist..."
              value={newItemText}
              onChange={(e) => setNewItemText(e.target.value)}
              onKeyDown={handleKeyDown}
              className="h-9 text-xs sm:text-sm bg-[#0B0C11] border-white/10 text-[#F8FAFC] focus-visible:ring-[#D4AF37]/60 shadow-2xs"
            />
            <Button
              type="button"
              size="sm"
              onClick={handleAdd}
              disabled={!newItemText.trim()}
              className="h-9 text-xs font-semibold bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] gap-1.5 shrink-0 px-3 shadow-2xs shimmer-sheen"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar</span>
            </Button>
          </div>
          <p className="text-[10px] text-[#CBD5E1] mt-1 pl-1">
            Dica do Gestor: Pressione Enter para adicionar o ponto rapidamente.
          </p>
        </div>
      )}

      {/* Sugestão de conclusão: nunca auto-conclui — lembra o usuário do fluxo pelo modal */}
      {footerHint && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 flex items-start gap-2 text-xs">
          <Sparkles className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          <div className="text-[#CBD5E1]">{footerHint}</div>
        </div>
      )}

      {/* Se for colaborador, aviso discreto de modo de visualização e marcação */}
      {!isGestor && (
        <div className="pt-1 text-[11px] text-[#CBD5E1] flex items-center justify-between border-t border-white/10 px-1 gap-2 flex-wrap">
          <span>Modo Colaborador: marque ou desmarque os pontos conforme avançar.</span>
          <span className="text-[#64748B] text-[10px]">Criação restrita a gestores</span>
        </div>
      )}
    </div>
  )
}
