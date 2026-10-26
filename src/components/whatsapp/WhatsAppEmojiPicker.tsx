import React, { useState, useEffect, useRef, useMemo } from 'react'
import { Search, Clock, Smile } from 'lucide-react'
import { EMOJI_PALETTE, getRecentEmojis, recordRecentEmoji, EmojiItem } from '@/lib/emojis'

export interface WhatsAppEmojiPickerProps {
  onSelectEmoji?: (emoji: string) => void
  onSelect?: (emoji: string) => void
  disabled?: boolean
  className?: string
  buttonClassName?: string
}

export const WhatsAppEmojiPicker: React.FC<WhatsAppEmojiPickerProps> = ({
  onSelectEmoji,
  onSelect,
  disabled = false,
  buttonClassName,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [activeCategory, setActiveCategory] = useState<string>('recentes')
  const [search, setSearch] = useState('')
  const [recentEmojis, setRecentEmojis] = useState<string[]>([])
  const containerRef = useRef<HTMLDivElement>(null)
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
  }, [isOpen])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen])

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
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={
          buttonClassName ||
          'w-10 h-10 rounded-full text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1B1F2A] flex items-center justify-center shrink-0 transition-colors disabled:opacity-50'
        }
        title="Inserir emoji"
      >
        <Smile className="w-5 h-5" />
      </button>

      {isOpen && (
        <div
          className="absolute bottom-12 left-0 sm:left-2 z-50 w-80 sm:w-96 rounded-2xl bg-[#1f2c34] text-[#e9edef] border border-[#2a3942] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          style={{ height: '390px' }}
        >
          {/* Barra de busca estilo WhatsApp escuro */}
          <div className="p-2.5 border-b border-[#2a3942] bg-[#111b21]">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-[#8696a0] absolute left-3 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                placeholder="Pesquisar emoji no WhatsApp..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-full bg-[#202c33] border border-transparent focus:border-[#00a884] focus:outline-none text-[#e9edef] placeholder-[#8696a0] transition"
              />
            </div>
          </div>

          {/* Categorias estilo WhatsApp oficial */}
          {!search && (
            <div className="flex items-center px-1.5 py-1 border-b border-[#2a3942] bg-[#111b21]/70 overflow-x-auto scrollbar-none gap-0.5">
              <button
                type="button"
                onClick={() => setActiveCategory('recentes')}
                title="Recentes"
                className={`flex items-center justify-center w-8 h-8 rounded-lg text-sm transition shrink-0 ${
                  activeCategory === 'recentes'
                    ? 'bg-[#00a884]/20 text-[#00a884] font-bold border border-[#00a884]/40'
                    : 'text-[#8696a0] hover:text-[#e9edef] hover:bg-[#202c33]'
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
                        ? 'bg-[#00a884]/20 border border-[#00a884]/40 scale-105'
                        : 'text-[#8696a0] hover:bg-[#202c33] opacity-80 hover:opacity-100'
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
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8696a0] px-1 mb-2">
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
                        className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 text-xl sm:text-2xl rounded-lg hover:bg-[#202c33] active:scale-95 transition transform cursor-pointer"
                      >
                        {item.emoji}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-10 text-xs text-[#8696a0]">
                    Nenhum emoji encontrado para &quot;{search}&quot;
                  </div>
                )}
              </div>
            ) : activeCategory === 'recentes' ? (
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8696a0] px-1 mb-2">
                  Recentes & Frequentes
                </div>
                {recentEmojis.length > 0 ? (
                  <div className="grid grid-cols-7 sm:grid-cols-8 gap-1">
                    {recentEmojis.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => triggerSelect(emoji)}
                        className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 text-xl sm:text-2xl rounded-lg hover:bg-[#202c33] active:scale-95 transition transform cursor-pointer"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-10 text-xs text-[#8696a0]">
                    Seus emojis usados aparecerão aqui
                  </div>
                )}
              </div>
            ) : (
              <div>
                {EMOJI_PALETTE.filter((c) => c.id === activeCategory).map((cat) => (
                  <div key={cat.id}>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8696a0] px-1 mb-2">
                      {cat.label}
                    </div>
                    <div className="grid grid-cols-7 sm:grid-cols-8 gap-1">
                      {cat.emojis.map((item) => (
                        <button
                          key={item.emoji}
                          type="button"
                          onClick={() => triggerSelect(item.emoji)}
                          title={item.name}
                          className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 text-xl sm:text-2xl rounded-lg hover:bg-[#202c33] active:scale-95 transition transform cursor-pointer"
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
        </div>
      )}
    </div>
  )
}
export default WhatsAppEmojiPicker
