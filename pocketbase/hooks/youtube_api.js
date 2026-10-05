// Endpoint seguro para consultar canais/vídeos e extrair transcrições do YouTube.
// Todas as chamadas para a API do YouTube Data API v3 e timedtext são feitas aqui no servidor.
// Nunca exponha chaves de API no navegador.
//
// Rotas registradas:
// POST /backend/v1/youtube/query - Identifica link de canal ou vídeo e lista vídeos
// POST /backend/v1/youtube/extract - Extrai título, descrição e legenda (se houver) de vídeos selecionados

routerAdd('POST', '/backend/v1/youtube/query', (e) => {
  try {
    const auth = e.auth
    if (!auth) {
      return e.unauthorizedError('Acesso restrito a usuários autenticados.')
    }

    const apiKey = $os.getenv('YOUTUBE_API_KEY') || ''
    if (!apiKey) {
      return e.json(400, {
        error: 'configure a chave da API do YouTube nos segredos do projeto',
        missingKey: true,
      })
    }

    const body = e.requestInfo().body || {}
    const rawInput = (body.url || body.input || '').trim()
    const pageToken = (body.pageToken || '').trim()

    if (!rawInput) {
      return e.badRequestError('Informe um link de canal ou vídeo do YouTube.')
    }

    // Helper para decodificar entidades HTML básicas
    const decodeHtml = (str) => {
      if (!str) return ''
      return str
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&apos;/g, "'")
    }

    // 1. Identificar se é vídeo específico
    let videoId = ''
    const watchMatch = rawInput.match(
      /(?:watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
    )
    if (watchMatch) {
      videoId = watchMatch[1]
    } else if (/^[a-zA-Z0-9_-]{11}$/.test(rawInput)) {
      videoId = rawInput
    }

    if (videoId) {
      // Buscar dados do vídeo específico na Data API
      const videoRes = $http.send({
        url: `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${encodeURIComponent(videoId)}&key=${encodeURIComponent(apiKey)}`,
        method: 'GET',
        timeout: 15,
      })

      if (videoRes.statusCode === 403) {
        const errJson = videoRes.json || {}
        const msg =
          (errJson.error && errJson.error.message) ||
          'Cota da API do YouTube excedida ou chave inválida.'
        return e.json(403, { error: `Erro na API do YouTube: ${msg}` })
      }

      const vData = videoRes.json || {}
      const items = vData.items || []
      if (items.length === 0) {
        return e.json(404, { error: 'Vídeo não encontrado ou privado no YouTube.' })
      }

      const item = items[0]
      const snip = item.snippet || {}
      const cDetails = item.contentDetails || {}
      const hasCaptionFlag = cDetails.caption === 'true'
      const vResult = {
        id: videoId,
        title: decodeHtml(snip.title || ''),
        description: snip.description || '',
        publishedAt: snip.publishedAt || '',
        channelTitle: snip.channelTitle || '',
        channelId: snip.channelId || '',
        caption: cDetails.caption || 'false',
        hasCaption: hasCaptionFlag,
        thumbnail:
          (
            (snip.thumbnails &&
              (snip.thumbnails.medium || snip.thumbnails.high || snip.thumbnails.default)) ||
            {}
          ).url || '',
        url: `https://www.youtube.com/watch?v=${videoId}`,
      }

      return e.json(200, {
        type: 'video',
        video: vResult,
        videos: [vResult],
        totalResults: 1,
      })
    }

    // 2. Se for canal: determinar canalId
    // Padrões aceitos:
    // - youtube.com/channel/UC...
    // - youtube.com/@handle
    // - youtube.com/c/CustomName
    // - youtube.com/user/UserName
    let channelId = ''
    let handle = ''
    let customName = ''
    let userName = ''

    const channelIdMatch = rawInput.match(/youtube\.com\/channel\/(UC[a-zA-Z0-9_-]+)/)
    const handleMatch =
      rawInput.match(/youtube\.com\/@([a-zA-Z0-9_.-]+)/) || rawInput.match(/^@([a-zA-Z0-9_.-]+)$/)
    const cMatch = rawInput.match(/youtube\.com\/c\/([a-zA-Z0-9_.-]+)/)
    const userMatch = rawInput.match(/youtube\.com\/user\/([a-zA-Z0-9_.-]+)/)

    if (channelIdMatch) {
      channelId = channelIdMatch[1]
    } else if (handleMatch) {
      handle = handleMatch[1]
    } else if (cMatch) {
      customName = cMatch[1]
    } else if (userMatch) {
      userName = userMatch[1]
    } else if (/^UC[a-zA-Z0-9_-]{20,}$/.test(rawInput)) {
      channelId = rawInput
    }

    let channelDetails = null

    // Caso 2a: Temos channelId
    if (channelId) {
      const chRes = $http.send({
        url: `https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&id=${encodeURIComponent(channelId)}&key=${encodeURIComponent(apiKey)}`,
        method: 'GET',
        timeout: 15,
      })
      if (chRes.statusCode === 403) {
        return e.json(403, { error: 'Cota da API do YouTube excedida ou chave sem permissão.' })
      }
      const chJson = chRes.json || {}
      if (chJson.items && chJson.items.length > 0) {
        channelDetails = chJson.items[0]
      }
    }

    // Caso 2b: Temos handle (@nome)
    if (!channelDetails && handle) {
      const hRes = $http.send({
        url: `https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&forHandle=${encodeURIComponent(handle)}&key=${encodeURIComponent(apiKey)}`,
        method: 'GET',
        timeout: 15,
      })
      const hJson = hRes.json || {}
      if (hJson.items && hJson.items.length > 0) {
        channelDetails = hJson.items[0]
      } else {
        // Fallback: search por canal
        const sRes = $http.send({
          url: `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=${encodeURIComponent(handle)}&key=${encodeURIComponent(apiKey)}&maxResults=1`,
          method: 'GET',
          timeout: 15,
        })
        const sJson = sRes.json || {}
        if (sJson.items && sJson.items.length > 0) {
          const foundChId =
            sJson.items[0].snippet.channelId || (sJson.items[0].id && sJson.items[0].id.channelId)
          if (foundChId) {
            const chRes2 = $http.send({
              url: `https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&id=${encodeURIComponent(foundChId)}&key=${encodeURIComponent(apiKey)}`,
              method: 'GET',
              timeout: 15,
            })
            const chJson2 = chRes2.json || {}
            if (chJson2.items && chJson2.items.length > 0) {
              channelDetails = chJson2.items[0]
            }
          }
        }
      }
    }

    // Caso 2c: Temos customName ou userName
    if (!channelDetails && (customName || userName)) {
      const targetUser = userName || customName
      const uRes = $http.send({
        url: `https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&forUsername=${encodeURIComponent(targetUser)}&key=${encodeURIComponent(apiKey)}`,
        method: 'GET',
        timeout: 15,
      })
      const uJson = uRes.json || {}
      if (uJson.items && uJson.items.length > 0) {
        channelDetails = uJson.items[0]
      } else {
        // Search fallback
        const sRes = $http.send({
          url: `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=${encodeURIComponent(targetUser)}&key=${encodeURIComponent(apiKey)}&maxResults=1`,
          method: 'GET',
          timeout: 15,
        })
        const sJson = sRes.json || {}
        if (sJson.items && sJson.items.length > 0) {
          const foundChId =
            sJson.items[0].snippet.channelId || (sJson.items[0].id && sJson.items[0].id.channelId)
          if (foundChId) {
            const chRes2 = $http.send({
              url: `https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&id=${encodeURIComponent(foundChId)}&key=${encodeURIComponent(apiKey)}`,
              method: 'GET',
              timeout: 15,
            })
            const chJson2 = chRes2.json || {}
            if (chJson2.items && chJson2.items.length > 0) {
              channelDetails = chJson2.items[0]
            }
          }
        }
      }
    }

    // Fallback genérico: se for busca de texto ou link com nome não identificado
    if (!channelDetails) {
      const cleanTerm = rawInput.replace(/https?:\/\/(www\.)?youtube\.com\/?/, '')
      const sRes = $http.send({
        url: `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=${encodeURIComponent(cleanTerm)}&key=${encodeURIComponent(apiKey)}&maxResults=1`,
        method: 'GET',
        timeout: 15,
      })
      const sJson = sRes.json || {}
      if (sJson.items && sJson.items.length > 0) {
        const foundChId =
          sJson.items[0].snippet.channelId || (sJson.items[0].id && sJson.items[0].id.channelId)
        if (foundChId) {
          const chRes2 = $http.send({
            url: `https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&id=${encodeURIComponent(foundChId)}&key=${encodeURIComponent(apiKey)}`,
            method: 'GET',
            timeout: 15,
          })
          const chJson2 = chRes2.json || {}
          if (chJson2.items && chJson2.items.length > 0) {
            channelDetails = chJson2.items[0]
          }
        }
      }
    }

    if (!channelDetails) {
      return e.json(404, {
        error: 'Canal do YouTube não encontrado. Verifique o link e tente novamente.',
      })
    }

    // Obter a playlist de uploads do canal (economiza cota drasticamente comparado a search)
    const contentDetails = channelDetails.contentDetails || {}
    const relatedPlaylists = contentDetails.relatedPlaylists || {}
    const uploadsPlaylistId = relatedPlaylists.uploads || ''
    const chSnippet = channelDetails.snippet || {}

    const channelInfo = {
      id: channelDetails.id,
      title: decodeHtml(chSnippet.title || ''),
      description: chSnippet.description || '',
      customUrl: chSnippet.customUrl || '',
      thumbnail:
        (
          (chSnippet.thumbnails && (chSnippet.thumbnails.medium || chSnippet.thumbnails.default)) ||
          {}
        ).url || '',
      videoCount: (channelDetails.statistics && channelDetails.statistics.videoCount) || 0,
      subscriberCount:
        (channelDetails.statistics && channelDetails.statistics.subscriberCount) || 0,
    }

    if (!uploadsPlaylistId) {
      return e.json(200, {
        type: 'channel',
        channel: channelInfo,
        videos: [],
        nextPageToken: null,
        totalResults: 0,
      })
    }

    // Listar vídeos via playlistItems (cota 1 unidade)
    let playlistUrl = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(uploadsPlaylistId)}&maxResults=50&key=${encodeURIComponent(apiKey)}`
    if (pageToken) {
      playlistUrl += `&pageToken=${encodeURIComponent(pageToken)}`
    }

    const plRes = $http.send({
      url: playlistUrl,
      method: 'GET',
      timeout: 20,
    })

    if (plRes.statusCode === 403) {
      return e.json(403, { error: 'Cota da API do YouTube excedida.' })
    }

    const plJson = plRes.json || {}
    const plItems = plJson.items || []
    const rawVideos = []
    const videoIdsToFetch = []

    for (let i = 0; i < plItems.length; i++) {
      const pItem = plItems[i]
      const pSnip = pItem.snippet || {}
      const vid =
        (pItem.contentDetails && pItem.contentDetails.videoId) ||
        (pSnip.resourceId && pSnip.resourceId.videoId)
      if (!vid) continue

      rawVideos.push({
        id: vid,
        title: decodeHtml(pSnip.title || ''),
        description: pSnip.description || '',
        publishedAt: pSnip.publishedAt || '',
        thumbnail:
          (
            (pSnip.thumbnails &&
              (pSnip.thumbnails.medium || pSnip.thumbnails.high || pSnip.thumbnails.default)) ||
            {}
          ).url || '',
        url: `https://www.youtube.com/watch?v=${vid}`,
      })
      videoIdsToFetch.push(vid)
    }

    // Buscar contentDetails.caption em lote (videos?part=contentDetails&id=vid1,vid2,... - consome 1 unidade de cota para até 50 vídeos)
    const captionMap = {}
    if (videoIdsToFetch.length > 0) {
      try {
        const vBatchRes = $http.send({
          url: `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${encodeURIComponent(videoIdsToFetch.join(','))}&maxResults=50&key=${encodeURIComponent(apiKey)}`,
          method: 'GET',
          timeout: 15,
        })
        if (vBatchRes.statusCode === 200 && vBatchRes.json && Array.isArray(vBatchRes.json.items)) {
          const vItems = vBatchRes.json.items
          for (let vi = 0; vi < vItems.length; vi++) {
            const vEntry = vItems[vi]
            const vId = vEntry.id
            const vCd = vEntry.contentDetails || {}
            captionMap[vId] = vCd.caption || 'false'
          }
        }
      } catch (batchErr) {
        console.log(
          '[youtube_query] Falha ao buscar contentDetails dos vídeos em lote:',
          batchErr.message,
        )
      }
    }

    const videos = rawVideos.map((rv) => {
      const capVal = captionMap[rv.id] || 'false'
      return {
        id: rv.id,
        title: rv.title,
        description: rv.description,
        publishedAt: rv.publishedAt,
        thumbnail: rv.thumbnail,
        url: rv.url,
        caption: capVal,
        hasCaption: capVal === 'true',
      }
    })

    return e.json(200, {
      type: 'channel',
      channel: channelInfo,
      videos: videos,
      nextPageToken: plJson.nextPageToken || null,
      totalResults: (plJson.pageInfo && plJson.pageInfo.totalResults) || videos.length,
    })
  } catch (err) {
    console.log('[youtube_query] Erro:', err.message)
    return e.json(500, { error: err.message || 'Erro interno ao consultar o YouTube.' })
  }
})

