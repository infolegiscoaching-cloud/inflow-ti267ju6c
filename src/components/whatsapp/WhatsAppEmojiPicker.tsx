import React, { useState } from 'react'
import { Smile, Sparkles, Search } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'

const EMOJI_CATEGORIES = [
  {
    name: 'Frequentes & Atendimento',
    emojis: ['👍', '👏', '✅', '🚀', '🔥', '🎉', '💡', '📌', '🤝', '🙌', '🙏', '❤️'],
  },
  {
    name: 'Carinhas & Expressões',
    emojis: [
      '😀',
      '😃',
      '😄',
      '😁',
      '😊',
      '😉',
      '😎',
      '🤩',
      '😍',
      '🤔',
      '🧐',
      '😅',
      '😌',
      '👋',
      '👌',
      '💪',
      '✨',
      '💯',
    ],
  },
  {
    name: 'Documentos & Comercial',
    emojis: [
      '📄',
      '📁',
      '💼',
      '📊',
      '📈',
      '📅',
      '🕒',
      '✉️',
      '🔒',
      '🔑',
      '🎯',
      '⭐',
      '☕',
      '💻',
      '📱',
      '📞',
      '💰',
      '💳',
    ],
  },
  {
    name: 'Status, Prioridade & Alertas',
    emojis: ['🟢', '🟡', '🔴', '⚠️', '🚨', '❓', '❗', '💬', '📢', '🔔', '🏷️', '📦'],
  },
]

interface WhatsAppEmojiPickerProps {
  onSelectEmoji: (emoji: string) => void
  disabled?: boolean
  className?: string
  buttonClassName?: string
}

export const WhatsAppEmojiPicker: React.FC<WhatsAppEmojiPickerProps> = ({
  onSelectEmoji,
  disabled,
  className,
  buttonClassName,
}) => {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')

  const handleSelect = (emoji: string) => {
    onSelectEmoji(emoji)
    // Manter popover aberto para permitir digitar múltiplos emojis de forma ágil,
    // semelhante ao WhatsApp Web
  }

  const filteredCategories = search.trim()
    ? EMOJI_CATEGORIES.map((cat) => ({
        ...cat,
        emojis: cat.emojis.filter((e) => e.includes(search.trim())),
      })).filter((cat) => cat.emojis.length > 0)
    : EMOJI_CATEGORIES

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={
            buttonClassName ||
            'w-10 h-10 rounded-full text-[#94A3B8] hover:text-[#D4AF37] hover:bg-[#1B1F2A] flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'
          }
          title="Inserir emoji"
        >
          <Smile className="w-5 h-5" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={10}
        className={`w-72 sm:w-80 p-3 bg-[#161922] border border-white/10 shadow-2xl rounded-2xl z-50 text-[#F8FAFC] animate-in fade-in zoom-in-95 duration-150 ${className || ''}`}
      >
        <div className="space-y-2.5">
          {/* Header */}
          <div className="flex items-center justify-between pb-1 border-b border-white/10">
            <span className="text-xs font-bold text-[#F8FAFC] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              Emojis do Atendimento
            </span>
            <span className="text-[10px] text-[#94A3B8]">WhatsApp Comercial</span>
          </div>

          {/* Lista por Categorias */}
          <div className="max-h-60 overflow-y-auto space-y-3 pr-1 custom-scrollbar">
            {filteredCategories.map((category) => (
              <div key={category.name} className="space-y-1.5">
                <span className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider block">
                  {category.name}
                </span>
                <div className="grid grid-cols-6 sm:grid-cols-7 gap-1">
                  {category.emojis.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleSelect(emoji)}
                      className="h-8 w-8 flex items-center justify-center text-lg rounded-lg hover:bg-[#1B1F2A] hover:scale-125 transition-all duration-100 active:scale-95 cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
