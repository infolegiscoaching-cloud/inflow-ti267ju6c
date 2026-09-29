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
  onRemoveItem?: (id: string) => void
  onAttachFiles?: (itemId: string, files: FileList | File[]) => void
  onRemoveAttachment?: (attachmentId: string) => void
  onGetAttachmentUrl?: (attachment: TaskAttachmentRecord) => string
  loading?: boolean
  emptyMessage?: string
  className?: string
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
  onRemoveItem,
  onAttachFiles,
  onRemoveAttachment,
  onGetAttachmentUrl,
  loading = false,
  emptyMessage = 'Nenhum ponto adicionado a este checklist.',
  className = '',
  onOpenHelp,
}) => {
  const [newItemText, setNewItemText] = useState('')
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null)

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
      className={`rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5 sm:p-4 space-y-3.5 transition-all shadow-xs ${className}`}
    >
      {/* 1. TÍTULO DO CHECKLIST EM DESTAQUE E PERCENTUAL */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-100/80 text-indigo-700 flex items-center justify-center shrink-0">
              <ListChecks className="w-4 h-4" />
            </div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
              {title}
            </h3>
          </div>
          {subtitle && <p className="text-xs text-slate-500 pl-9">{subtitle}</p>}
        </div>

        {/* Badge do percentual final */}
        <div className="flex items-center gap-2 pl-9 sm:pl-0">
          <Badge
            variant="outline"
            className={`text-xs font-bold px-2.5 py-1 transition-all ${
              isAllDone
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 ring-1 ring-emerald-300/40'
                : percent > 0
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  : 'bg-white text-slate-600 border-slate-200'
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
          <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
            ({completedItems}/{totalItems})
          </span>
        </div>
      </div>

      {/* 2. BARRA DE PERCENTUAL DE CONCLUSÃO (avança automaticamente) */}
      <div className="space-y-1">
        <Progress
          value={percent}
          className={`h-2.5 bg-slate-200/80 transition-all rounded-full overflow-hidden ${
            isAllDone ? '[&>div]:bg-emerald-600' : '[&>div]:bg-indigo-600'
          }`}
        />
        <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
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
            <span className="text-emerald-600 font-semibold flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              Todos os pontos concluídos!
            </span>
          )}
        </div>
      </div>

      {/* 3. LISTA DOS PONTOS A SEREM FEITOS */}
      <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
        {items.length === 0 ? (
          <div className="py-6 text-center text-slate-400 bg-white/70 rounded-xl border border-dashed border-slate-200 px-3">
            <p className="text-xs font-medium text-slate-500">{emptyMessage}</p>
            {isGestor && (
              <p className="text-[11px] text-slate-400 mt-0.5">
                Utilize o campo abaixo para criar e salvar os pontos deste checklist.
              </p>
            )}
          </div>
        ) : (
          items.map((item, index) => {
            const isCompleted = !!item.completed
            const itemAttachments = item.attachments || []

            return (
              <div
                key={item.id || index}
                className={`group rounded-xl border text-xs transition-all duration-150 select-none ${
                  isCompleted
                    ? 'bg-emerald-50/50 border-emerald-200/90 text-slate-400'
                    : 'bg-white border-slate-200 hover:border-indigo-300 hover:shadow-2xs text-slate-800'
                }`}
              >
                <div className="flex items-start sm:items-center justify-between gap-3 p-2.5 sm:p-3">
                  {/* Botão de toque confortável (área mínima 40px no mobile para acessibilidade) */}
                  <button
                    type="button"
                    onClick={() => onToggleItem(item)}
                    disabled={loading}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded-md"
                  >
                    <div className="shrink-0 mt-0.5 sm:mt-0">
                      {isCompleted ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 fill-emerald-100 transition-transform active:scale-95" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-300 group-hover:text-indigo-600 transition-colors" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <span
                        className={`text-xs sm:text-sm leading-snug break-words transition-all duration-150 ${
                          isCompleted
                            ? 'line-through text-slate-400 italic'
                            : 'text-slate-800 font-medium'
                        }`}
                      >
                        {item.text}
                      </span>

                      {/* Metadata: quem marcou e quando (se houver) */}
                      {(item.completed_by_name || item.completed_at || item.badgeLabel) && (
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400 flex-wrap">
                          {item.badgeLabel && (
                            <span className="font-semibold text-indigo-600">{item.badgeLabel}</span>
                          )}
                          {item.completed_by_name && isCompleted && (
                            <span>Marcado por {item.completed_by_name}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0 self-center">
                    {/* Botão de Ajuda Infolegis */}
                    {onOpenHelp && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpenHelp(item)
                        }}
                        className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-gradient-to-r from-purple-50 via-indigo-50 to-purple-50 hover:from-purple-100 hover:to-indigo-100 text-indigo-700 hover:text-indigo-900 border border-indigo-200/80 shadow-2xs text-[11px] font-semibold transition-all group/help"
                        title="Dúvida nesta atividade? Pedir ajuda à IA Infolegis"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600 group-hover/help:rotate-12 transition-transform" />
                        <span className="font-bold">Infolegis</span>
                        <span className="text-[10px] text-indigo-500 font-medium hidden sm:inline">
                          Ajuda
                        </span>
                      </button>
                    )}

                    {/* Botão de Anexar Arquivo no Item do Checklist */}
                    {canAttach && onAttachFiles && (
                      <label
                        className="cursor-pointer inline-flex items-center justify-center h-7 px-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 border border-transparent hover:border-indigo-200 transition-all text-[11px] font-medium gap-1"
                        title="Anexar arquivo a este ponto do checklist"
                      >
                        <Paperclip className="w-3.5 h-3.5 text-indigo-500" />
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
                        className="h-7 w-7 text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0 transition-colors"
                        title="Remover ponto (exclusivo para gestor)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                {/* Lista de Arquivos Anexados ao Item do Checklist */}
                {itemAttachments.length > 0 && (
                  <div className="px-3 pb-2.5 pt-0.5 border-t border-slate-100 flex flex-wrap gap-1.5 items-center">
                    <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1 mr-1">
                      <Paperclip className="w-3 h-3 text-indigo-500" />
                      Anexos ({itemAttachments.length}):
                    </span>
                    {itemAttachments.map((att) => {
                      const fileUrl = onGetAttachmentUrl ? onGetAttachmentUrl(att) : '#'
                      const fileName = att.name || att.file || 'Arquivo'

                      return (
                        <div
                          key={att.id}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-slate-100/90 border border-slate-200 text-slate-700 text-[11px] hover:bg-white hover:border-indigo-300 transition-all max-w-[200px]"
                        >
                          <FileIcon className="w-3 h-3 text-indigo-500 shrink-0" />
                          <a
                            href={fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            download={fileName}
                            title={`Baixar ou abrir: ${fileName}`}
                            className="truncate text-[11px] hover:text-indigo-600 hover:underline flex-1"
                          >
                            {fileName}
                          </a>
                          <a
                            href={fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            download={fileName}
                            title="Baixar arquivo"
                            className="text-slate-400 hover:text-indigo-600 shrink-0"
                          >
                            <Download className="w-3 h-3" />
                          </a>
                          {canAttach && onRemoveAttachment && (
                            <button
                              type="button"
                              onClick={() => onRemoveAttachment(att.id)}
                              className="text-slate-400 hover:text-rose-600 ml-0.5 shrink-0"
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
        <div className="pt-1 border-t border-slate-200/60">
          <div className="flex items-center gap-2">
            <Input
              placeholder="Adicionar novo ponto ao checklist..."
              value={newItemText}
              onChange={(e) => setNewItemText(e.target.value)}
              onKeyDown={handleKeyDown}
              className="h-9 text-xs sm:text-sm bg-white border-slate-300 focus-visible:ring-indigo-500 shadow-2xs"
            />
            <Button
              type="button"
              size="sm"
              onClick={handleAdd}
              disabled={!newItemText.trim()}
              className="h-9 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shrink-0 px-3 shadow-2xs"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar</span>
            </Button>
          </div>
          <p className="text-[10px] text-slate-400 mt-1 pl-1">
            Dica do Gestor: Pressione Enter para adicionar o ponto rapidamente.
          </p>
        </div>
      )}

      {/* Se for colaborador, aviso discreto de modo de visualização e marcação */}
      {!isGestor && (
        <div className="pt-1 text-[11px] text-slate-500 flex items-center justify-between border-t border-slate-200/60 px-1">
          <span>Modo Colaborador: marque ou desmarque os pontos conforme avançar.</span>
          <span className="text-slate-400 text-[10px]">Criação restrita a gestores</span>
        </div>
      )}
    </div>
  )
}
