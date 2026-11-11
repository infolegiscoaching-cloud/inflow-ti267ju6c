import React, { useState, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Flag } from 'lucide-react'
import type { TaskPriority } from '@/types'
import { TASK_PRIORITIES } from '@/types'
import { getTaskPriorityStyle } from '@/lib/formatters'
import { cn } from '@/lib/utils'

interface TaskPrioritySelectorProps {
  /** Prioridade atual da tarefa (undefined = Média padrão) */
  value?: string | null
  /** Persistência feita pelo pai (taskService.update) */
  onChange: (priority: TaskPriority) => void
  /** Quem pode editar (mesma permissão de mover/editar tarefa) */
  disabled?: boolean
  /** Compacto: usado no cartão do colaborador */
  compact?: boolean
  className?: string
}

/**
 * Seletor de prioridade reutilizável (Kanban + cartão individual do colaborador).
 * O menu abre em PORTAL fixo sobre o body (z-index máximo), por cima de todos os
 * elementos vizinhos — nunca é cortado por overflow hidden de cartões/containers,
 * em qualquer posição da tarefa (primeira, última ou intermediária).
 * Persistência via callback do pai — atualização otimista.
 */
export const TaskPrioritySelector: React.FC<TaskPrioritySelectorProps> = ({
  value,
  onChange,
  disabled = false,
  compact = false,
  className,
}) => {
  const [open, setOpen] = useState(false)
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const style = getTaskPriorityStyle(value)

  // Calcula a posição do menu a partir do rect do botão (portal em position:fixed)
  const updateMenuPosition = useCallback(() => {
    if (!containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const menuHeight = 4 * 34 + 8 // ~4 opções + padding do menu
    const menuWidth = 190
    const spaceBelow = window.innerHeight - rect.bottom
    // Abre para cima se não couber abaixo (tarefas no fim do quadro)
    const openUpwards = spaceBelow < menuHeight + 8 && rect.top > menuHeight + 8
    const top = openUpwards ? rect.top - menuHeight - 6 : rect.bottom + 6
    // Não deixa o menu sair da tela pela direita
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8))
    setMenuPosition({ top, left })
  }, [])

  // Reposiciona ao abrir, ao rolar e ao redimensionar (menu acompanha o botão)
  useEffect(() => {
    if (!open) {
      setMenuPosition(null)
      return
    }
    updateMenuPosition()
    const handleScrollOrResize = () => updateMenuPosition()
    window.addEventListener('scroll', handleScrollOrResize, true)
    window.addEventListener('resize', handleScrollOrResize)
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true)
      window.removeEventListener('resize', handleScrollOrResize)
    }
  }, [open, updateMenuPosition])

  useEffect(() => {
    if (!open) return
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const handleSelect = (priority: TaskPriority) => {
    setOpen(false)
    if (priority !== value) onChange(priority)
  }

  return (
    <div ref={containerRef} className={cn('relative inline-flex', className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        title={disabled ? 'Você não tem permissão para alterar a prioridade' : 'Alterar prioridade'}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cn(
          'flex items-center gap-1 rounded-md border font-semibold transition-all',
          compact ? 'text-[9px] px-1.5 py-0' : 'text-[10px] px-2 py-0.5',
          disabled && 'cursor-not-allowed opacity-60',
          style.badge,
          !disabled && 'hover:brightness-125',
        )}
      >
        <Flag className={cn('w-2.5 h-2.5 shrink-0', style.text)} />
        <span className="leading-none">{style.label}</span>
        {!disabled && <span className="text-[8px] leading-none opacity-70">▾</span>}
      </button>

      {open &&
        !disabled &&
        menuPosition &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: menuPosition.top, left: menuPosition.left, width: 190 }}
            className="fixed z-[9999] rounded-lg border border-white/10 bg-[#161922] shadow-2xl py-1 overflow-visible"
            onClick={(e) => e.stopPropagation()}
          >
            {TASK_PRIORITIES.map((priority) => {
              const pStyle = getTaskPriorityStyle(priority)
              const isActive = priority === (value || 'Média')
              return (
                <button
                  key={priority}
                  type="button"
                  role="menuitem"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleSelect(priority)
                  }}
                  className={cn(
                    'w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] transition-colors text-left',
                    isActive
                      ? 'bg-[#0F111A] text-[#F8FAFC] font-bold'
                      : 'text-[#CBD5E1] hover:bg-[#0F111A] hover:text-[#F8FAFC]',
                  )}
                >
                  <span className={cn('w-2 h-2 rounded-full shrink-0', pStyle.marker)} />
                  <span className="flex-1">{pStyle.label}</span>
                  <span className="text-[9px] text-[#64748B]">{pStyle.description}</span>
                </button>
              )
            })}
          </div>,
          document.body,
        )}
    </div>
  )
}
