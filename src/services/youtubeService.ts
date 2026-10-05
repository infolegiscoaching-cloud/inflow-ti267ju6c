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
}