routerAdd('POST', '/backend/v1/youtube/extract', (e) => {
  try {
    const auth = e.auth
    if (!auth) {
      return e.unauthorizedError('Acesso restrito a usuários autenticados.')
    }

    const apiKey = $os.getenv('YOUTUBE_API_KEY') || ''
    if (!apiKey) {
      return e.json(400, {
        error: 'configure a chave da API do YouTube nos segredos do projeto',
        missingKey: true,
      })
    }

    const body = e.requestInfo().body || {}
    const videoList = Array.isArray(body.videos) ? body.videos : []

    if (videoList.length === 0) {
      return e.badRequestError('Nenhum vídeo selecionado para extração.')
    }

    // Limitar o lote por requisição para manter a execução estável (máx 50)
    const maxBatch = Math.min(videoList.length, 50)
    const selectedVideos = videoList.slice(0, maxBatch)

    // Decodificador de entidades HTML para transcrições e títulos
    const decodeHtml = (str) => {
      if (!str) return ''
      return str
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&apos;/g, "'")
        .replace(/&#(\d+);/g, (match, dec) => String.fromCharCode(dec))
    }

    // Helper interno para obter legenda de um vídeo específico
    const fetchTranscript = (vid) => {
      // Método 1: Chamada ao endpoint oficial de player InnerTube (emula client Android)
      // Retorna captionTracks oficiais e URLs timedtext
      try {
        const playerRes = $http.send({
          url: 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'com.google.android.youtube/19.09.37 (Linux; U; Android 14) gzip',
            Origin: 'https://www.youtube.com',
          },
          body: JSON.stringify({
            context: {
              client: {
                clientName: 'ANDROID',
                clientVersion: '19.09.37',
                androidSdkVersion: 30,
                hl: 'pt',
                gl: 'BR',
              },
            },
            videoId: vid,
          }),
          timeout: 12,
        })

        const pData = playerRes.json || {}
        const captions = pData.captions || {}
        const trackRenderer = captions.playerCaptionsTracklistRenderer || {}
        const tracks = trackRenderer.captionTracks || []

        if (tracks.length > 0) {
          // Prioridade 1: português (pt, pt-BR), Prioridade 2: primeira legenda disponível
          let targetTrack = null
          for (let i = 0; i < tracks.length; i++) {
            const lc = (tracks[i].languageCode || '').toLowerCase()
            if (lc === 'pt' || lc === 'pt-br') {
              targetTrack = tracks[i]
              break
            }
          }
          if (!targetTrack) {
            targetTrack = tracks[0]
          }

          if (targetTrack && targetTrack.baseUrl) {
            // Tenta baixar timedtext em formato json3 ou xml padrão
            const tRes = $http.send({
              url: `${targetTrack.baseUrl}&fmt=json3`,
              method: 'GET',
              timeout: 10,
            })

            if (tRes.statusCode === 200 && tRes.json && Array.isArray(tRes.json.events)) {
              const events = tRes.json.events
              const lines = []
              for (let k = 0; k < events.length; k++) {
                const segs = events[k].segs || []
                let lineText = ''
                for (let s = 0; s < segs.length; s++) {
                  lineText += segs[s].utf8 || ''
                }
                const cleaned = lineText.replace(/\n/g, ' ').trim()
                if (cleaned) {
                  lines.push(cleaned)
                }
              }
              if (lines.length > 0) {
                return {
                  hasCaptions: true,
                  text: lines.join(' '),
                  language: targetTrack.languageCode || 'auto',
                }
              }
            } else {
              // Fallback para XML do timedtext
              const xmlRes = $http.send({
                url: targetTrack.baseUrl,
                method: 'GET',
                timeout: 10,
              })
              const rawXml = xmlRes.raw || ''
              if (rawXml && xmlRes.statusCode === 200) {
                // Extrai conteúdo das tags <text>...</text>
                const matches = rawXml.match(/<text[^>]*>([\s\S]*?)<\/text>/gi)
                if (matches && matches.length > 0) {
                  const xmlLines = []
                  for (let m = 0; m < matches.length; m++) {
                    const tagInner = matches[m].replace(/<[^>]+>/g, '')
                    const decoded = decodeHtml(tagInner).replace(/\n/g, ' ').trim()
                    if (decoded) {
                      xmlLines.push(decoded)
                    }
                  }
                  if (xmlLines.length > 0) {
                    return {
                      hasCaptions: true,
                      text: xmlLines.join(' '),
                      language: targetTrack.languageCode || 'auto',
                    }
                  }
                }
              }
            }
          }
        }
      } catch (innerErr) {
        console.log('[youtube_extract] InnerTube falhou para', vid, innerErr.message)
      }

      // Método 2: Scraping suave da página de exibição (watch?v=...) para achar captionTracks
      try {
        const watchRes = $http.send({
          url: `https://www.youtube.com/watch?v=${vid}`,
          method: 'GET',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
          },
          timeout: 12,
        })

        const html = watchRes.raw || ''
        const captionMatch = html.match(/"captionTracks":\s*(\[[^\]]+\])/)
        if (captionMatch) {
          const tracksJson = JSON.parse(captionMatch[1])
          if (tracksJson && tracksJson.length > 0) {
            let targetTrack = null
            for (let i = 0; i < tracksJson.length; i++) {
              const lc = (tracksJson[i].languageCode || '').toLowerCase()
              if (lc === 'pt' || lc === 'pt-br') {
                targetTrack = tracksJson[i]
                break
              }
            }
            if (!targetTrack) targetTrack = tracksJson[0]

            if (targetTrack && targetTrack.baseUrl) {
              const capRes = $http.send({
                url: targetTrack.baseUrl,
                method: 'GET',
                timeout: 10,
              })
              const raw = capRes.raw || ''
              const textMatches = raw.match(/<text[^>]*>([\s\S]*?)<\/text>/gi)
              if (textMatches && textMatches.length > 0) {
                const lines = []
                for (let k = 0; k < textMatches.length; k++) {
                  const cleaned = decodeHtml(textMatches[k].replace(/<[^>]+>/g, ''))
                    .replace(/\n/g, ' ')
                    .trim()
                  if (cleaned) lines.push(cleaned)
                }
                if (lines.length > 0) {
                  return {
                    hasCaptions: true,
                    text: lines.join(' '),
                    language: targetTrack.languageCode || 'auto',
                  }
                }
              }
            }
          }
        }
      } catch (watchErr) {
        console.log('[youtube_extract] Watch page fallback falhou para', vid, watchErr.message)
      }

      return {
        hasCaptions: false,
        text: '',
        language: '',
      }
    }

    const results = []

    for (let i = 0; i < selectedVideos.length; i++) {
      const v = selectedVideos[i]
      const vid = v.id
      if (!vid) continue

      try {
        let title = v.title || ''
        let description = v.description || ''
        let publishedAt = v.publishedAt || ''
        let originalUrl = v.url || `https://www.youtube.com/watch?v=${vid}`

        // Se faltar título ou descrição, busca na API de vídeos
        if (!title || !description) {
          try {
            const vRes = $http.send({
              url: `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${encodeURIComponent(vid)}&key=${encodeURIComponent(apiKey)}`,
              method: 'GET',
              timeout: 10,
            })
            const vData = vRes.json || {}
            if (vData.items && vData.items.length > 0) {
              const sn = vData.items[0].snippet || {}
              title = title || decodeHtml(sn.title || '')
              description = description || sn.description || ''
              publishedAt = publishedAt || sn.publishedAt || ''
            }
          } catch (_) {}
        }

        // Extrai transcrição
        const transcriptInfo = fetchTranscript(vid)

        results.push({
          id: vid,
          title: decodeHtml(title),
          description: description,
          publishedAt: publishedAt,
          url: originalUrl,
          thumbnail: v.thumbnail || '',
          hasCaptions: transcriptInfo.hasCaptions,
          transcript: transcriptInfo.text || '',
          language: transcriptInfo.language || '',
          status: 'success',
        })
      } catch (itemErr) {
        // Tolerância a falhas individuais: o erro de um vídeo não derruba os demais
        console.log('[youtube_extract] Erro ao processar vídeo individual:', vid, itemErr.message)
        results.push({
          id: vid,
          title: v.title || `Vídeo ${vid}`,
          description: v.description || '',
          publishedAt: v.publishedAt || '',
          url: v.url || `https://www.youtube.com/watch?v=${vid}`,
          thumbnail: v.thumbnail || '',
          hasCaptions: false,
          transcript: '',
          status: 'error',
          error: itemErr.message || 'Falha ao processar vídeo',
        })
      }
    }

    return e.json(200, {
      success: true,
      totalProcessed: results.length,
      extractedCount: results.filter((r) => r.hasCaptions).length,
      withoutCaptionsCount: results.filter((r) => !r.hasCaptions).length,
      results: results,
    })
  } catch (err) {
    console.log('[youtube_extract] Erro geral:', err.message)
    return e.json(500, { error: err.message || 'Erro interno ao extrair vídeos do YouTube.' })
  }
})
