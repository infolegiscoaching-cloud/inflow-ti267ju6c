import React, { useState, useMemo } from 'react'
import {
  Youtube,
  Search,
  Download,
  CheckSquare,
  Square,
  AlertCircle,
  CheckCircle2,
  FileText,
  ExternalLink,
  Loader2,
  Calendar,
  KeyRound,
  RefreshCw,
  Sparkles,
  Info,
  Tv,
  Filter,
  ArrowUpDown,
  Captions,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from '@/hooks/use-toast'
import {
  youtubeService,
  type YouTubeVideoItem,
  type YouTubeChannelInfo,
  type YouTubeVideoExtractedItem,
} from '@/services/youtubeService'

export const YouTubeExtractView: React.FC = () => {
  const [urlInput, setUrlInput] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  const [isExtracting, setIsExtracting] = useState(false)
  const [channelInfo, setChannelInfo] = useState<YouTubeChannelInfo | null>(null)
  const [videoList, setVideoList] = useState<YouTubeVideoItem[]>([])
  const [nextPageToken, setNextPageToken] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [extractedResults, setExtractedResults] = useState<YouTubeVideoExtractedItem[]>([])
  const [hasExtracted, setHasExtracted] = useState(false)
  const [missingKeyError, setMissingKeyError] = useState(false)
  const [lastQueryType, setLastQueryType] = useState<'channel' | 'video' | null>(null)
  const [previewVideo, setPreviewVideo] = useState<YouTubeVideoExtractedItem | null>(null)

  // Filtros e ordenação da listagem
  const [captionFilter, setCaptionFilter] = useState<'all' | 'with_caption' | 'without_caption'>(
    'all',
  )
  const [sortBy, setSortBy] = useState<'default' | 'caption_first' | 'newest'>('default')

  // Submissão da pesquisa (canal ou vídeo específico)
  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const clean = urlInput.trim()
    if (!clean) {
      toast({
        title: 'Campo vazio',
        description: 'Cole o link de um canal ou vídeo do YouTube para iniciar.',
        variant: 'destructive',
      })
      return
    }

    setIsSearching(true)
    setMissingKeyError(false)
    setExtractedResults([])
    setHasExtracted(false)
    setPreviewVideo(null)

    try {
      const res = await youtubeService.query(clean)
      setLastQueryType(res.type)
      setChannelInfo(res.channel || null)
      setVideoList(res.videos || [])
      setNextPageToken(res.nextPageToken || null)

      // Por padrão, seleciona todos os vídeos encontrados
      const allIds = new Set((res.videos || []).map((v) => v.id))
      setSelectedIds(allIds)

      if (res.videos.length === 0) {
        toast({
          title: 'Nenhum vídeo encontrado',
          description: 'O canal ou playlist não possui vídeos públicos disponíveis.',
        })
      } else if (res.type === 'video') {
        toast({
          title: 'Vídeo localizado',
          description: `"${res.videos[0].title.slice(0, 45)}..." pronto para extração.`,
        })
      } else {
        toast({
          title: 'Canal carregado com sucesso',
          description: `${res.videos.length} vídeos listados prontos para seleção.`,
        })
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Falha ao consultar YouTube.'
      if (
        errorMsg.toLowerCase().includes('configure a chave') ||
        errorMsg.toLowerCase().includes('chave da api do youtube')
      ) {
        setMissingKeyError(true)
      } else {
        toast({
          title: 'Erro na busca',
          description: errorMsg,
          variant: 'destructive',
        })
      }
    } finally {
      setIsSearching(false)
    }
  }

  // Carregar mais vídeos do canal (se houver paginação)
  const handleLoadMore = async () => {
    if (!nextPageToken || isSearching) return
    setIsSearching(true)
    try {
      const res = await youtubeService.query(urlInput.trim(), nextPageToken)
      const newVideos = res.videos || []
      setVideoList((prev) => [...prev, ...newVideos])
      setNextPageToken(res.nextPageToken || null)

      // Adiciona novos vídeos à seleção atual
      setSelectedIds((prev) => {
        const next = new Set(prev)
        newVideos.forEach((v) => next.add(v.id))
        return next
      })

      toast({
        title: 'Mais vídeos carregados',
        description: `${newVideos.length} novos vídeos adicionados à lista.`,
      })
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Falha ao carregar mais vídeos.'
      toast({
        title: 'Erro ao paginar',
        description: errorMsg,
        variant: 'destructive',
      })
    } finally {
      setIsSearching(false)
    }
  }

  // Alternar seleção de um vídeo
  const toggleSelectVideo = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  // Lista de vídeos filtrada e ordenada para exibição na grade
  const displayedVideos = useMemo(() => {
    let list = [...videoList]

    // 1. Filtro por legenda
    if (captionFilter === 'with_caption') {
      list = list.filter((v) => v.caption === 'true' || v.hasCaption === true)
    } else if (captionFilter === 'without_caption') {
      list = list.filter((v) => v.caption !== 'true' && v.hasCaption !== true)
    }

    // 2. Ordenação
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
  }, [videoList, captionFilter, sortBy])

  // Contagens rápidas de legendas na lista carregada
  const totalWithCaption = useMemo(() => {
    return videoList.filter((v) => v.caption === 'true' || v.hasCaption === true).length
  }, [videoList])

  const totalWithoutCaption = useMemo(() => {
    return videoList.length - totalWithCaption
  }, [videoList, totalWithCaption])

  // Selecionar todos os vídeos visíveis ou desselecionar
  const handleSelectAllDisplayed = () => {
    const displayedIds = displayedVideos.map((v) => v.id)
    const allDisplayedSelected =
      displayedIds.length > 0 && displayedIds.every((id) => selectedIds.has(id))

    if (allDisplayedSelected) {
      // Remove da seleção apenas os visíveis
      setSelectedIds((prev) => {
        const next = new Set(prev)
        displayedIds.forEach((id) => next.delete(id))
        return next
      })
    } else {
      // Adiciona todos os visíveis à seleção
      setSelectedIds((prev) => {
        const next = new Set(prev)
        displayedIds.forEach((id) => next.add(id))
        return next
      })
    }
  }

  // Ação rápida: selecionar apenas os vídeos que têm legenda
  const handleSelectOnlyWithCaptions = () => {
    const withCapIds = videoList
      .filter((v) => v.caption === 'true' || v.hasCaption === true)
      .map((v) => v.id)
    setSelectedIds(new Set(withCapIds))
    toast({
      title: 'Seleção atualizada',
      description: `${withCapIds.length} vídeos com legenda foram selecionados.`,
    })
  }

  // Selecionar todos ou desselecionar todos (lista completa)
  const handleSelectAll = () => {
    if (selectedIds.size === videoList.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(videoList.map((v) => v.id)))
    }
  }

  // Executar a extração (apenas selecionados ou todos)
  const handleExtract = async (mode: 'selected' | 'all') => {
    let targetVideos = videoList
    if (mode === 'selected') {
      targetVideos = videoList.filter((v) => selectedIds.has(v.id))
    }

    if (targetVideos.length === 0) {
      toast({
        title: 'Nenhum vídeo selecionado',
        description: 'Selecione ao menos um vídeo para realizar a extração.',
        variant: 'destructive',
      })
      return
    }

    setIsExtracting(true)
    setExtractedResults([])
    setHasExtracted(false)
    setPreviewVideo(null)

    try {
      const res = await youtubeService.extract(targetVideos)
      setExtractedResults(res.results || [])
      setHasExtracted(true)

      const withCaptions = res.extractedCount || 0
      const withoutCaptions = res.withoutCaptionsCount || 0

      toast({
        title: 'Extração concluída com sucesso!',
        description: `${res.totalProcessed} vídeos processados (${withCaptions} com legendas, ${withoutCaptions} sem legenda disponível).`,
      })

      // Se houver resultados, abre o primeiro na visualização de prévia
      if (res.results && res.results.length > 0) {
        setPreviewVideo(res.results[0])
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Falha ao extrair vídeos.'
      if (
        errorMsg.toLowerCase().includes('configure a chave') ||
        errorMsg.toLowerCase().includes('chave da api do youtube')
      ) {
        setMissingKeyError(true)
      } else {
        toast({
          title: 'Erro na extração',
          description: errorMsg,
          variant: 'destructive',
        })
      }
    } finally {
      setIsExtracting(false)
    }
  }

  // Baixar arquivo .txt
  const handleDownloadTxt = () => {
    if (extractedResults.length === 0) return
    const channelNameSlug = (channelInfo?.title || 'youtube')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 30)

    youtubeService.downloadTranscriptTxt(extractedResults, `inflow-${channelNameSlug}`)
    toast({
      title: 'Download iniciado',
      description: 'O arquivo .txt formatado foi baixado em seu computador.',
    })
  }

  // Formatar data em português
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
      {/* Banner de Boas-Vindas e Instruções */}
      <div className="rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-indigo-700 text-white p-6 sm:p-7 shadow-xl shadow-rose-950/20 relative overflow-hidden">
        <div className="absolute -right-8 -bottom-8 w-48 h-48 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/20 text-xs font-semibold backdrop-blur-xs border border-white/15">
              <Youtube className="w-3.5 h-3.5 text-red-200" />
              <span>Integração YouTube & Transcrições</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Extração de Conteúdo & Legendas em Texto
            </h2>
            <p className="text-sm text-rose-100/90 leading-relaxed">
              Cole o link de um canal do YouTube para listar e escolher quais vídeos extrair, ou
              informe o link direto de um vídeo específico. O sistema busca título, descrição e a
              transcrição falada da legenda oficial, gerando um arquivo{' '}
              <strong className="font-semibold text-white">.txt</strong> organizado.
            </p>
          </div>
          <div className="shrink-0 flex items-center gap-3">
            <div className="hidden sm:flex flex-col items-end text-xs text-rose-100/80 bg-black/20 px-3.5 py-2 rounded-xl border border-white/10">
              <span className="font-semibold text-white">Processamento Seguro</span>
              <span>Backend oficial pb_hooks</span>
            </div>
          </div>
        </div>
      </div>

      {/* Alerta de Chave de API Ausente */}
      {missingKeyError && (
        <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-200 flex items-start gap-3 animate-fade-in shadow-xs">
          <KeyRound className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1 text-sm flex-1">
            <p className="font-bold">Ação necessária: Chave da API do YouTube não configurada</p>
            <p className="text-xs sm:text-sm text-amber-800 dark:text-amber-300">
              Por favor,{' '}
              <strong>configure a chave da API do YouTube nos segredos do projeto</strong> (variável
              de ambiente{' '}
              <code className="px-1.5 py-0.5 bg-amber-500/20 rounded font-mono text-xs">
                YOUTUBE_API_KEY
              </code>
              ). Após adicionar a chave, recarregue a busca para acessar canais e vídeos.
            </p>
          </div>
        </div>
      )}

      {/* Formulário de Busca */}
      <Card className="border-slate-200 shadow-sm bg-white">
        <CardHeader className="pb-3">
          <CardTitle className="text-base sm:text-lg flex items-center gap-2 text-slate-900">
            <Search className="w-4 h-4 text-rose-600" />
            Link do Canal ou Vídeo do YouTube
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm text-slate-500">
            Formatos aceitos:{' '}
            <code className="bg-slate-100 text-slate-700 px-1 py-0.5 rounded text-[11px]">
              youtube.com/@handle
            </code>
            ,{' '}
            <code className="bg-slate-100 text-slate-700 px-1 py-0.5 rounded text-[11px]">
              youtube.com/channel/UC...
            </code>
            ,{' '}
            <code className="bg-slate-100 text-slate-700 px-1 py-0.5 rounded text-[11px]">
              youtube.com/watch?v=...
            </code>{' '}
            ou{' '}
            <code className="bg-slate-100 text-slate-700 px-1 py-0.5 rounded text-[11px]">
              youtu.be/...
            </code>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Youtube className="w-4 h-4 text-rose-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Cole o link ou @handle do canal, ou o link do vídeo..."
                className="pl-10 h-11 text-sm bg-slate-50 border-slate-200 focus-visible:ring-rose-500 focus-visible:border-rose-500"
                disabled={isSearching || isExtracting}
              />
            </div>
            <Button
              type="submit"
              disabled={isSearching || isExtracting || !urlInput.trim()}
              className="h-11 px-6 bg-rose-600 hover:bg-rose-700 text-white font-semibold transition-all shadow-sm shrink-0"
            >
              {isSearching ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Buscando...
                </>
              ) : (
                <>
                  <Search className="w-4 h-4 mr-2" />
                  Buscar
                </>
              )}
            </Button>
          </form>

          {/* Atalhos rápidos / Exemplos para orientar o usuário */}
          <div className="mt-3 flex items-center gap-2 flex-wrap text-[11px] text-slate-500">
            <span className="font-semibold text-slate-600">Dica:</span>
            <span>
              Você pode colar o handle direto (ex:{' '}
              <button
                type="button"
                onClick={() => setUrlInput('@youtube')}
                className="text-rose-600 hover:underline"
              >
                @youtube
              </button>
              ) ou links com playlist.
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Cabeçalho do Canal Identificado (quando aplicável) */}
      {channelInfo && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-fade-in">
          <div className="flex items-center gap-3.5">
            {channelInfo.thumbnail ? (
              <img
                src={channelInfo.thumbnail}
                alt={channelInfo.title}
                className="w-14 h-14 rounded-full object-cover ring-2 ring-rose-500/20"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center font-bold text-lg">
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
              className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-rose-600 font-medium px-3 py-1.5 rounded-lg border border-slate-200 hover:border-rose-300 transition-colors"
            >
              <span>Abrir Canal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* Painel Principal de Vídeos Listados */}
      {videoList.length > 0 && (
        <div className="space-y-4 animate-fade-in">
          {/* Barra de Ações em Lote */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={captionFilter !== 'all' ? handleSelectAllDisplayed : handleSelectAll}
                className="text-xs font-medium border-slate-300"
              >
                {displayedVideos.length > 0 &&
                displayedVideos.every((v) => selectedIds.has(v.id)) ? (
                  <>
                    <CheckSquare className="w-3.5 h-3.5 mr-1.5 text-rose-600" />
                    {captionFilter !== 'all' ? 'Desmarcar Visíveis' : 'Desmarcar Todos'}
                  </>
                ) : (
                  <>
                    <Square className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
                    {captionFilter !== 'all'
                      ? `Selecionar Visíveis (${displayedVideos.length})`
                      : `Selecionar Todos (${videoList.length})`}
                  </>
                )}
              </Button>

              {totalWithCaption > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSelectOnlyWithCaptions}
                  className="text-xs font-medium border-emerald-300 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                  title="Selecionar somente vídeos com indicador de legenda disponível"
                >
                  <Captions className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                  Marcar só com Legenda ({totalWithCaption})
                </Button>
              )}

              <span className="text-xs text-slate-500 ml-1">
                <strong className="font-semibold text-slate-800">{selectedIds.size}</strong> de{' '}
                <strong className="font-semibold text-slate-800">{videoList.length}</strong>{' '}
                selecionados
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Button
                type="button"
                onClick={() => handleExtract('selected')}
                disabled={isExtracting || selectedIds.size === 0}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold h-9 shadow-xs"
              >
                {isExtracting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Extraindo ({selectedIds.size})...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                    Extrair Selecionados ({selectedIds.size})
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => handleExtract('all')}
                disabled={isExtracting || videoList.length === 0}
                className="border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold h-9"
              >
                {isExtracting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Processando...
                  </>
                ) : (
                  <>Extrair Todos ({videoList.length})</>
                )}
              </Button>

              {hasExtracted && extractedResults.length > 0 && (
                <Button
                  type="button"
                  onClick={handleDownloadTxt}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold h-9 shadow-xs"
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" />
                  Baixar .TXT Gerado ({extractedResults.length})
                </Button>
              )}
            </div>
          </div>

          {/* Barra de Filtro e Ordenação por Legenda */}
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-slate-600 font-semibold shrink-0">
                <Filter className="w-3.5 h-3.5 text-rose-600" />
                <span>Filtrar por legenda:</span>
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
                  Todos ({videoList.length})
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
                className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-rose-500"
              >
                <option value="default">Padrão da lista</option>
                <option value="caption_first">Com legenda primeiro</option>
                <option value="newest">Mais recentes</option>
              </select>
            </div>
          </div>

          {/* Grade de Vídeos */}
          {displayedVideos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-slate-500 text-xs">
              Nenhum vídeo encontrado com o filtro selecionado. Alterne o filtro para ver os vídeos.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {displayedVideos.map((video) => {
                const isSelected = selectedIds.has(video.id)
                const extractedData = extractedResults.find((r) => r.id === video.id)
                // Indicador prévio da listagem (baseado na flag contentDetails.caption da Data API)
                const apiHasCaption = video.caption === 'true' || video.hasCaption === true

                return (
                  <div
                    key={video.id}
                    onClick={() => toggleSelectVideo(video.id)}
                    className={`group relative rounded-xl border p-3 cursor-pointer transition-all duration-150 flex flex-col justify-between ${
                      isSelected
                        ? 'bg-rose-50/50 border-rose-300 shadow-xs ring-1 ring-rose-400/30'
                        : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-xs'
                    }`}
                  >
                    <div className="space-y-2.5">
                      {/* Thumbnail com indicador de seleção e selo de legenda */}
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
                              ? 'bg-rose-600 text-white shadow-md'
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

                        {/* Selo de legenda no canto inferior direito:
                            - Pós-extração: prevalece o status definitivo (busca real da transcrição)
                            - Na listagem pré-extração: usa o flag contentDetails.caption retornado pela API */}
                        <div className="absolute bottom-2 right-2">
                          {extractedData ? (
                            extractedData.hasCaptions ? (
                              <Badge className="bg-emerald-600 text-white border-0 text-[10px] shadow-sm flex items-center gap-1 font-semibold">
                                <CheckCircle2 className="w-3 h-3" />
                                Legenda disponível
                              </Badge>
                            ) : (
                              <Badge className="bg-amber-600 text-white border-0 text-[10px] shadow-sm flex items-center gap-1 font-semibold">
                                <AlertCircle className="w-3 h-3" />
                                Sem legenda
                              </Badge>
                            )
                          ) : apiHasCaption ? (
                            <Badge
                              className="bg-emerald-600 text-white border-0 text-[10px] shadow-sm flex items-center gap-1 font-semibold"
                              title="Indicador da API do YouTube: vídeo possui legenda cadastrada"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Legenda disponível
                            </Badge>
                          ) : (
                            <Badge
                              className="bg-amber-600 text-white border-0 text-[10px] shadow-sm flex items-center gap-1 font-semibold"
                              title="Indicador da API do YouTube: vídeo sem legenda identificada"
                            >
                              <AlertCircle className="w-3 h-3" />
                              Sem legenda
                            </Badge>
                          )}
                        </div>
                      </div>

                      {/* Título & Detalhes */}
                      <div>
                        <h4 className="font-semibold text-slate-900 text-xs sm:text-sm line-clamp-2 group-hover:text-rose-700 transition-colors leading-snug">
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

                    {/* Rodapé do cartão com links rápidos */}
                    <div className="pt-2.5 mt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <a
                        href={video.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-slate-500 hover:text-rose-600 inline-flex items-center gap-1 font-medium transition-colors"
                      >
                        <span>Ver no YouTube</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>

                      {extractedData && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setPreviewVideo(extractedData)
                          }}
                          className="text-indigo-600 hover:text-indigo-800 font-semibold"
                        >
                          Ver conteúdo
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Botão de carregar mais (se houver paginação do canal) */}
          {nextPageToken && (
            <div className="pt-2 flex justify-center">
              <Button
                type="button"
                variant="outline"
                onClick={handleLoadMore}
                disabled={isSearching}
                className="text-xs font-semibold border-slate-300 text-slate-700 hover:bg-slate-100"
              >
                {isSearching ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" />
                    Carregando mais vídeos...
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

      {/* Seção com Resultados Extraídos e Prévia do Arquivo .TXT */}
      {hasExtracted && extractedResults.length > 0 && (
        <Card className="border-emerald-200 bg-white shadow-md animate-fade-in">
          <CardHeader className="border-b border-emerald-100 bg-emerald-50/50 pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base sm:text-lg flex items-center gap-2 text-emerald-950 font-bold">
                  <FileText className="w-5 h-5 text-emerald-600" />
                  Resultado da Extração ({extractedResults.length} vídeos)
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm text-emerald-800/80 mt-0.5">
                  Conteúdo processado pelo servidor e pronto para download em arquivo .txt.
                </CardDescription>
              </div>

              <Button
                type="button"
                onClick={handleDownloadTxt}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm h-10 px-5 shadow-sm shrink-0"
              >
                <Download className="w-4 h-4 mr-2" />
                Baixar Arquivo .TXT
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            {/* Resumo de Legendas */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-center">
                <span className="text-xs text-slate-500 block">Total de Vídeos</span>
                <strong className="text-lg font-bold text-slate-900">
                  {extractedResults.length}
                </strong>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-center">
                <span className="text-xs text-emerald-700 block">Com Legenda Falada</span>
                <strong className="text-lg font-bold text-emerald-800">
                  {extractedResults.filter((r) => r.hasCaptions).length}
                </strong>
              </div>
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-center">
                <span className="text-xs text-amber-700 block">Sem Legenda Disponível</span>
                <strong className="text-lg font-bold text-amber-800">
                  {extractedResults.filter((r) => !r.hasCaptions).length}
                </strong>
              </div>
            </div>

            {/* Aviso explícito de fidelidade quando há vídeos sem legenda */}
            {extractedResults.some((r) => !r.hasCaptions) && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Aviso de Fidelidade:</strong> Os vídeos identificados sem legenda
                  disponível contêm apenas título, link e descrição no arquivo final. Conforme as
                  regras do sistema, nenhuma transcrição foi inventada ou estimada.
                </span>
              </div>
            )}

            {/* Prévia do Vídeo Selecionado */}
            {previewVideo && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Prévia do Conteúdo Extraído
                    </span>
                    <h4 className="font-bold text-slate-900 text-sm">{previewVideo.title}</h4>
                    <a
                      href={previewVideo.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-rose-600 hover:underline inline-flex items-center gap-1 mt-0.5"
                    >
                      <span>{previewVideo.url}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <div>
                    {previewVideo.hasCaptions ? (
                      <Badge className="bg-emerald-600 text-white text-[11px]">
                        Legenda disponível
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-600 text-white text-[11px]">
                        Sem legenda disponível
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700">
                    Transcrição / Texto Falado:
                  </span>
                  <div className="max-h-60 overflow-y-auto p-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 leading-relaxed font-sans whitespace-pre-wrap">
                    {previewVideo.hasCaptions && previewVideo.transcript ? (
                      previewVideo.transcript
                    ) : (
                      <span className="text-slate-400 italic">
                        Sem legenda disponível neste vídeo. Apenas título e descrição foram
                        extraídos.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Estado Vazio Inicial */}
      {videoList.length === 0 && !isSearching && !missingKeyError && (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center shadow-xs">
            <Youtube className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-slate-800">Nenhum canal ou vídeo carregado</h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            Insira o link de um canal do YouTube no campo acima para visualizar os vídeos
            disponíveis e selecionar quais você deseja extrair em texto.
          </p>
        </div>
      )}
    </div>
  )
}
export default YouTubeExtractView
