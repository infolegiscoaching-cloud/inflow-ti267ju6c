import pb from '@/lib/pocketbase/client'

export interface YouTubeVideoItem {
  id: string
  title: string
  description: string
  publishedAt: string
  url: string
  thumbnail?: string
  channelTitle?: string
  channelId?: string
  caption?: string // 'true' | 'false' retornado pela API
  hasCaption?: boolean // boolean derivado de caption === 'true'
}

export interface YouTubeChannelInfo {
  id: string
  title: string
  description: string
  customUrl?: string
  thumbnail?: string
  videoCount?: number | string
  subscriberCount?: number | string
}

export interface YouTubeQueryResult {
  type: 'channel' | 'video'
  channel?: YouTubeChannelInfo
  video?: YouTubeVideoItem
  videos: YouTubeVideoItem[]
  nextPageToken?: string | null
  totalResults: number
  missingKey?: boolean
  error?: string
}

export interface YouTubeVideoExtractedItem {
  id: string
  title: string
  description: string
  publishedAt: string
  url: string
  thumbnail?: string
  hasCaptions: boolean
  transcript?: string
  language?: string
  status: 'success' | 'error'
  error?: string
}

export interface YouTubeExtractResult {
  success: boolean
  totalProcessed: number
  extractedCount: number
  withoutCaptionsCount: number
  results: YouTubeVideoExtractedItem[]
  missingKey?: boolean
  error?: string
}

