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
      <div className="bg-white p-2 rounded-2xl border border-slate-200/90 shadow-2xs grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setTab('extrair')}
          className={`p-3 rounded-xl text-left transition-all flex items-center gap-3 ${
            tab === 'extrair'
              ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-md shadow-red-600/30 ring-1 ring-white/20'
              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-transparent'
          }`}
        >
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              tab === 'extrair'
                ? 'bg-white/20 text-white'
                : 'bg-white text-rose-600 border border-slate-200'
            }`}
          >
            <Youtube className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-sm font-bold leading-tight">Extrair com Legenda</span>
            <span
              className={`text-[11px] line-clamp-1 ${tab === 'extrair' ? 'text-rose-100' : 'text-slate-500'}`}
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
              ? 'bg-gradient-to-r from-slate-800 to-indigo-700 text-white shadow-md shadow-indigo-900/30 ring-1 ring-white/20'
              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-transparent'
          }`}
        >
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              tab === 'transcrever'
                ? 'bg-white/20 text-white'
                : 'bg-white text-indigo-600 border border-slate-200'
            }`}
          >
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-sm font-bold leading-tight">Transcrever (IA Whisper)</span>
            <span
              className={`text-[11px] line-clamp-1 ${tab === 'transcrever' ? 'text-indigo-100' : 'text-slate-500'}`}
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
