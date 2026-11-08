import React, { useState, useRef, useEffect } from 'react'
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
 * Menu dropdown com os 4 níveis, cores do tema (#D4AF37 / fundos escuros) e
 * etiqueta visual no botão. Persistência via callback do pai — atualização otimista.
 */
export const TaskPrioritySelector: React.FC<TaskPrioritySelectorProps> = ({
  value,
  onChange,
  disabled = false,
  compact = false,
  className,
}) => {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const style = getTaskPriorityStyle(value)

  useEffect(() => {
    if (!open) return
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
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
        <Flag className={cn(compact ? 'w-2.5 h-2.5' : 'w-3 h-3')} style={{ color: style.dot }} />
        {!disabled && <span className="text-[8px] leading-none opacity-70">▾</span>}
      </button>

      {open && !disabled && (
        <div
          role="menu"
          className="absolute right-0 bottom-full mb-1 z-50 min-w-[150px] rounded-lg border border-white/10 bg-[#161922] shadow-lg py-1 overflow-hidden"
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
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: pStyle.dot }}
                />
                <span className="flex-1">{pStyle.label}</span>
                <span className="text-[9px] text-[#64748B]">{pStyle.description}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
