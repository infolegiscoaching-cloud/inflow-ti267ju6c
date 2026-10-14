import React, { useState } from 'react'
import { Youtube, Sparkles, FileText } from 'lucide-react'
import { YouTubeTranscribeView } from '@/components/youtube/YouTubeTranscribeView'
import { YouTubeExtractView } from '@/components/youtube/YouTubeExtractView'

type YouTubeTab = 'extrair' | 'transcrever'

// Módulo YouTube com 2 modos:
// - Extrair (legenda oficial via YouTube Data API) — view original
// - Transcrever (Whisper na VPS, para vídeos SEM legenda) — novo
export const YouTubeView: React.FC = () => {
  const [tab, setTab] = useState<YouTubeTab>('extrair')

  return (
    <div className="space-y-6">
      {/* Seletor de modo */}
      <div className="bg-[#161922] p-2 rounded-2xl border border-white/10 shadow-2xs grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setTab('extrair')}
          className={`p-3 rounded-xl text-left transition-all flex items-center gap-3 ${
            tab === 'extrair'
              ? 'bg-gradient-to-r from-red-600/90 to-rose-600/90 text-white shadow-md shadow-red-600/20 ring-1 ring-white/10'
              : 'bg-[#1B1F2A] hover:bg-[#222736] text-[#94A3B8] hover:text-[#F8FAFC] border border-white/10'
          }`}
        >
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              tab === 'extrair'
                ? 'bg-white/10 text-white border border-white/20'
                : 'bg-[#0B0C11] text-rose-400 border border-white/10'
            }`}
          >
            <Youtube className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-sm font-bold leading-tight">Extrair com Legenda</span>
            <span
              className={`text-[11px] line-clamp-1 ${tab === 'extrair' ? 'text-rose-100' : 'text-[#64748B]'}`}
            >
              Usa a legenda oficial do YouTube (rápido)
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('transcrever')}
          className={`p-3 rounded-xl text-left transition-all flex items-center gap-3 ${
            tab === 'transcrever'
              ? 'bg-gradient-to-r from-[#1B1F2A] to-indigo-900/60 text-white shadow-md shadow-indigo-900/20 ring-1 ring-[#D4AF37]/30'
              : 'bg-[#1B1F2A] hover:bg-[#222736] text-[#94A3B8] hover:text-[#F8FAFC] border border-white/10'
          }`}
        >
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              tab === 'transcrever'
                ? 'bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30'
                : 'bg-[#0B0C11] text-indigo-400 border border-white/10'
            }`}
          >
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-sm font-bold leading-tight">Transcrever (IA Whisper)</span>
            <span
              className={`text-[11px] line-clamp-1 ${tab === 'transcrever' ? 'text-[#D4AF37]' : 'text-[#64748B]'}`}
            >
              Vídeos SEM legenda — IA na nossa VPS
            </span>
          </div>
        </button>
      </div>

      {tab === 'extrair' && <YouTubeExtractView />}
      {tab === 'transcrever' && <YouTubeTranscribeView />}
    </div>
  )
}
export default YouTubeView
