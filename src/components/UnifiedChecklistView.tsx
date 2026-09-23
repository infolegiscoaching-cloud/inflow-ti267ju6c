import React, { useState } from 'react'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CheckCircle2, Circle, Plus, Trash2, ListChecks, CheckCheck, Sparkles } from 'lucide-react'
import type { TaskChecklistItem } from '@/types'

export interface UnifiedChecklistItem {
  id: string
  text: string
  completed: boolean
  completed_at?: string
  completed_by?: string
  completed_by_name?: string
  badgeLabel?: string
}

interface UnifiedChecklistViewProps {
  title?: string
  subtitle?: string
  items: UnifiedChecklistItem[]
  isGestor: boolean
  onToggleItem: (item: UnifiedChecklistItem) => void
  onAddItem?: (text: string) => void
  onRemoveItem?: (id: string) => void
  loading?: boolean
  emptyMessage?: string
  className?: string
}

export const UnifiedChecklistView: React.FC<UnifiedChecklistViewProps> = ({
  title = 'Checklist de Pontos a Fazer',
  subtitle,
  items,
  isGestor,
  onToggleItem,
  onAddItem,
  onRemoveItem,
  loading = false,
  emptyMessage = 'Nenhum ponto adicionado a este checklist.',
  className = '',
}) => {
  const [newItemText, setNewItemText] = useState('')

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

            return (
              <div
                key={item.id || index}
                className={`group flex items-start sm:items-center justify-between gap-3 p-2.5 sm:p-3 rounded-xl border text-xs transition-all duration-150 select-none ${
                  isCompleted
                    ? 'bg-emerald-50/50 border-emerald-200/90 text-slate-400'
                    : 'bg-white border-slate-200 hover:border-indigo-300 hover:shadow-2xs text-slate-800'
                }`}
              >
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

                {/* Apenas Gestor pode remover itens já cadastrados */}
                {isGestor && onRemoveItem && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => onRemoveItem(item.id)}
                    className="h-7 w-7 text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0 self-center transition-colors"
                    title="Remover ponto (exclusivo para gestor)"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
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
