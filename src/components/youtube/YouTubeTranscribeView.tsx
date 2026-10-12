import React, { useState, useEffect, useRef } from 'react'
import {
  Youtube,
  FileText,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Download,
  BookPlus,
  Sparkles,
  ListMusic,
  RefreshCw,
  Square,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import pb from '@/lib/pocketbase/client'

interface TranscriptItem {
  id: string
  url: string
  video_id: string
  title: string
  status: 'pendente' | 'transcrevendo' | 'coletando' | 'concluido' | 'erro'
  transcript: string
  error: string
  created: string
}

const STATUS_LABEL: Record<string, string> = {
  pendente: 'Na fila',
  transcrevendo: 'Baixando áudio na VPS…',
  coletando: 'Finalizando… (vídeos longos levam ~20-30 min)',
  concluido: 'Pronto',
  erro: 'Erro',
}

const STATUS_COLOR: Record<string, string> = {
  pendente: 'bg-amber-50 text-amber-700 border-amber-200',
  transcrevendo: 'bg-blue-50 text-blue-700 border-blue-200',
  coletando: 'bg-blue-50 text-blue-700 border-blue-200',
  concluido: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  erro: 'bg-red-50 text-red-700 border-red-200',
}

const displayTitle = (item: TranscriptItem) => {
  const t = item.title || ''
  if (/^(cmd:|read:|wait\||coleta\|)/.test(t)) {
    return t.split('|')[1] || 'Vídeo ' + item.video_id
  }
  return t || 'Vídeo ' + item.video_id
}

export const YouTubeTranscribeView: React.FC = () => {
  const { toast } = useToast()
  const [url, setUrl] = useState('')
  const [items, setItems] = useState<TranscriptItem[]>([])
  const [sending, setSending] = useState(false)
  const [savingId, setSavingId] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const load = async () => {
    try {
      const res = await pb.send<{ ok: boolean; items: TranscriptItem[] }>(
        '/backend/v1/youtube/transcripts',
        { method: 'GET' },
      )
      setItems(res.items || [])
    } catch (_) {
      // silencioso: polling recupera no próximo ciclo
    }
  }

  useEffect(() => {
    load()
    timer.current = setInterval(() => {
      load()
    }, 6000)
    return () => {
      if (timer.current) clearInterval(timer.current)
    }
  }, [])

  const submit = async () => {
    if (!url.trim()) {
      toast({ title: 'Cole a URL do vídeo', variant: 'destructive' })
      return
    }
    setSending(true)
    try {
      const res = await pb.send<{ ok: boolean; id: string; status: string; existed: boolean }>(
        '/backend/v1/youtube/transcribe',
        { method: 'POST', body: { url: url.trim() } },
      )
      if (res.existed) {
        toast({ title: 'Este vídeo já foi transcrito', description: 'Veja na lista abaixo.' })
      } else {
        toast({
          title: 'Transcrição solicitada!',
          description: 'O Whisper na VPS está trabalhando. Acompanhe abaixo — atualiza sozinho.',
        })
      }
      setUrl('')
      load()
    } catch (err: unknown) {
      const e = err as { data?: { error?: string }; message?: string }
      toast({
        title: 'Erro',
        description: e?.data?.error || e?.message || 'Falha ao solicitar.',
        variant: 'destructive',
      })
    } finally {
      setSending(false)
    }
  }

  const saveToKnowledge = async (item: TranscriptItem) => {
    setSavingId(item.id)
    try {
      await pb.send('/backend/v1/knowledge/from-transcript', {
        method: 'POST',
        body: { transcript_id: item.id },
      })
      toast({
        title: 'Salvo na Base de Conhecimento!',
        description: 'Os agentes já podem usar este conteúdo.',
      })
      load()
    } catch (err: unknown) {
      const e = err as { data?: { error?: string }; message?: string }
      toast({
        title: 'Erro ao salvar',
        description: e?.data?.error || e?.message || 'Falha.',
        variant: 'destructive',
      })
    } finally {
      setSavingId(null)
    }
  }

  const downloadTxt = (item: TranscriptItem) => {
    const blob = new Blob([item.transcript], { type: 'text/plain;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `transcricao-${item.video_id}.txt`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-slate-800 via-slate-700 to-indigo-700 text-white p-6 shadow-xl relative overflow-hidden">
        <div className="absolute -right-8 -bottom-8 w-48 h-48 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="relative space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold backdrop-blur-xs border border-white/15">
            <Sparkles className="w-3.5 h-3.5" />
            <span>IA Whisper na VPS Infolegis</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Youtube className="w-7 h-7" /> Transcrever Vídeo (sem legenda)
          </h2>
          <p className="text-sm text-white/80">
            Cole a URL do vídeo e a IA Whisper transcreve automaticamente — mesmo sem legenda.
            Depois, salve na Base de Conhecimento para os agentes responderem com esse conteúdo.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row gap-3">
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
            className="flex-1"
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
            }}
          />
          <Button onClick={submit} disabled={sending} className="bg-indigo-600 hover:bg-indigo-700">
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileText className="w-4 h-4" />
            )}
            {sending ? 'Enviando…' : 'Transcrever'}
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        {items.length === 0 && (
          <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-10 text-center space-y-2">
            <ListMusic className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm text-slate-500">
              Nenhuma transcrição ainda. Cole a URL acima para começar.
            </p>
          </div>
        )}
        {items.length > 0 && items.some((i) => i.status === 'concluido') && (
          <div className="flex justify-end">
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={() => {
                const prontos = items.filter((i) => i.status === 'concluido' && i.transcript)
                if (prontos.length === 0) return
                const div = '='.repeat(80)
                const blocks: string[] = []
                blocks.push(div)
                blocks.push('INFLOW - TRANSCRIÇÕES YOUTUBE (IA Whisper)')
                blocks.push(`Data: ${new Date().toLocaleString('pt-BR')}`)
                blocks.push(`Total: ${prontos.length} vídeo(s)`)
                blocks.push(div)
                blocks.push('')
                prontos.forEach((p, idx) => {
                  blocks.push(`[VÍDEO ${idx + 1} DE ${prontos.length}]`)
                  blocks.push(`TÍTULO: ${displayTitle(p)}`)
                  blocks.push(`LINK: ${p.url}`)
                  blocks.push('')
                  blocks.push('TRANSCRIÇÃO:')
                  blocks.push(p.transcript)
                  blocks.push('')
                  blocks.push('-'.repeat(80))
                  blocks.push('')
                })
                const blob = new Blob([blocks.join('\n')], { type: 'text/plain;charset=utf-8' })
                const a = document.createElement('a')
                a.href = URL.createObjectURL(blob)
                a.download = `inflow-transcricoes-lote-${new Date().toISOString().slice(0, 10)}.txt`
                a.click()
                URL.revokeObjectURL(a.href)
                toast({
                  title: 'Download em lote iniciado',
                  description: `${prontos.length} transcrições num único .TXT.`,
                })
              }}
            >
              <Download className="w-3 h-3" /> Baixar todas (
              {items.filter((i) => i.status === 'concluido').length})
            </Button>
          </div>
        )}
        {items.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={`https://i.ytimg.com/vi/${item.video_id}/mqdefault.jpg`}
                  alt={displayTitle(item)}
                  className="w-16 h-9 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                  onError={(e) => {
                    ;(e.target as HTMLImageElement).style.display = 'none'
                  }}
                />
                <Badge
                  className={
                    STATUS_COLOR[item.status] || 'bg-slate-50 text-slate-700 border-slate-200'
                  }
                >
                  {(item.status === 'transcrevendo' ||
                    item.status === 'coletando' ||
                    item.status === 'pendente') && (
                    <Loader2 className="w-3 h-3 animate-spin mr-1 inline" />
                  )}
                  {item.status === 'concluido' && <CheckCircle2 className="w-3 h-3 mr-1 inline" />}
                  {item.status === 'erro' && <AlertCircle className="w-3 h-3 mr-1 inline" />}
                  {STATUS_LABEL[item.status] || item.status}
                </Badge>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium text-slate-800 hover:text-indigo-600 truncate"
                >
                  {displayTitle(item)}
                </a>
              </div>
              <div className="flex gap-2">
                {(item.status === 'pendente' ||
                  item.status === 'transcrevendo' ||
                  item.status === 'coletando') && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={sending}
                    className="border-red-200 text-red-600 hover:bg-red-50"
                    onClick={async () => {
                      setSending(true)
                      try {
                        await pb.send('/backend/v1/youtube/transcripts/' + item.id + '/cancel', {
                          method: 'POST',
                          body: {},
                        })
                        toast({
                          title: 'Cancelado',
                          description: 'A transcrição foi interrompida.',
                        })
                        load()
                      } catch (err2: unknown) {
                        const e2 = err2 as { data?: { error?: string }; message?: string }
                        toast({
                          title: 'Erro',
                          description: e2?.data?.error || 'Falha ao cancelar.',
                          variant: 'destructive',
                        })
                      } finally {
                        setSending(false)
                      }
                    }}
                  >
                    <Square className="w-3 h-3" /> Parar
                  </Button>
                )}
                {item.status === 'concluido' && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => downloadTxt(item)}>
                      <Download className="w-3 h-3" /> Baixar
                    </Button>
                    <Button
                      size="sm"
                      className="bg-emerald-600 hover:bg-emerald-700"
                      disabled={savingId === item.id}
                      onClick={() => saveToKnowledge(item)}
                    >
                      {savingId === item.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <BookPlus className="w-3 h-3" />
                      )}
                      Salvar na Base
                    </Button>
                  </>
                )}
              </div>
            </div>
            {item.status === 'erro' && item.error && (
              <p className="text-xs text-red-600 bg-red-50 rounded-lg p-2">
                {item.error.slice(0, 300)}
              </p>
            )}
            {item.status === 'erro' && (
              <Button
                size="sm"
                variant="outline"
                disabled={sending}
                onClick={async () => {
                  setSending(true)
                  try {
                    await pb.send('/backend/v1/youtube/transcribe', {
                      method: 'POST',
                      body: { url: item.url, force: true },
                    })
                    toast({ title: 'Reenviado!', description: 'Transcrevendo novamente na VPS…' })
                    load()
                  } catch (err2: unknown) {
                    const e2 = err2 as { data?: { error?: string }; message?: string }
                    toast({
                      title: 'Erro',
                      description: e2?.data?.error || 'Falha.',
                      variant: 'destructive',
                    })
                  } finally {
                    setSending(false)
                  }
                }}
              >
                <RefreshCw className="w-3 h-3" /> Tentar de novo
              </Button>
            )}
            {item.status === 'concluido' && (
              <>
                <button
                  type="button"
                  onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
                  className="text-xs text-indigo-600 hover:underline font-medium"
                >
                  {expandedId === item.id ? 'Ocultar texto' : 'Ver texto completo'}
                </button>
                <pre
                  className={`text-xs text-slate-600 bg-slate-50 rounded-lg p-3 overflow-auto whitespace-pre-wrap ${
                    expandedId === item.id ? 'max-h-96' : 'max-h-24'
                  }`}
                >
                  {item.transcript.slice(0, expandedId === item.id ? 5000 : 300)}
                  {item.transcript.length > (expandedId === item.id ? 5000 : 300) ? '…' : ''}
                </pre>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
export default YouTubeTranscribeView