export const youtubeService = {
  // Identifica se uma string de entrada é URL de canal/playlist ou vídeo individual
  isChannelOrPlaylistUrl(input: string): boolean {
    const trimmed = (input || '').trim()
    if (!trimmed) return false

    // Se tiver padrão explícito de vídeo e não for canal/playlist
    const isChannelPattern =
      trimmed.includes('/@') ||
      trimmed.startsWith('@') ||
      trimmed.includes('/channel/') ||
      trimmed.includes('/c/') ||
      trimmed.includes('/user/') ||
      trimmed.includes('/playlist?') ||
      trimmed.includes('list=')

    if (isChannelPattern) return true

    // Se é vídeo individual (watch?v=, youtu.be, shorts/, etc.)
    const isDirectVideo =
      /(?:watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/.test(
        trimmed,
      ) || /^[a-zA-Z0-9_-]{11}$/.test(trimmed)

    if (isDirectVideo) return false

    // Qualquer outro formato que contenha texto/busca/handle sem formato de vídeo direto trata como canal
    return true
  },

  // Consulta um canal ou link de vídeo específico
  async query(input: string, pageToken?: string): Promise<YouTubeQueryResult> {
    const trimmed = input.trim()
    if (!trimmed) {
      throw new Error('Informe um link de canal ou vídeo do YouTube.')
    }

    try {
      const response = await pb.send<YouTubeQueryResult>('/backend/v1/youtube/query', {
        method: 'POST',
        body: {
          url: trimmed,
          pageToken: pageToken || undefined,
        },
      })
      return response
    } catch (err: unknown) {
      const pbErr = err as {
        data?: { error?: string; missingKey?: boolean }
        message?: string
        status?: number
      }
      if (pbErr.data?.error) {
        throw new Error(pbErr.data.error)
      }
      if (pbErr.message) {
        throw new Error(pbErr.message)
      }
      throw new Error('Falha ao consultar o YouTube.')
    }
  },

  // Enfileira transcrição Whisper na VPS (vídeo individual ou lote)
  async enqueueWhisper(
    target:
      | { url: string; title?: string; force?: boolean }
      | { videos: Array<{ url: string; title?: string; id?: string }> },
  ): Promise<{
    ok: boolean
    id?: string
    status?: string
    existed?: boolean
    batch?: boolean
    count?: number
    items?: Array<{
      id: string
      video_id: string
      status: string
      existed: boolean
      title?: string
      transcript?: string
    }>
  }> {
    try {
      const response = await pb.send('/backend/v1/youtube/transcribe', {
        method: 'POST',
        body: target,
      })
      return response as {
        ok: boolean
        id?: string
        status?: string
        existed?: boolean
        batch?: boolean
        count?: number
        items?: Array<{
          id: string
          video_id: string
          status: string
          existed: boolean
          title?: string
          transcript?: string
        }>
      }
    } catch (err: unknown) {
      const pbErr = err as {
        data?: { error?: string; message?: string }
        message?: string
      }
      const msg =
        pbErr.data?.error ||
        pbErr.data?.message ||
        pbErr.message ||
        'Falha ao solicitar transcrição.'
      throw new Error(msg)
    }
  },

  // Extrai detalhes e transcrições de vídeos selecionados
  async extract(videos: YouTubeVideoItem[]): Promise<YouTubeExtractResult> {
    if (!videos || videos.length === 0) {
      throw new Error('Nenhum vídeo selecionado para extração.')
    }

    try {
      const response = await pb.send<YouTubeExtractResult>('/backend/v1/youtube/extract', {
        method: 'POST',
        body: {
          videos,
        },
      })
      return response
    } catch (err: unknown) {
      const pbErr = err as {
        data?: { error?: string; missingKey?: boolean }
        message?: string
        status?: number
      }
      if (pbErr.data?.error) {
        throw new Error(pbErr.data.error)
      }
      if (pbErr.message) {
        throw new Error(pbErr.message)
      }
      throw new Error('Falha ao processar extração do YouTube.')
    }
  },

  // Monta o texto formatado no padrão exigido e dispara o download no navegador
  downloadTranscriptTxt(
    items: YouTubeVideoExtractedItem[],
    filenamePrefix = 'inflow-youtube-extracao',
  ): void {
    if (!items || items.length === 0) return

    const divider = '='.repeat(80)
    const subDivider = '-'.repeat(80)

    const blocks: string[] = []

    blocks.push(divider)
    blocks.push('INFLOW - EXTRAÇÃO DE CONTEÚDO DO YOUTUBE')
    blocks.push(`Data da extração: ${new Date().toLocaleString('pt-BR')}`)
    blocks.push(`Total de vídeos no arquivo: ${items.length}`)
    blocks.push(`Vídeos com transcrição: ${items.filter((i) => i.hasCaptions).length}`)
    blocks.push(`Vídeos sem transcrição disponível: ${items.filter((i) => !i.hasCaptions).length}`)
    blocks.push(divider)
    blocks.push('')

    items.forEach((item, index) => {
      blocks.push(`[VÍDEO ${index + 1} DE ${items.length}]`)
      blocks.push(`TÍTULO: ${item.title}`)
      blocks.push(`LINK ORIGINAL: ${item.url}`)
      if (item.publishedAt) {
        const pubDate = new Date(item.publishedAt)
        const dateStr = !isNaN(pubDate.getTime())
          ? pubDate.toLocaleString('pt-BR')
          : item.publishedAt
        blocks.push(`DATA DE PUBLICAÇÃO: ${dateStr}`)
      }
      blocks.push(
        `STATUS DA LEGENDA: ${item.hasCaptions ? `Disponível (${item.language || 'padrão'})` : 'SEM LEGENDA DISPONÍVEL'}`,
      )
      blocks.push('')
      blocks.push('DESCRIÇÃO DO VÍDEO:')
      blocks.push(item.description ? item.description.trim() : '(Sem descrição informada)')
      blocks.push('')
      blocks.push('TRANSCRIÇÃO / TEXTO FALADO:')
      if (item.hasCaptions && item.transcript && item.transcript.trim()) {
        blocks.push(item.transcript.trim())
      } else {
        blocks.push(
          '[Aviso: Este vídeo não possui legenda/transcrição disponível no YouTube. Apenas título e descrição foram extraídos.]',
        )
      }
      blocks.push('')
      blocks.push(subDivider)
      blocks.push('')
    })

    const fullContent = blocks.join('\n')
    const blob = new Blob([fullContent], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    link.href = url
    link.download = `${filenamePrefix}-${timestamp}.txt`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  },

  // Exclui item individual da fila do Whisper e seu registro na base de conhecimento
  async deleteWhisperTranscript(
    id: string,
  ): Promise<{ ok: boolean; id: string; deleted: boolean }> {
    try {
      const response = await pb.send<{ ok: boolean; id: string; deleted: boolean }>(
        `/backend/v1/youtube/transcripts/${id}`,
        {
          method: 'DELETE',
        },
      )
      return response
    } catch (err: unknown) {
      const pbErr = err as {
        data?: { error?: string; message?: string }
        message?: string
      }
      const msg =
        pbErr.data?.error ||
        pbErr.data?.message ||
        pbErr.message ||
        'Falha ao excluir item da fila.'
      throw new Error(msg)
    }
  },

  // Salva transcrição individual na Base de Conhecimento
  async saveTranscriptToKnowledge(
    transcriptId: string,
  ): Promise<{ ok: boolean; id?: string; created?: boolean; updated?: boolean }> {
    try {
      const response = await pb.send<{
        ok: boolean
        id?: string
        created?: boolean
        updated?: boolean
      }>('/backend/v1/knowledge/from-transcript', {
        method: 'POST',
        body: { transcript_id: transcriptId },
      })
      return response
    } catch (err: unknown) {
      const pbErr = err as {
        data?: { error?: string; message?: string }
        message?: string
      }
      const msg =
        pbErr.data?.error ||
        pbErr.data?.message ||
        pbErr.message ||
        'Falha ao salvar na base de conhecimento.'
      throw new Error(msg)
    }
  },

  // Salva múltiplas transcrições prontas na Base de Conhecimento em lote
  async batchSaveTranscriptsToKnowledge(
    transcriptIds: string[],
    onProgress?: (processed: number, total: number, currentTitle?: string) => void,
  ): Promise<{
    total: number
    succeeded: number
    failed: number
    errors: Array<{ id: string; error: string }>
  }> {
    if (!transcriptIds || transcriptIds.length === 0) {
      return { total: 0, succeeded: 0, failed: 0, errors: [] }
    }

    let succeeded = 0
    let failed = 0
    const errors: Array<{ id: string; error: string }> = []

    for (let i = 0; i < transcriptIds.length; i++) {
      const id = transcriptIds[i]
      if (onProgress) {
        onProgress(i + 1, transcriptIds.length)
      }
      try {
        await youtubeService.saveTranscriptToKnowledge(id)
        succeeded++
      } catch (err: unknown) {
        failed++
        const msg = err instanceof Error ? err.message : 'Erro ao salvar.'
        errors.push({ id, error: msg })
      }
    }

    return {
      total: transcriptIds.length,
      succeeded,
      failed,
      errors,
    }
  },

  // Exclui múltiplos itens em lote da fila do Whisper e seus registros na base de conhecimento
  async batchDeleteWhisperTranscripts(
    ids: string[],
  ): Promise<{ ok: boolean; deletedCount: number }> {
    if (!ids || ids.length === 0) {
      return { ok: true, deletedCount: 0 }
    }
    try {
      const response = await pb.send<{ ok: boolean; deletedCount: number }>(
        '/backend/v1/youtube/transcripts/batch-delete',
        {
          method: 'POST',
          body: { ids },
        },
      )
      return response
    } catch (err: unknown) {
      const pbErr = err as {
        data?: { error?: string; message?: string }
        message?: string
      }
      const msg =
        pbErr.data?.error ||
        pbErr.data?.message ||
        pbErr.message ||
        'Falha ao excluir lote de itens.'
      throw new Error(msg)
    }
  },
}
