import React from 'react'
import {
  Smile,
  ThumbsUp,
  Heart,
  PartyPopper,
  Flame,
  Check,
  Star,
  Coffee,
  Rocket,
  AlertCircle,
  Clock,
  Sparkles,
} from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'

const EMOJI_CATEGORIES = [
  {
    name: 'Frequentes & Trabalho',
    emojis: ['👍', '👏', '✅', '🚀', '🔥', '🎉', '💡', '📌', '📊', '📈', '🤝', '🙌'],
  },
  {
    name: 'Expressões & Carinhas',
    emojis: [
      '😀',
      '😃',
      '😄',
      '😁',
      '😊',
      '😎',
      '🤩',
      '🤔',
      '🧐',
      '😅',
      '🙌',
      '🙏',
      '❤️',
      '💯',
      '✨',
      '💪',
    ],
  },
  {
    name: 'Documentos & Operacional',
    emojis: ['📄', '📁', '💼', '📅', '🕒', '✉️', '🔒', '🔑', '🎯', '⭐', '☕', '💻'],
  },
  {
    name: 'Status & Alertas',
    emojis: ['🟢', '🟡', '🔴', '⚠️', '🚨', '❓', '❗', '💬', '📢', '🔔', '🏷️', '📦'],
  },
]

interface EmojiPickerProps {
  onSelectEmoji: (emoji: string) => void
  disabled?: boolean
}

export const EmojiPicker: React.FC<EmojiPickerProps> = ({ onSelectEmoji, disabled }) => {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          className="h-9 w-9 text-[#94A3B8] hover:text-[#D4AF37] hover:bg-[#1B1F2A] rounded-lg transition-colors"
          title="Inserir emoji"
        >
          <Smile className="w-5 h-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        className="w-72 p-3 bg-[#161922] border border-white/10 shadow-xl rounded-2xl z-50 animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-1 border-b border-white/10">
            <span className="text-xs font-bold text-[#F8FAFC] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              Emojis da Equipe
            </span>
            <span className="text-[10px] text-[#64748B]">Clique para inserir</span>
          </div>

          <div className="max-h-60 overflow-y-auto space-y-3 pr-1">
            {EMOJI_CATEGORIES.map((category) => (
              <div key={category.name} className="space-y-1.5">
                <span className="text-[10px] font-semibold text-[#64748B] uppercase tracking-wider block">
                  {category.name}
                </span>
                <div className="grid grid-cols-6 gap-1">
                  {category.emojis.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => onSelectEmoji(emoji)}
                      className="h-8 w-8 flex items-center justify-center text-lg rounded-lg hover:bg-[#1B1F2A] hover:scale-125 transition-all duration-150 active:scale-95"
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
