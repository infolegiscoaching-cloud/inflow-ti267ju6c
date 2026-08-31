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
          className="h-9 w-9 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
          title="Inserir emoji"
        >
          <Smile className="w-5 h-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        className="w-72 p-3 bg-white border border-slate-200 shadow-xl rounded-2xl z-50 animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-1 border-b border-slate-100">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              Emojis da Equipe
            </span>
            <span className="text-[10px] text-slate-400">Clique para inserir</span>
          </div>

          <div className="max-h-60 overflow-y-auto space-y-3 pr-1">
            {EMOJI_CATEGORIES.map((category) => (
              <div key={category.name} className="space-y-1.5">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                  {category.name}
                </span>
                <div className="grid grid-cols-6 gap-1">
                  {category.emojis.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => onSelectEmoji(emoji)}
                      className="h-8 w-8 flex items-center justify-center text-lg rounded-lg hover:bg-indigo-50 hover:scale-125 transition-all duration-150 active:scale-95"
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
