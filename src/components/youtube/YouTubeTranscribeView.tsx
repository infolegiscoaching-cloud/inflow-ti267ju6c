import React, { useState, useEffect, useRef, useMemo } from 'react'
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
  Search,
  CheckSquare,
  ExternalLink,
  Calendar,
  Filter,
  ArrowUpDown,
  Captions,
  Tv,
  Info,
  Clock,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useToast } from '@/hooks/use-toast'
import pb from '@/lib/pocketbase/client'
import {
  youtubeService,
  type YouTubeVideoItem,
  type YouTubeChannelInfo,
} from '@/services/youtubeService'

export interface TranscriptItem {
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

const displayTitle = (item: { title?: string; video_id: string }) => {
  const t = item.title || ''
  if (/^(cmd:|read:|wait\||coleta\|)/.test(t)) {
    return t.split('|')[1] || 'Vídeo ' + item.video_id
  }
  return t || 'Vídeo ' + item.video_id
}

const BATCH_LIMIT = 10

export const YouTubeTranscribeView: React.FC = () => {
  const { toast } = useToast()
  const [url, setUrl] = useState('')
  const [items, setItems] = useState<TranscriptItem[]>([])
  const [sending, setSending] = useState(false)
  const [isSearchingChannel, setIsSearchingChannel] = useState(false)
  const [savingId, setSavingId] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  // Estado para listagem de canal/playlist
  const [channelInfo, setChannelInfo] = useState<YouTubeChannelInfo | null>(null)
  const [channelVideos, setChannelVideos] = useState<YouTubeVideoItem[]>([])
  const [nextPageToken, setNextPageToken] = useState<string | null>(null)
  const [selectedVideoIds, setSelectedVideoIds] = useState<Set<string>>(new Set())
  const [captionFilter, setCaptionFilter] = useState<'all' | 'with_caption' | 'without_caption'>(
    'all',
  )
  const [sortBy, setSortBy] = useState<'default' | 'caption_first' | 'newest'>('default')

  // Mapa rápido de video_id -> TranscriptItem para exibir status em tempo real nos cards do canal
  const transcriptMap = useMemo(() => {
    const map = new Map<string, TranscriptItem>()
    for (const it of items) {
      if (it.video_id) {
        map.set(it.video_id, it)
      }
    }
    return map
  }, [items])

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

  // Ação principal: aceita URL de canal (@handle, /channel/, /playlist/) ou de vídeo direto
  const handleMainSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const clean = url.trim()
    if (!clean) {
      toast({
        title: 'Cole uma URL',
        description: 'Informe o link de um vídeo, canal (@handle, /channel/) ou playlist.',
        variant: 'destructive',
      })
      return
    }

    const isChannel = youtubeService.isChannelOrPlaylistUrl(clean)

    if (isChannel) {
      // Carregar canal/playlist com a mesma experiência da aba Extrair com Legenda
      setIsSearchingChannel(true)
      try {
        const queryRes = await youtubeService.query(clean)
        if (queryRes.type === 'video' && queryRes.videos.length === 1) {
          // Se na verdade era um link de vídeo detectado pela API
          await transcribeSingleVideo(queryRes.videos[0].url, queryRes.videos[0].title)
          setUrl('')
          return
        }

        setChannelInfo(queryRes.channel || null)
        setChannelVideos(queryRes.videos || [])
        setNextPageToken(queryRes.nextPageToken || null)

        // Seleciona até o limite sugerido de 10 por padrão para conveniência
        const initialSelected = new Set(queryRes.videos.slice(0, BATCH_LIMIT).map((v) => v.id))
        setSelectedVideoIds(initialSelected)

        if (queryRes.videos.length === 0) {
          toast({
            title: 'Nenhum vídeo público encontrado',
            description: 'O canal ou playlist não possui vídeos acessíveis.',
          })
        } else {
          toast({
            title: 'Vídeos do canal listados!',
            description: `${queryRes.videos.length} vídeos encontrados. Selecione até 10 para enfileirar a IA Whisper.`,
          })
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Falha ao buscar canal no YouTube.'
        toast({
          title: 'Erro ao consultar canal',
          description: msg,
          variant: 'destructive',
        })
      } finally {
        setIsSearchingChannel(false)
      }
    } else {
      // Vídeo individual direto
      setSending(true)
      try {
        await transcribeSingleVideo(clean)
        setUrl('')
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Falha ao solicitar transcrição.'
        toast({
          title: 'Erro',
          description: msg,
          variant: 'destructive',
        })
      } finally {
        setSending(false)
      }
    }
  }

  // Transcrever vídeo individual direto
  const transcribeSingleVideo = async (videoUrl: string, title?: string) => {
    const res = await youtubeService.enqueueWhisper({
      url: videoUrl,
      title: title || undefined,
    })
    if (res.existed) {
      toast({
        title: 'Vídeo já registrado',
        description: 'Este vídeo já está na fila ou foi concluído. Veja na lista abaixo.',
      })
    } else {
      toast({
        title: 'Transcrição solicitada!',
        description: 'O Whisper na VPS está trabalhando. Acompanhe abaixo — atualiza sozinho.',
      })
    }
    load()
  }

  // Enfileirar transcrição em lote para vídeos selecionados do canal
  const handleBatchTranscribe = async (mode: 'selected' | 'all') => {
    let targets: YouTubeVideoItem[] = []
    if (mode === 'selected') {
      targets = channelVideos.filter((v) => selectedVideoIds.has(v.id))
    } else {
      targets = channelVideos
    }

    if (targets.length === 0) {
      toast({
        title: 'Nenhum vídeo selecionado',
        description: 'Selecione ao menos um vídeo para enfileirar a transcrição.',
        variant: 'destructive',
      })
      return
    }

    // Validação de limite sugerido (máximo 10 por lote)
    if (targets.length > BATCH_LIMIT) {
      toast({
        title: 'Limite sugerido excedido',
        description: `Selecione no máximo ${BATCH_LIMIT} vídeos por vez (${targets.length} selecionados). Isso evita sobrecarregar a VPS de transcrição.`,
        variant: 'destructive',
      })
      return
    }

    setSending(true)
    try {
      const payload = targets.map((v) => ({
        url: v.url || `https://www.youtube.com/watch?v=${v.id}`,
        title: v.title,
        id: v.id,
      }))

      const res = await youtubeService.enqueueWhisper({ videos: payload })

      const count = res.count || targets.length
      toast({
        title: 'Lote enfileirado com sucesso!',
        description: `${count} vídeo(s) foram enviados para a fila do Whisper na VPS. Acompanhe o progresso abaixo.`,
      })
      load()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao enfileirar transcrições.'
      toast({
        title: 'Erro no lote',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setSending(false)
    }
  }

  // Carregar mais vídeos do canal (se houver paginação)
  const handleLoadMoreChannelVideos = async () => {
    if (!nextPageToken || isSearchingChannel) return
    setIsSearchingChannel(true)
    try {
      const queryRes = await youtubeService.query(
        url.trim() || channelInfo?.customUrl || '',
        nextPageToken,
      )
      const newVids = queryRes.videos || []
      setChannelVideos((prev) => [...prev, ...newVids])
      setNextPageToken(queryRes.nextPageToken || null)
      toast({
        title: 'Mais vídeos carregados',
        description: `${newVids.length} novos vídeos adicionados à lista.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao carregar mais vídeos.'
      toast({
        title: 'Erro ao paginar',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setIsSearchingChannel(false)
    }
  }

  // Alternar seleção de vídeo na lista
  const toggleSelectVideo = (id: string) => {
    setSelectedVideoIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        if (next.size >= BATCH_LIMIT) {
          toast({
            title: `Limite sugerido de ${BATCH_LIMIT} vídeos`,
            description: `Você já selecionou ${BATCH_LIMIT} vídeos. Desmarque um antes de adicionar outro para não sobrecarregar a VPS.`,
          })
          return prev
        }
        next.add(id)
      }
      return next
    })
  }

  // Selecionar os primeiros 10 vídeos
  const handleSelectFirst10 = () => {
    const first10 = displayedVideos.slice(0, BATCH_LIMIT).map((v) => v.id)
    setSelectedVideoIds(new Set(first10))
    toast({
      title: 'Seleção atualizada',
      description: `${first10.length} vídeos foram selecionados (respeitando o limite de ${BATCH_LIMIT}).`,
    })
  }

  // Desmarcar todos os vídeos
  const handleDeselectAll = () => {
    setSelectedVideoIds(new Set())
  }

  // Salvar na base de conhecimento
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

  // Download do arquivo .txt individual
  const downloadTxt = (item: TranscriptItem) => {
    const divider = '='.repeat(80)
    const blocks: string[] = []
    blocks.push(divider)
    blocks.push('INFLOW - TRANSCRIÇÃO YOUTUBE (IA Whisper na VPS)')
    blocks.push(`Data: ${new Date().toLocaleString('pt-BR')}`)
    blocks.push(`Título: ${displayTitle(item)}`)
    blocks.push(`Link: ${item.url}`)
    blocks.push(divider)
    blocks.push('')
    blocks.push('TRANSCRIÇÃO FALADA (IA Whisper):')
    blocks.push(item.transcript || '[Sem texto transcrito]')
    blocks.push('')

    const blob = new Blob([blocks.join('\n')], { type: 'text/plain;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `transcricao-whisper-${item.video_id}.txt`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  // Download em lote de todas as transcrições prontas
  const handleDownloadAllTxt = () => {
    const prontos = items.filter((i) => i.status === 'concluido' && i.transcript)
    if (prontos.length === 0) return
    const div = '='.repeat(80)
    const blocks: string[] = []
    blocks.push(div)
    blocks.push('INFLOW - TRANSCRIÇÕES YOUTUBE (IA Whisper na VPS)')
    blocks.push(`Data da exportação: ${new Date().toLocaleString('pt-BR')}`)
    blocks.push(`Total de vídeos no arquivo: ${prontos.length}`)
    blocks.push(div)
    blocks.push('')
    prontos.forEach((p, idx) => {
      blocks.push(`[VÍDEO ${idx + 1} DE ${prontos.length}]`)
      blocks.push(`TÍTULO: ${displayTitle(p)}`)
      blocks.push(`LINK ORIGINAL: ${p.url}`)
      blocks.push('')
      blocks.push('TRANSCRIÇÃO / TEXTO FALADO (IA Whisper):')
      blocks.push(p.transcript)
      blocks.push('')
      blocks.push('-'.repeat(80))
      blocks.push('')
    })
    const blob = new Blob([blocks.join('\n')], { type: 'text/plain;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `inflow-whisper-transcricoes-${new Date().toISOString().slice(0, 10)}.txt`
    a.click()
    URL.revokeObjectURL(a.href)
    toast({
      title: 'Download em lote iniciado',
      description: `${prontos.length} transcrições consolidadas num único arquivo .txt.`,
    })
  }

  // Lista de vídeos do canal filtrada e ordenada
  const displayedVideos = useMemo(() => {
    let list = [...channelVideos]

    if (captionFilter === 'with_caption') {
      list = list.filter((v) => v.caption === 'true' || v.hasCaption === true)
    } else if (captionFilter === 'without_caption') {
      list = list.filter((v) => v.caption !== 'true' && v.hasCaption !== true)
    }

    if (sortBy === 'caption_first') {
      list.sort((a, b) => {
        const aHas = a.caption === 'true' || a.hasCaption === true ? 1 : 0
        const bHas = b.caption === 'true' || b.hasCaption === true ? 1 : 0
        return bHas - aHas
      })
    } else if (sortBy === 'newest') {
      list.sort((a, b) => {
        const timeA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0
        const timeB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0
        return timeB - timeA
      })
    }

    return list
  }, [channelVideos, captionFilter, sortBy])

  const totalWithCaption = useMemo(() => {
    return channelVideos.filter((v) => v.caption === 'true' || v.hasCaption === true).length
  }, [channelVideos])

  const totalWithoutCaption = useMemo(() => {
    return channelVideos.length - totalWithCaption
  }, [channelVideos, totalWithCaption])

  const formatDate = (isoStr?: string) => {
    if (!isoStr) return ''
    try {
      const d = new Date(isoStr)
      if (isNaN(d.getTime())) return isoStr
      return d.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    } catch (_) {
      return isoStr
    }
  }

  return (
    <div className="space-y-6">
      {/* Banner Principal com Gradiente Indigo/Slate */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-800 via-slate-700 to-indigo-700 text-white p-6 sm:p-7 shadow-xl shadow-indigo-950/20 relative overflow-hidden">
        <div className="absolute -right-8 -bottom-8 w-48 h-48 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold backdrop-blur-xs border border-white/15">
              <Sparkles className="w-3.5 h-3.5" />
              <span>IA Whisper na VPS Infolegis</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
              <Youtube className="w-7 h-7 text-indigo-200" />
              Transcrever Vídeos (IA Whisper)
            </h2>
            <p className="text-sm text-white/80 leading-relaxed">
              Cole o link de um canal (
              <code className="text-xs bg-white/15 px-1 rounded">@handle</code> ou{' '}
              <code className="text-xs bg-white/15 px-1 rounded">/channel/</code>) para listar os
              vídeos e enfileirar em lote na VPS, ou cole o link de um vídeo individual para
              transcrever direto. O áudio é processado pela IA Whisper mesmo para vídeos sem nenhuma
              legenda oficial.
            </p>
          </div>
          <div className="shrink-0 flex items-center gap-3">
            <div className="hidden sm:flex flex-col items-end text-xs text-indigo-100/80 bg-black/20 px-3.5 py-2 rounded-xl border border-white/10">
              <span className="font-semibold text-white">Processamento na VPS</span>
              <span>Limite sugerido: 10 vídeos por vez</span>
            </div>
          </div>
        </div>
      </div>

      {/* Caixa de Entrada Unificada (Canal, Playlist ou Vídeo) */}
      <Card className="border-slate-200 shadow-sm bg-white">
        <CardHeader className="pb-3">
          <CardTitle className="text-base sm:text-lg flex items-center gap-2 text-slate-900">
            <Search className="w-4 h-4 text-indigo-600" />
            Link de Canal, Playlist ou Vídeo do YouTube
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm text-slate-500">
            Aceita{' '}
            <code className="bg-slate-100 text-slate-700 px-1 py-0.5 rounded text-[11px]">
              youtube.com/@handle
            </code>
            ,{' '}
            <code className="bg-slate-100 text-slate-700 px-1 py-0.5 rounded text-[11px]">
              youtube.com/channel/UC...
            </code>
            ,{' '}
            <code className="bg-slate-100 text-slate-700 px-1 py-0.5 rounded text-[11px]">
              youtube.com/playlist?list=...
            </code>{' '}
            ou o link direto de um vídeo individual.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleMainSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Youtube className="w-4 h-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Cole o link ou @handle do canal, ou a URL do vídeo..."
                className="pl-10 h-11 text-sm bg-slate-50 border-slate-200 focus-visible:ring-indigo-500 focus-visible:border-indigo-500"
                disabled={sending || isSearchingChannel}
              />
            </div>
            <Button
              type="submit"
              disabled={sending || isSearchingChannel || !url.trim()}
              className="h-11 px-6 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition-all shadow-sm shrink-0"
            >
              {sending || isSearchingChannel ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  {isSearchingChannel ? 'Buscando canal…' : 'Enviando…'}
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4 mr-2" />
                  {youtubeService.isChannelOrPlaylistUrl(url)
                    ? 'Listar Vídeos do Canal'
                    : 'Transcrever Vídeo'}
                </>
              )}
            </Button>
          </form>

          <div className="mt-3 flex items-center justify-between flex-wrap gap-2 text-[11px] text-slate-500">
            <div className="flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span>
                <strong>Dica:</strong> Se colar URL de canal (@handle), você verá a grade com
                seleção por checkbox para enviar até 10 transcrições em lote.
              </span>
            </div>
            <span className="text-slate-400">Fidelidade total: nunca inventa textos.</span>
          </div>
        </CardContent>
      </Card>

      {/* Canal Identificado (quando o usuário colou URL de canal) */}
      {channelInfo && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-fade-in">
          <div className="flex items-center gap-3.5">
            {channelInfo.thumbnail ? (
              <img
                src={channelInfo.thumbnail}
                alt={channelInfo.title}
                className="w-14 h-14 rounded-full object-cover ring-2 ring-indigo-500/20"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-lg">
                <Tv className="w-6 h-6" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 text-base">{channelInfo.title}</h3>
                {channelInfo.customUrl && (
                  <Badge variant="secondary" className="text-[11px] font-normal text-slate-600">
                    {channelInfo.customUrl}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-500 line-clamp-1 max-w-xl mt-0.5">
                {channelInfo.description || 'Canal oficial no YouTube'}
              </p>
              <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                <span>{channelInfo.videoCount} vídeos no canal</span>
                {Boolean(channelInfo.subscriberCount) && (
                  <>
                    <span>•</span>
                    <span>{channelInfo.subscriberCount} inscritos</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <a
              href={`https://www.youtube.com/channel/${channelInfo.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-indigo-600 font-medium px-3 py-1.5 rounded-lg border border-slate-200 hover:border-indigo-300 transition-colors"
            >
              <span>Abrir no YouTube</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* Grade de Vídeos do Canal (Mesma UI da aba Extrair com Legenda, com seleção e lote Whisper) */}
      {channelVideos.length > 0 && (
        <div className="space-y-4 animate-fade-in">
          {/* Barra de Ações em Lote */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 sm:p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={selectedVideoIds.size === 0 ? handleSelectFirst10 : handleDeselectAll}
                className="text-xs font-medium border-slate-300 bg-white"
              >
                {selectedVideoIds.size > 0 ? (
                  <>
                    <CheckSquare className="w-3.5 h-3.5 mr-1.5 text-indigo-600" />
                    Desmarcar Todos ({selectedVideoIds.size})
                  </>
                ) : (
                  <>
                    <Square className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
                    Selecionar Primeiros {Math.min(BATCH_LIMIT, displayedVideos.length)}
                  </>
                )}
              </Button>

              <span className="text-xs text-slate-600 ml-1">
                <strong className="font-semibold text-slate-900">{selectedVideoIds.size}</strong> de{' '}
                <strong className="font-semibold text-slate-900">{channelVideos.length}</strong>{' '}
                selecionados
                <span className="ml-1 text-[11px] text-indigo-700 font-medium">
                  (sugestão: até {BATCH_LIMIT} por lote)
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Button
                type="button"
                onClick={() => handleBatchTranscribe('selected')}
                disabled={sending || selectedVideoIds.size === 0}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold h-9 shadow-xs"
              >
                {sending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Enfileirando ({selectedVideoIds.size})…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                    Enfileirar Whisper ({selectedVideoIds.size})
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Filtros e Ordenação */}
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-slate-600 font-semibold shrink-0">
                <Filter className="w-3.5 h-3.5 text-indigo-600" />
                <span>Filtrar por legenda oficial:</span>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setCaptionFilter('all')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    captionFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Todos ({channelVideos.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCaptionFilter('with_caption')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors inline-flex items-center gap-1 ${
                    captionFilter === 'with_caption'
                      ? 'bg-emerald-600 text-white shadow-xs font-semibold'
                      : 'text-emerald-700 hover:text-emerald-800'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  Com legenda ({totalWithCaption})
                </button>
                <button
                  type="button"
                  onClick={() => setCaptionFilter('without_caption')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors inline-flex items-center gap-1 ${
                    captionFilter === 'without_caption'
                      ? 'bg-amber-600 text-white shadow-xs font-semibold'
                      : 'text-amber-700 hover:text-amber-800'
                  }`}
                >
                  <AlertCircle className="w-3 h-3" />
                  Sem legenda ({totalWithoutCaption})
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5 text-slate-600 font-semibold">
                <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600" />
                <span>Ordenar:</span>
              </div>
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'default' | 'caption_first' | 'newest')
                }
                className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="default">Padrão da lista</option>
                <option value="caption_first">Com legenda primeiro</option>
                <option value="newest">Mais recentes</option>
              </select>
            </div>
          </div>

          {/* Grade de Cartões dos Vídeos */}
          {displayedVideos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-slate-500 text-xs">
              Nenhum vídeo encontrado com o filtro selecionado. Alterne o filtro para ver os vídeos.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {displayedVideos.map((video) => {
                const isSelected = selectedVideoIds.has(video.id)
                const apiHasCaption = video.caption === 'true' || video.hasCaption === true
                const whisperItem = transcriptMap.get(video.id)

                return (
                  <div
                    key={video.id}
                    onClick={() => toggleSelectVideo(video.id)}
                    className={`group relative rounded-xl border p-3 cursor-pointer transition-all duration-150 flex flex-col justify-between ${
                      isSelected
                        ? 'bg-indigo-50/50 border-indigo-300 shadow-xs ring-1 ring-indigo-400/30'
                        : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-xs'
                    }`}
                  >
                    <div className="space-y-2.5">
                      {/* Thumbnail com indicador de seleção e selos */}
                      <div className="relative aspect-video rounded-lg overflow-hidden bg-slate-900">
                        {video.thumbnail ? (
                          <img
                            src={video.thumbnail}
                            alt={video.title}
                            className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-200"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-600">
                            <Youtube className="w-8 h-8" />
                          </div>
                        )}

                        {/* Checkbox sobreposto */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            toggleSelectVideo(video.id)
                          }}
                          className={`absolute top-2 left-2 w-6 h-6 rounded-md flex items-center justify-center transition-all ${
                            isSelected
                              ? 'bg-indigo-600 text-white shadow-md'
                              : 'bg-black/60 text-white/70 hover:bg-black/80'
                          }`}
                          title={isSelected ? 'Desmarcar' : 'Selecionar'}
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>

                        {/* Selo no canto inferior esquerdo: status Whisper na VPS */}
                        {whisperItem && (
                          <div className="absolute top-2 right-2">
                            <Badge
                              className={`text-[10px] shadow-sm font-semibold border ${
                                STATUS_COLOR[whisperItem.status] || 'bg-slate-50 text-slate-700'
                              }`}
                            >
                              {(whisperItem.status === 'transcrevendo' ||
                                whisperItem.status === 'coletando' ||
                                whisperItem.status === 'pendente') && (
                                <Loader2 className="w-2.5 h-2.5 animate-spin mr-1 inline" />
                              )}
                              {whisperItem.status === 'concluido' && (
                                <CheckCircle2 className="w-2.5 h-2.5 mr-1 inline" />
                              )}
                              {whisperItem.status === 'erro' && (
                                <AlertCircle className="w-2.5 h-2.5 mr-1 inline" />
                              )}
                              Whisper: {STATUS_LABEL[whisperItem.status] || whisperItem.status}
                            </Badge>
                          </div>
                        )}

                        {/* Selo de legenda oficial no canto inferior direito */}
                        <div className="absolute bottom-2 right-2">
                          {apiHasCaption ? (
                            <Badge
                              className="bg-emerald-600 text-white border-0 text-[10px] shadow-sm flex items-center gap-1 font-semibold"
                              title="Indicador da API: possui legenda no YouTube"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Legenda disponível
                            </Badge>
                          ) : (
                            <Badge
                              className="bg-amber-600 text-white border-0 text-[10px] shadow-sm flex items-center gap-1 font-semibold"
                              title="Sem legenda oficial — ideal para IA Whisper"
                            >
                              <AlertCircle className="w-3 h-3" />
                              Sem legenda
                            </Badge>
                          )}
                        </div>
                      </div>

                      {/* Título & Detalhes */}
                      <div>
                        <h4 className="font-semibold text-slate-900 text-xs sm:text-sm line-clamp-2 group-hover:text-indigo-700 transition-colors leading-snug">
                          {video.title}
                        </h4>
                        {video.publishedAt && (
                          <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-1.5">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            <span>{formatDate(video.publishedAt)}</span>
                          </div>
                        )}
                        {video.description && (
                          <p className="text-[11px] text-slate-500 line-clamp-2 mt-1">
                            {video.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Rodapé do cartão com links rápidos e ações */}
                    <div className="pt-2.5 mt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <a
                        href={video.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-slate-500 hover:text-indigo-600 inline-flex items-center gap-1 font-medium transition-colors"
                      >
                        <span>Ver no YouTube</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>

                      {whisperItem ? (
                        <span className="text-[11px] text-indigo-600 font-semibold">
                          {whisperItem.status === 'concluido'
                            ? 'Transcrito'
                            : STATUS_LABEL[whisperItem.status] || whisperItem.status}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation()
                            setSending(true)
                            try {
                              await transcribeSingleVideo(video.url, video.title)
                            } catch (err2: unknown) {
                              const m = err2 instanceof Error ? err2.message : 'Falha'
                              toast({ title: 'Erro', description: m, variant: 'destructive' })
                            } finally {
                              setSending(false)
                            }
                          }}
                          className="text-indigo-600 hover:text-indigo-800 font-semibold"
                        >
                          Transcrever este
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Paginação do canal */}
          {nextPageToken && (
            <div className="pt-2 flex justify-center">
              <Button
                type="button"
                variant="outline"
                onClick={handleLoadMoreChannelVideos}
                disabled={isSearchingChannel}
                className="text-xs font-semibold border-slate-300 text-slate-700 hover:bg-slate-100"
              >
                {isSearchingChannel ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" />
                    Carregando mais vídeos…
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 mr-2" />
                    Carregar mais 50 vídeos
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Seção da Fila de Transcrições do Whisper (Progresso por vídeo) */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-600" />
              Fila de Transcrição Whisper na VPS
            </h3>
            <p className="text-xs text-slate-500">
              Acompanhamento de status por vídeo em tempo real (atualiza sozinho a cada 6 segundos).
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={load}
              className="text-xs border-slate-200 hover:bg-slate-50 text-slate-700"
            >
              <RefreshCw className="w-3 h-3 mr-1.5" /> Atualizar agora
            </Button>

            {items.some((i) => i.status === 'concluido' && i.transcript) && (
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold shadow-xs"
                onClick={handleDownloadAllTxt}
              >
                <Download className="w-3.5 h-3.5 mr-1.5" /> Baixar todas (
                {items.filter((i) => i.status === 'concluido' && i.transcript).length})
              </Button>
            )}
          </div>
        </div>

        {items.length === 0 && (
          <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-10 text-center space-y-2">
            <ListMusic className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-700">
              Nenhuma transcrição solicitada ainda
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Cole a URL de um vídeo individual ou o link de um canal acima para listar os vídeos e
              enfileirar a IA Whisper na VPS.
            </p>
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
                  className="text-sm font-medium text-slate-800 hover:text-indigo-600 truncate max-w-md"
                  title={displayTitle(item)}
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
                    className="border-red-200 text-red-600 hover:bg-red-50 text-xs"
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
                    <Square className="w-3 h-3 mr-1" /> Parar
                  </Button>
                )}

                {item.status === 'concluido' && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs"
                      onClick={() => downloadTxt(item)}
                    >
                      <Download className="w-3 h-3 mr-1" /> Baixar .txt
                    </Button>
                    <Button
                      size="sm"
                      className="bg-emerald-600 hover:bg-emerald-700 text-xs text-white"
                      disabled={savingId === item.id}
                      onClick={() => saveToKnowledge(item)}
                    >
                      {savingId === item.id ? (
                        <Loader2 className="w-3 h-3 animate-spin mr-1" />
                      ) : (
                        <BookPlus className="w-3 h-3 mr-1" />
                      )}
                      Salvar na Base
                    </Button>
                  </>
                )}
              </div>
            </div>

            {item.status === 'erro' && item.error && (
              <p className="text-xs text-red-600 bg-red-50 rounded-lg p-2 font-mono">
                {item.error.slice(0, 300)}
              </p>
            )}

            {item.status === 'erro' && (
              <Button
                size="sm"
                variant="outline"
                disabled={sending}
                className="text-xs"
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
                <RefreshCw className="w-3 h-3 mr-1" /> Tentar de novo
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
                  className={`text-xs text-slate-600 bg-slate-50 rounded-lg p-3 overflow-auto whitespace-pre-wrap font-sans leading-relaxed ${
                    expandedId === item.id ? 'max-h-96' : 'max-h-24'
                  }`}
                >
                  {item.transcript
                    ? item.transcript.slice(0, expandedId === item.id ? 5000 : 300)
                    : '(Sem transcrição disponível)'}
                  {item.transcript && item.transcript.length > (expandedId === item.id ? 5000 : 300)
                    ? '…'
                    : ''}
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
