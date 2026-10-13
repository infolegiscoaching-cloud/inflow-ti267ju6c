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
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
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

  // Seleção, salvamento em lote e exclusão na Fila Whisper
  const [selectedQueueIds, setSelectedQueueIds] = useState<Set<string>>(new Set())
  const [itemToDelete, setItemToDelete] = useState<TranscriptItem | null>(null)
  const [isDeletingBatch, setIsDeletingBatch] = useState(false)
  const [showBatchDeleteDialog, setShowBatchDeleteDialog] = useState(false)
  const [isDeletingSingle, setIsDeletingSingle] = useState(false)
  const [isSavingBatch, setIsSavingBatch] = useState(false)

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

    // Sempre consulta via youtubeService.query para obter metadados (se tem legenda, título, canal, etc.)
    setIsSearchingChannel(true)
    try {
      const queryRes = await youtubeService.query(clean)

      if (queryRes.type === 'video' && queryRes.videos.length === 1) {
        const vid = queryRes.videos[0]
        setChannelInfo(null)
        setChannelVideos([vid])
        setSelectedVideoIds(new Set([vid.id]))
        setNextPageToken(null)

        const hasCap = vid.caption === 'true' || vid.hasCaption === true
        toast({
          title: 'Vídeo identificado!',
          description: hasCap
            ? 'Este vídeo possui legenda oficial (sugerido: Extrair com Legenda ou Roteamento Inteligente).'
            : 'Este vídeo não possui legenda oficial (sugerido: Transcrever via Whisper VPS).',
        })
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
          title: 'Vídeos listados!',
          description: `${queryRes.videos.length} vídeos encontrados. Identificamos legendas para direcionar a rota ideal.`,
        })
      }
    } catch (err: unknown) {
      // Se a query falhar (ex: chave de API ausente ou link direto não reconhecido na API),
      // faz fallback direto para o envio Whisper se for link de vídeo
      if (!isChannel) {
        setSending(true)
        try {
          await transcribeSingleVideo(clean)
          setUrl('')
        } catch (singleErr: unknown) {
          const msg =
            singleErr instanceof Error ? singleErr.message : 'Falha ao solicitar transcrição.'
          toast({
            title: 'Erro',
            description: msg,
            variant: 'destructive',
          })
        } finally {
          setSending(false)
        }
      } else {
        const msg = err instanceof Error ? err.message : 'Falha ao consultar YouTube.'
        toast({
          title: 'Erro ao consultar canal',
          description: msg,
          variant: 'destructive',
        })
      }
    } finally {
      setIsSearchingChannel(false)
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

  // Enfileirar transcrição em lote para vídeos selecionados do canal (ou vídeos específicos)
  const handleBatchTranscribe = async (targetsList?: YouTubeVideoItem[]) => {
    const targets = targetsList || channelVideos.filter((v) => selectedVideoIds.has(v.id))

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
        description: `Selecione no máximo ${BATCH_LIMIT} vídeos para Whisper por vez (${targets.length} selecionados). Isso evita sobrecarregar a VPS de transcrição.`,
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
        title: 'Lote enfileirado no Whisper!',
        description: `${count} vídeo(s) enviados para a fila do Whisper na VPS. Acompanhe o progresso abaixo.`,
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

  // ROTEAMENTO INTELIGENTE / MISTO:
  // Separa os vídeos selecionados entre COM LEGENDA (API YouTube direta) e SEM LEGENDA (Whisper VPS)
  const [isRoutingMixed, setIsRoutingMixed] = useState(false)
  const [mixedResults, setMixedResults] = useState<{
    captionExtracted: number
    whisperEnqueued: number
    captionFailed: number
  } | null>(null)

  const handleSmartRouteSelected = async () => {
    const selectedVideos = channelVideos.filter((v) => selectedVideoIds.has(v.id))
    if (selectedVideos.length === 0) {
      toast({
        title: 'Nenhum vídeo selecionado',
        description: 'Selecione vídeos para processar pelo fluxo inteligente.',
        variant: 'destructive',
      })
      return
    }

    const withCaptions = selectedVideos.filter((v) => v.caption === 'true' || v.hasCaption === true)
    const withoutCaptions = selectedVideos.filter(
      (v) => v.caption !== 'true' && v.hasCaption !== true,
    )

    if (withoutCaptions.length > BATCH_LIMIT) {
      toast({
        title: 'Limite de Whisper excedido',
        description: `Dos vídeos selecionados, ${withoutCaptions.length} não têm legenda e precisam de Whisper (limite máximo de ${BATCH_LIMIT} por lote). Desmarque alguns antes de continuar.`,
        variant: 'destructive',
      })
      return
    }

    setIsRoutingMixed(true)
    setMixedResults(null)

    let captionSuccessCount = 0
    let captionFailCount = 0
    let whisperCount = 0

    try {
      // 1. Extrai com legenda via YouTube Data API (rápido)
      if (withCaptions.length > 0) {
        toast({
          title: 'Extraindo vídeos com legenda…',
          description: `Processando ${withCaptions.length} vídeo(s) via API oficial do YouTube.`,
        })
        try {
          const extRes = await youtubeService.extract(withCaptions)
          captionSuccessCount = extRes.extractedCount || 0
          captionFailCount = extRes.withoutCaptionsCount || 0

          // Baixa automaticamente o .txt consolidado das legendas extraídas
          if (extRes.results && extRes.results.length > 0) {
            youtubeService.downloadTranscriptTxt(
              extRes.results,
              `inflow-legenda-${(channelInfo?.title || 'canal').slice(0, 20)}`,
            )
          }
        } catch (cErr: unknown) {
          const cMsg = cErr instanceof Error ? cErr.message : 'Falha na extração de legendas.'
          toast({
            title: 'Aviso nas legendas oficiais',
            description: cMsg,
            variant: 'destructive',
          })
        }
      }

      // 2. Enfileira sem legenda na fila do Whisper (VPS)
      if (withoutCaptions.length > 0) {
        toast({
          title: 'Enfileirando vídeos sem legenda…',
          description: `Enviando ${withoutCaptions.length} vídeo(s) para o Whisper na VPS.`,
        })
        const payload = withoutCaptions.map((v) => ({
          url: v.url || `https://www.youtube.com/watch?v=${v.id}`,
          title: v.title,
          id: v.id,
        }))
        const wRes = await youtubeService.enqueueWhisper({ videos: payload })
        whisperCount = wRes.count || withoutCaptions.length
        load()
      }

      setMixedResults({
        captionExtracted: captionSuccessCount,
        whisperEnqueued: whisperCount,
        captionFailed: captionFailCount,
      })

      toast({
        title: 'Roteamento concluído com sucesso!',
        description: `${withCaptions.length} com legenda extraídos via API e ${withoutCaptions.length} sem legenda enfileirados no Whisper VPS.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha no roteamento misto.'
      toast({
        title: 'Erro no roteamento',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setIsRoutingMixed(false)
    }
  }

  // Ações de Exclusão da Fila Whisper
  const toggleSelectQueueItem = (id: string) => {
    setSelectedQueueIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const handleSelectAllQueue = () => {
    if (selectedQueueIds.size === items.length) {
      setSelectedQueueIds(new Set())
    } else {
      setSelectedQueueIds(new Set(items.map((i) => i.id)))
    }
  }

  const handleConfirmSingleDelete = async () => {
    if (!itemToDelete) return
    setIsDeletingSingle(true)
    try {
      await youtubeService.deleteWhisperTranscript(itemToDelete.id)
      toast({
        title: 'Item excluído',
        description: 'O vídeo foi removido da fila e seu registro na base foi limpo.',
      })
      setSelectedQueueIds((prev) => {
        const next = new Set(prev)
        next.delete(itemToDelete.id)
        return next
      })
      setItemToDelete(null)
      load()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao excluir item.'
      toast({
        title: 'Erro ao excluir',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setIsDeletingSingle(false)
    }
  }

  const handleConfirmBatchDelete = async () => {
    if (selectedQueueIds.size === 0) return
    setIsDeletingBatch(true)
    try {
      const ids = Array.from(selectedQueueIds)
      const res = await youtubeService.batchDeleteWhisperTranscripts(ids)
      toast({
        title: 'Exclusão em lote concluída',
        description: `${res.deletedCount || ids.length} vídeo(s) foram removidos da fila e da base.`,
      })
      setSelectedQueueIds(new Set())
      setShowBatchDeleteDialog(false)
      load()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao excluir itens.'
      toast({
        title: 'Erro na exclusão em lote',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setIsDeletingBatch(false)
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

  // Transcrições selecionadas que já estão prontas (concluido + transcript)
  const selectedReadyItems = useMemo(() => {
    return items.filter(
      (i) => selectedQueueIds.has(i.id) && i.status === 'concluido' && Boolean(i.transcript),
    )
  }, [items, selectedQueueIds])

  // Salvar na base de conhecimento (individual)
  const saveToKnowledge = async (item: TranscriptItem) => {
    setSavingId(item.id)
    try {
      await youtubeService.saveTranscriptToKnowledge(item.id)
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

  // Salvar transcrições selecionadas na Base de Conhecimento em lote
  const handleBatchSaveToKnowledge = async () => {
    if (selectedReadyItems.length === 0 || isSavingBatch || isDeletingBatch) return

    setIsSavingBatch(true)
    const totalToSave = selectedReadyItems.length
    const idsToSave = selectedReadyItems.map((i) => i.id)

    toast({
      title: 'Salvando na Base de Conhecimento…',
      description: `Iniciando salvamento de ${totalToSave} transcrição(ões) selecionada(s).`,
    })

    try {
      const result = await youtubeService.batchSaveTranscriptsToKnowledge(
        idsToSave,
        (current, total) => {
          // Atualização de progresso
          if (
            total > 3 &&
            (current === 1 || current === Math.floor(total / 2) || current === total)
          ) {
            toast({
              title: `Salvando na Base (${current}/${total})…`,
              description: 'Processando e indexando transcrições para a Secretária IA.',
            })
          }
        },
      )

      if (result.failed === 0) {
        toast({
          title: 'Transcrições salvas com sucesso!',
          description: `${result.succeeded} transcrição(ões) salva(s) na Base de Conhecimento e prontas para os agentes.`,
        })
      } else if (result.succeeded > 0) {
        toast({
          title: 'Salvamento em lote concluído com avisos',
          description: `${result.succeeded} salva(s) com sucesso e ${result.failed} falha(s). Verifique os itens com erro.`,
          variant: 'destructive',
        })
      } else {
        toast({
          title: 'Falha ao salvar lote',
          description: `Nenhuma das ${result.total} transcrições pôde ser salva na Base. Verifique a conexão.`,
          variant: 'destructive',
        })
      }

      load()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao processar salvamento em lote.'
      toast({
        title: 'Erro no lote',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setIsSavingBatch(false)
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
            Fluxo Unificado: Canal, Playlist ou Vídeo do YouTube
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm text-slate-500">
            Cole qualquer link de canal (
            <code className="bg-slate-100 text-slate-700 px-1 py-0.5 rounded text-[11px]">
              youtube.com/@handle
            </code>
            ,{' '}
            <code className="bg-slate-100 text-slate-700 px-1 py-0.5 rounded text-[11px]">
              youtube.com/channel/UC...
            </code>
            ), playlist ou vídeo individual. O sistema identifica se há legenda oficial e sugere a
            rota certa em cada cartão.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleMainSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Youtube className="w-4 h-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Cole a URL do vídeo, canal (@handle) ou playlist..."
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
                  {isSearchingChannel ? 'Identificando vídeos…' : 'Processando…'}
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2" />
                  {youtubeService.isChannelOrPlaylistUrl(url)
                    ? 'Identificar Vídeos do Canal'
                    : 'Identificar e Rotear Vídeo'}
                </>
              )}
            </Button>
          </form>

          <div className="mt-3 flex items-center justify-between flex-wrap gap-2 text-[11px] text-slate-500">
            <div className="flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span>
                <strong>Fluxo Inteligente:</strong> COM legenda → extrai via API oficial; SEM
                legenda → transcreve via Whisper VPS. Você pode marcar seleção mista!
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
              </span>
            </div>

            {/* Ações em lote: Roteamento inteligente misto ou envio direto para Whisper */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* Botão de Fluxo Unificado Inteligente */}
              <Button
                type="button"
                onClick={handleSmartRouteSelected}
                disabled={sending || isRoutingMixed || selectedVideoIds.size === 0}
                className="bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-700 hover:to-indigo-700 text-white text-xs font-semibold h-9 shadow-xs"
                title="Roteia automaticamente cada vídeo selecionado: COM legenda → API rápida; SEM legenda → Whisper na VPS"
              >
                {isRoutingMixed ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Roteando ({selectedVideoIds.size})…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                    Processar com Roteamento Inteligente ({selectedVideoIds.size})
                  </>
                )}
              </Button>

              {/* Botão de Whisper para todos os selecionados */}
              <Button
                type="button"
                variant="outline"
                onClick={() => handleBatchTranscribe()}
                disabled={sending || isRoutingMixed || selectedVideoIds.size === 0}
                className="border-indigo-300 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold h-9 bg-white"
                title="Envia todos os vídeos selecionados para a IA Whisper na VPS (máx 10 por lote)"
              >
                {sending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Enfileirando…
                  </>
                ) : (
                  <>Só Whisper na VPS ({selectedVideoIds.size})</>
                )}
              </Button>
            </div>
          </div>

          {/* Banner explicativo do Roteamento Inteligente & Aviso pós-roteamento */}
          {mixedResults && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950 flex items-start gap-2.5 animate-fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-emerald-900">Roteamento Inteligente Processado:</p>
                <p>
                  • <strong>{mixedResults.captionExtracted} vídeo(s) com legenda</strong> foram
                  extraídos instantaneamente pela API e o arquivo .txt foi baixado no seu navegador.
                </p>
                <p>
                  • <strong>{mixedResults.whisperEnqueued} vídeo(s) sem legenda</strong> foram
                  enviados para a fila do Whisper na VPS (acompanhe o progresso logo abaixo).
                </p>
              </div>
            </div>
          )}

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
                              title="Possui legenda no YouTube (sugestão: extrair via API)"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Com legenda
                            </Badge>
                          ) : (
                            <Badge
                              className="bg-amber-600 text-white border-0 text-[10px] shadow-sm flex items-center gap-1 font-semibold"
                              title="Sem legenda oficial (sugestão: transcrever via Whisper na VPS)"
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

                        {/* Sugestão de rota adequada para este vídeo */}
                        <div className="mt-1.5 flex items-center gap-1.5 text-[11px]">
                          {apiHasCaption ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              Sugerido: Extrair com Legenda (API rápida)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-indigo-700 font-medium bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                              <Sparkles className="w-3 h-3" />
                              Sugerido: Transcrever via Whisper VPS
                            </span>
                          )}
                        </div>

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

                      <div className="flex items-center gap-2">
                        {apiHasCaption && (
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation()
                              try {
                                const ext = await youtubeService.extract([video])
                                if (ext.results && ext.results.length > 0) {
                                  youtubeService.downloadTranscriptTxt(
                                    ext.results,
                                    `inflow-legenda-${video.id}`,
                                  )
                                  toast({
                                    title: 'Legenda extraída!',
                                    description: 'Arquivo .txt baixado com sucesso.',
                                  })
                                }
                              } catch (err2: unknown) {
                                const m = err2 instanceof Error ? err2.message : 'Falha'
                                toast({
                                  title: 'Erro na extração',
                                  description: m,
                                  variant: 'destructive',
                                })
                              }
                            }}
                            className="text-emerald-700 hover:text-emerald-900 font-semibold"
                            title="Extrair legenda diretamente via API do YouTube"
                          >
                            Extrair legenda
                          </button>
                        )}

                        {whisperItem ? (
                          <span className="text-[11px] text-indigo-600 font-semibold">
                            {whisperItem.status === 'concluido'
                              ? 'Na fila (Pronto)'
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
                            Whisper VPS
                          </button>
                        )}
                      </div>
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
              {items.length > 0 && (
                <span className="text-xs font-normal text-slate-500">
                  ({items.length} {items.length === 1 ? 'item' : 'itens'})
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500">
              Acompanhamento de status por vídeo em tempo real (atualiza sozinho a cada 6 segundos).
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {items.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleSelectAllQueue}
                className="text-xs border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                {selectedQueueIds.size === items.length ? (
                  <>
                    <CheckSquare className="w-3.5 h-3.5 mr-1.5 text-indigo-600" />
                    Desmarcar todos
                  </>
                ) : (
                  <>
                    <Square className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
                    Selecionar todos
                  </>
                )}
              </Button>
            )}

            {selectedReadyItems.length > 0 && (
              <Button
                size="sm"
                onClick={handleBatchSaveToKnowledge}
                disabled={isSavingBatch || isDeletingBatch}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs"
                title="Salva todas as transcrições prontas selecionadas na Base de Conhecimento de uma só vez"
              >
                {isSavingBatch ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Salvando na Base ({selectedReadyItems.length})…
                  </>
                ) : (
                  <>
                    <BookPlus className="w-3.5 h-3.5 mr-1.5" />
                    Salvar selecionadas na Base ({selectedReadyItems.length})
                  </>
                )}
              </Button>
            )}

            {selectedQueueIds.size > 0 && (
              <Button
                size="sm"
                variant="outline"
                disabled={isSavingBatch || isDeletingBatch}
                onClick={() => setShowBatchDeleteDialog(true)}
                className="border-red-300 text-red-600 hover:bg-red-50 text-xs font-medium"
              >
                <Trash2 className="w-3.5 h-3.5 mr-1.5 text-red-600" />
                Excluir selecionados ({selectedQueueIds.size})
              </Button>
            )}

            <Button
              size="sm"
              variant="outline"
              onClick={load}
              disabled={isSavingBatch || isDeletingBatch}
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

        {/* Lista de cartões altos e legíveis (Thumbnail >= 160px, título em 2 linhas, status abaixo do título e ações à direita) */}
        <div className="space-y-3.5">
          {items.map((item) => {
            const isSelected = selectedQueueIds.has(item.id)
            const titleText = displayTitle(item)

            return (
              <div
                key={item.id}
                className={`rounded-2xl border bg-white p-4 sm:p-5 shadow-xs transition-all duration-150 space-y-3 ${
                  isSelected
                    ? 'border-indigo-300 bg-indigo-50/20 ring-1 ring-indigo-400/20'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                {/* Linha principal: em telas pequenas empilha em bloco vertical; em sm/md fica horizontal com miniatura >= 160px */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  {/* Bloco Esquerdo: Checkbox + Miniatura Grande + Informações */}
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                    {/* Checkbox de seleção para lote */}
                    <button
                      type="button"
                      onClick={() => toggleSelectQueueItem(item.id)}
                      className={`w-5 h-5 rounded flex items-center justify-center shrink-0 mt-1 sm:mt-0 transition-colors ${
                        isSelected
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-300 hover:border-indigo-400 text-transparent'
                      }`}
                      title={isSelected ? 'Desmarcar' : 'Selecionar'}
                    >
                      <CheckSquare className="w-4 h-4" />
                    </button>

                    {/* Miniatura maior: mínimo ~160px de largura */}
                    <div className="relative w-40 sm:w-44 md:w-48 aspect-video rounded-xl overflow-hidden bg-slate-900 shrink-0 border border-slate-200 shadow-xs">
                      <img
                        src={`https://i.ytimg.com/vi/${item.video_id}/mqdefault.jpg`}
                        alt={titleText}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          ;(e.target as HTMLImageElement).style.display = 'none'
                        }}
                      />
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="absolute inset-0 bg-black/0 hover:bg-black/30 transition-colors flex items-center justify-center text-transparent hover:text-white"
                        title="Abrir no YouTube"
                      >
                        <ExternalLink className="w-5 h-5 drop-shadow-md" />
                      </a>
                    </div>

                    {/* Informações: Título completo em até 2 linhas e status do Whisper visível abaixo do título */}
                    <div className="min-w-0 flex-1 space-y-2">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-sm sm:text-base text-slate-900 hover:text-indigo-600 line-clamp-2 leading-snug transition-colors"
                        title={titleText}
                      >
                        {titleText}
                      </a>

                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          className={`text-xs px-2.5 py-1 font-semibold border ${
                            STATUS_COLOR[item.status] ||
                            'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {(item.status === 'transcrevendo' ||
                            item.status === 'coletando' ||
                            item.status === 'pendente') && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5 inline" />
                          )}
                          {item.status === 'concluido' && (
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 inline" />
                          )}
                          {item.status === 'erro' && (
                            <AlertCircle className="w-3.5 h-3.5 mr-1.5 inline" />
                          )}
                          Whisper: {STATUS_LABEL[item.status] || item.status}
                        </Badge>

                        {item.created && (
                          <span className="text-[11px] text-slate-400">
                            Enviado em {formatDate(item.created)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Bloco Direito: Ações (Parar, Baixar, Salvar, Excluir) alinhadas à direita */}
                  <div className="flex items-center justify-end gap-2 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 flex-wrap">
                    {(item.status === 'pendente' ||
                      item.status === 'transcrevendo' ||
                      item.status === 'coletando') && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={sending}
                        className="border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold h-9"
                        onClick={async () => {
                          setSending(true)
                          try {
                            await pb.send(
                              '/backend/v1/youtube/transcripts/' + item.id + '/cancel',
                              {
                                method: 'POST',
                                body: {},
                              },
                            )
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
                        <Square className="w-3.5 h-3.5 mr-1.5 text-red-600" /> Parar
                      </Button>
                    )}

                    {item.status === 'erro' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={sending}
                        className="text-xs h-9"
                        onClick={async () => {
                          setSending(true)
                          try {
                            await pb.send('/backend/v1/youtube/transcribe', {
                              method: 'POST',
                              body: { url: item.url, force: true },
                            })
                            toast({
                              title: 'Reenviado!',
                              description: 'Transcrevendo novamente na VPS…',
                            })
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
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Tentar de novo
                      </Button>
                    )}

                    {item.status === 'concluido' && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs h-9 border-slate-300"
                          onClick={() => downloadTxt(item)}
                        >
                          <Download className="w-3.5 h-3.5 mr-1.5 text-slate-600" /> Baixar .txt
                        </Button>
                        <Button
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-700 text-xs text-white font-semibold h-9 shadow-xs"
                          disabled={savingId === item.id || isSavingBatch || isDeletingBatch}
                          onClick={() => saveToKnowledge(item)}
                        >
                          {savingId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                          ) : (
                            <BookPlus className="w-3.5 h-3.5 mr-1.5" />
                          )}
                          Salvar na Base
                        </Button>
                      </>
                    )}

                    {/* Botão Excluir individual */}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isSavingBatch || isDeletingBatch}
                      className="border-slate-200 text-slate-600 hover:text-red-600 hover:bg-red-50 hover:border-red-200 text-xs h-9 transition-colors"
                      onClick={() => setItemToDelete(item)}
                      title="Excluir este vídeo da fila e remover transcrição salva"
                    >
                      <Trash2 className="w-3.5 h-3.5 mr-1" />
                      Excluir
                    </Button>
                  </div>
                </div>

                {/* Mensagem de Erro (se houver) */}
                {item.status === 'erro' && item.error && (
                  <p className="text-xs text-red-600 bg-red-50 rounded-lg p-2.5 font-mono border border-red-200">
                    {item.error.slice(0, 300)}
                  </p>
                )}

                {/* Prévia expansível da transcrição concluída */}
                {item.status === 'concluido' && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
                      className="text-xs text-indigo-600 hover:underline font-semibold inline-flex items-center gap-1"
                    >
                      {expandedId === item.id ? 'Ocultar transcrição' : 'Ver transcrição do vídeo'}
                    </button>
                    <pre
                      className={`text-xs text-slate-600 bg-slate-50/80 rounded-xl p-3.5 overflow-auto whitespace-pre-wrap font-sans leading-relaxed border border-slate-200/80 ${
                        expandedId === item.id ? 'max-h-96' : 'max-h-24'
                      }`}
                    >
                      {item.transcript
                        ? item.transcript.slice(0, expandedId === item.id ? 5000 : 300)
                        : '(Sem transcrição disponível)'}
                      {item.transcript &&
                      item.transcript.length > (expandedId === item.id ? 5000 : 300)
                        ? '…'
                        : ''}
                    </pre>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Modal de Confirmação de Exclusão Individual */}
      <AlertDialog
        open={Boolean(itemToDelete)}
        onOpenChange={(open) => !open && setItemToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-900">
              Excluir vídeo da fila de transcrição?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600 text-sm space-y-2">
              <p>
                Você está prestes a excluir{' '}
                <strong className="text-slate-900">
                  {itemToDelete ? displayTitle(itemToDelete) : 'este vídeo'}
                </strong>
                .
              </p>
              <p className="text-xs text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                Esta ação removerá o item da fila do Whisper e também o registro do texto transcrito
                salvo na Base de Conhecimento.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingSingle}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmSingleDelete}
              disabled={isDeletingSingle}
              className="bg-red-600 hover:bg-red-700 text-white font-semibold"
            >
              {isDeletingSingle ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Excluindo…
                </>
              ) : (
                'Sim, excluir'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modal de Confirmação de Exclusão em Lote */}
      <AlertDialog open={showBatchDeleteDialog} onOpenChange={setShowBatchDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-900">
              Excluir {selectedQueueIds.size} vídeo(s) selecionados?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600 text-sm space-y-2">
              <p>
                Todos os{' '}
                <strong className="text-slate-900">
                  {selectedQueueIds.size} itens selecionados
                </strong>{' '}
                serão removidos da fila do Whisper e qualquer texto transcrito vinculado a eles na
                Base de Conhecimento será apagado.
              </p>
              <p className="text-xs text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                Esta ação é irreversível. Deseja prosseguir com a exclusão em lote?
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingBatch}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmBatchDelete}
              disabled={isDeletingBatch}
              className="bg-red-600 hover:bg-red-700 text-white font-semibold"
            >
              {isDeletingBatch ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Excluindo lote…
                </>
              ) : (
                `Excluir ${selectedQueueIds.size} item(ns)`
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default YouTubeTranscribeView
