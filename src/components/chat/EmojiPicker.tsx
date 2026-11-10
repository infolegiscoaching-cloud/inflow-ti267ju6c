import React, { useState, useEffect, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Search, Clock, Smile } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EMOJI_PALETTE, getRecentEmojis, recordRecentEmoji, EmojiItem } from '@/lib/emojis'

export interface EmojiPickerProps {
  onSelectEmoji?: (emoji: string) => void
  onSelect?: (emoji: string) => void
  disabled?: boolean
  className?: string
  buttonClassName?: string
  /** Contêiner cujo topo delimita a área útil: o painel nunca passa dele (ex.: janela do chat) */
  anchorRef?: React.RefObject<HTMLDivElement | null>
}

export const EmojiPicker: React.FC<EmojiPickerProps> = ({
  onSelectEmoji,
  onSelect,
  disabled = false,
  buttonClassName,
  anchorRef,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [activeCategory, setActiveCategory] = useState<string>('recentes')
  const [search, setSearch] = useState('')
  const [recentEmojis, setRecentEmojis] = useState<string[]>([])
  const [panelStyle, setPanelStyle] = useState<React.CSSProperties>({ bottom: 60, left: 8 })
  const containerRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const triggerSelect = (emoji: string) => {
    recordRecentEmoji(emoji)
    setRecentEmojis(getRecentEmojis())
    if (onSelectEmoji) onSelectEmoji(emoji)
    if (onSelect) onSelect(emoji)
  }

  useEffect(() => {
    if (isOpen) {
      setRecentEmojis(getRecentEmojis())
      setTimeout(() => inputRef.current?.focus(), 80)
    }
  }, [isOpen, anchorRef])

  // Fechar ao clicar fora
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        !(panelRef.current && panelRef.current.contains(target))
      ) {
        setIsOpen(false)
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen])

  // Posiciona o painel via portal: sempre abre para cima, alinhado ao gatilho e
  // inteiro dentro da viewport (nada de corte por overflow de containers pais)
  useEffect(() => {
    if (!isOpen) return
    const updatePosition = () => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      const panelWidth = window.innerWidth < 640 ? 320 : 384
      const margin = 8
      const left = Math.max(
        margin,
        Math.min(rect.right - panelWidth, window.innerWidth - panelWidth - margin),
      )
      // Limite superior: topo do contêiner âncora (a janela do chat) quando informado,
      // garantindo que o painel caiba inteiro na área visível da conversa
      const anchorTop = anchorRef?.current?.getBoundingClientRect().top
      const lowerBound = anchorTop != null ? anchorTop + margin : margin
      setPanelStyle({
        left,
        bottom: window.innerHeight - rect.top + margin,
        maxHeight: Math.max(200, rect.top - margin - lowerBound),
      })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [isOpen])

  // Filtragem de busca
  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return null
    const matches: EmojiItem[] = []
    const seen = new Set<string>()

    for (const cat of EMOJI_PALETTE) {
      for (const item of cat.emojis) {
        if (seen.has(item.emoji)) continue
        const inName = item.name.toLowerCase().includes(q)
        const inKw = item.keywords.some((k) => k.toLowerCase().includes(q))
        if (inName || inKw) {
          seen.add(item.emoji)
          matches.push(item)
        }
      }
    }
    return matches
  }, [search])

  return (
    <div className="relative inline-block" ref={containerRef}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={
          buttonClassName ||
          'h-9 w-9 sm:h-10 sm:w-10 text-[#94A3B8] hover:text-[#D4AF37] hover:bg-[#1B1F2A] rounded-xl'
        }
        title="Inserir emoji"
      >
        <Smile className="w-4 h-4 sm:w-5 sm:h-5" />
      </Button>

      {isOpen &&
        createPortal(
          <div
            ref={panelRef}
            className="dark fixed z-[9999] w-80 sm:w-96 rounded-2xl bg-slate-900/95 backdrop-blur-md shadow-2xl border border-slate-800/80 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            style={panelStyle}
          >
            {/* Barra de busca estilo WhatsApp */}
            <div className="p-2.5 border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  ref={inputRef}
                  type="text"
                  placeholder="Pesquisar emoji..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 transition"
                />
              </div>
            </div>

            {/* Categorias estilo WhatsApp */}
            {!search && (
              <div className="flex items-center px-1.5 py-1 border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/70 dark:bg-slate-900/70 overflow-x-auto scrollbar-none gap-0.5">
                <button
                  type="button"
                  onClick={() => setActiveCategory('recentes')}
                  title="Recentes"
                  className={`flex items-center justify-center w-8 h-8 rounded-lg text-sm transition shrink-0 ${
                    activeCategory === 'recentes'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30'
                      : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                </button>
                {EMOJI_PALETTE.map((cat) => {
                  const isActive = activeCategory === cat.id
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      title={cat.label}
                      className={`flex items-center justify-center w-8 h-8 rounded-lg text-base transition shrink-0 ${
                        isActive
                          ? 'bg-emerald-500/15 border border-emerald-500/30 scale-105'
                          : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/60 opacity-80 hover:opacity-100'
                      }`}
                    >
                      <span>{cat.icon}</span>
                    </button>
                  )
                })}
              </div>
            )}

            {/* Grid de Emojis */}
            <div className="flex-1 p-3 overflow-y-auto overflow-x-hidden scrollbar-thin">
              {search ? (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1 mb-2">
                    Resultados ({searchResults?.length || 0})
                  </div>
                  {searchResults && searchResults.length > 0 ? (
                    <div className="grid grid-cols-7 sm:grid-cols-8 gap-1">
                      {searchResults.map((item) => (
                        <button
                          key={item.emoji}
                          type="button"
                          onClick={() => triggerSelect(item.emoji)}
                          title={item.name}
                          className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 text-xl sm:text-2xl rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 active:scale-95 transition transform cursor-pointer"
                        >
                          {item.emoji}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-10 text-xs text-slate-400">
                      Nenhum emoji encontrado para &quot;{search}&quot;
                    </div>
                  )}
                </div>
              ) : activeCategory === 'recentes' ? (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1 mb-2">
                    Recentes & Frequentes
                  </div>
                  {recentEmojis.length > 0 ? (
                    <div className="grid grid-cols-7 sm:grid-cols-8 gap-1">
                      {recentEmojis.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => triggerSelect(emoji)}
                          className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 text-xl sm:text-2xl rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 active:scale-95 transition transform cursor-pointer"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-10 text-xs text-slate-400">
                      Seus emojis usados aparecerão aqui
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  {EMOJI_PALETTE.filter((c) => c.id === activeCategory).map((cat) => (
                    <div key={cat.id}>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1 mb-2">
                        {cat.label}
                      </div>
                      <div className="grid grid-cols-7 sm:grid-cols-8 gap-1">
                        {cat.emojis.map((item) => (
                          <button
                            key={item.emoji}
                            type="button"
                            onClick={() => triggerSelect(item.emoji)}
                            title={item.name}
                            className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 text-xl sm:text-2xl rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 active:scale-95 transition transform cursor-pointer"
                          >
                            {item.emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
export default EmojiPicker
