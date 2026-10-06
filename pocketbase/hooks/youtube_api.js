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
        .replace(/&#(\d+);/g, (match, dec) => String.fromCharCode(dec))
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
        url:
          'https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=' +
          encodeURIComponent(videoId) +
          '&key=' +
          encodeURIComponent(apiKey),
        method: 'GET',
        timeout: 15,
      })

      if (videoRes.statusCode === 403) {
        const errJson = videoRes.json || {}
        const msg =
          (errJson.error && errJson.error.message) ||
          'Cota da API do YouTube excedida ou chave inválida.'
        return e.json(403, { error: 'Erro na API do YouTube: ' + msg })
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

      let thumbUrl = ''
      if (snip.thumbnails) {
        if (snip.thumbnails.medium && snip.thumbnails.medium.url) {
          thumbUrl = snip.thumbnails.medium.url
        } else if (snip.thumbnails.high && snip.thumbnails.high.url) {
          thumbUrl = snip.thumbnails.high.url
        } else if (snip.thumbnails.default && snip.thumbnails.default.url) {
          thumbUrl = snip.thumbnails.default.url
        }
      }

      const vResult = {
        id: videoId,
        title: decodeHtml(snip.title || ''),
        description: snip.description || '',
        publishedAt: snip.publishedAt || '',
        channelTitle: snip.channelTitle || '',
        channelId: snip.channelId || '',
        caption: cDetails.caption || 'false',
        hasCaption: hasCaptionFlag,
        thumbnail: thumbUrl,
        url: 'https://www.youtube.com/watch?v=' + videoId,
      }

      return e.json(200, {
        type: 'video',
        video: vResult,
        videos: [vResult],
        totalResults: 1,
      })
    }

    // 2. Se for canal: determinar channelId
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
        url:
          'https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&id=' +
          encodeURIComponent(channelId) +
          '&key=' +
          encodeURIComponent(apiKey),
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
        url:
          'https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&forHandle=' +
          encodeURIComponent(handle) +
          '&key=' +
          encodeURIComponent(apiKey),
        method: 'GET',
        timeout: 15,
      })
      const hJson = hRes.json || {}
      if (hJson.items && hJson.items.length > 0) {
        channelDetails = hJson.items[0]
      } else {
        // Fallback: search por canal
        const sRes = $http.send({
          url:
            'https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=' +
            encodeURIComponent(handle) +
            '&key=' +
            encodeURIComponent(apiKey) +
            '&maxResults=1',
          method: 'GET',
          timeout: 15,
        })
        const sJson = sRes.json || {}
        if (sJson.items && sJson.items.length > 0) {
          const foundChId =
            sJson.items[0].snippet.channelId || (sJson.items[0].id && sJson.items[0].id.channelId)
          if (foundChId) {
            const chRes2 = $http.send({
              url:
                'https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&id=' +
                encodeURIComponent(foundChId) +
                '&key=' +
                encodeURIComponent(apiKey),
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
        url:
          'https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&forUsername=' +
          encodeURIComponent(targetUser) +
          '&key=' +
          encodeURIComponent(apiKey),
        method: 'GET',
        timeout: 15,
      })
      const uJson = uRes.json || {}
      if (uJson.items && uJson.items.length > 0) {
        channelDetails = uJson.items[0]
      } else {
        // Search fallback
        const sRes = $http.send({
          url:
            'https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=' +
            encodeURIComponent(targetUser) +
            '&key=' +
            encodeURIComponent(apiKey) +
            '&maxResults=1',
          method: 'GET',
          timeout: 15,
        })
        const sJson = sRes.json || {}
        if (sJson.items && sJson.items.length > 0) {
          const foundChId =
            sJson.items[0].snippet.channelId || (sJson.items[0].id && sJson.items[0].id.channelId)
          if (foundChId) {
            const chRes2 = $http.send({
              url:
                'https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&id=' +
                encodeURIComponent(foundChId) +
                '&key=' +
                encodeURIComponent(apiKey),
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
        url:
          'https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=' +
          encodeURIComponent(cleanTerm) +
          '&key=' +
          encodeURIComponent(apiKey) +
          '&maxResults=1',
        method: 'GET',
        timeout: 15,
      })
      const sJson = sRes.json || {}
      if (sJson.items && sJson.items.length > 0) {
        const foundChId =
          sJson.items[0].snippet.channelId || (sJson.items[0].id && sJson.items[0].id.channelId)
        if (foundChId) {
          const chRes2 = $http.send({
            url:
              'https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&id=' +
              encodeURIComponent(foundChId) +
              '&key=' +
              encodeURIComponent(apiKey),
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

    let chThumbUrl = ''
    if (chSnippet.thumbnails) {
      if (chSnippet.thumbnails.medium && chSnippet.thumbnails.medium.url) {
        chThumbUrl = chSnippet.thumbnails.medium.url
      } else if (chSnippet.thumbnails.default && chSnippet.thumbnails.default.url) {
        chThumbUrl = chSnippet.thumbnails.default.url
      }
    }

    const channelInfo = {
      id: channelDetails.id,
      title: decodeHtml(chSnippet.title || ''),
      description: chSnippet.description || '',
      customUrl: chSnippet.customUrl || '',
      thumbnail: chThumbUrl,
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
    let playlistUrl =
      'https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=' +
      encodeURIComponent(uploadsPlaylistId) +
      '&maxResults=50&key=' +
      encodeURIComponent(apiKey)
    if (pageToken) {
      playlistUrl = playlistUrl + '&pageToken=' + encodeURIComponent(pageToken)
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

      let vThumb = ''
      if (pSnip.thumbnails) {
        if (pSnip.thumbnails.medium && pSnip.thumbnails.medium.url) {
          vThumb = pSnip.thumbnails.medium.url
        } else if (pSnip.thumbnails.high && pSnip.thumbnails.high.url) {
          vThumb = pSnip.thumbnails.high.url
        } else if (pSnip.thumbnails.default && pSnip.thumbnails.default.url) {
          vThumb = pSnip.thumbnails.default.url
        }
      }

      rawVideos.push({
        id: vid,
        title: decodeHtml(pSnip.title || ''),
        description: pSnip.description || '',
        publishedAt: pSnip.publishedAt || '',
        thumbnail: vThumb,
        url: 'https://www.youtube.com/watch?v=' + vid,
      })
      videoIdsToFetch.push(vid)
    }

    // Buscar contentDetails.caption em lote (videos?part=contentDetails&id=vid1,vid2,... - consome 1 unidade de cota para até 50 vídeos)
    const captionMap = {}
    if (videoIdsToFetch.length > 0) {
      try {
        const vBatchRes = $http.send({
          url:
            'https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=' +
            encodeURIComponent(videoIdsToFetch.join(',')) +
            '&maxResults=50&key=' +
            encodeURIComponent(apiKey),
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

    const videos = []
    for (let r = 0; r < rawVideos.length; r++) {
      const rv = rawVideos[r]
      const capVal = captionMap[rv.id] || 'false'
      videos.push({
        id: rv.id,
        title: rv.title,
        description: rv.description,
        publishedAt: rv.publishedAt,
        thumbnail: rv.thumbnail,
        url: rv.url,
        caption: capVal,
        hasCaption: capVal === 'true',
      })
    }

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

    // Parser auxiliar para baixar e decodificar timedtext a partir da baseUrl
    const parseTimedTextFromUrl = (baseUrl) => {
      if (!baseUrl) return ''

      // Tentativa A: json3
      try {
        const cleanBaseUrl = baseUrl.replace(/&fmt=\w+/g, '')
        const jRes = $http.send({
          url: cleanBaseUrl + '&fmt=json3',
          method: 'GET',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          },
          timeout: 10,
        })

        if (jRes.statusCode === 200 && jRes.json && Array.isArray(jRes.json.events)) {
          const events = jRes.json.events
          const lines = []
          for (let k = 0; k < events.length; k++) {
            const ev = events[k]
            const segs = ev.segs
            if (!segs || !Array.isArray(segs)) continue
            let lineText = ''
            for (let s = 0; s < segs.length; s++) {
              if (segs[s] && segs[s].utf8) {
                lineText += segs[s].utf8
              }
            }
            const cleaned = lineText.replace(/[\r\n\t]+/g, ' ').trim()
            if (cleaned) {
              lines.push(cleaned)
            }
          }
          if (lines.length > 0) {
            return decodeHtml(lines.join(' '))
          }
        }
      } catch (jErr) {
        console.log('[youtube_extract] json3 parse falhou:', jErr.message)
      }

      // Tentativa B: XML padrão (TTML / srv1)
      try {
        const cleanBaseUrl = baseUrl.replace(/&fmt=\w+/g, '')
        const xRes = $http.send({
          url: cleanBaseUrl,
          method: 'GET',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          },
          timeout: 10,
        })
        const rawXml = xRes.raw || ''
        if (xRes.statusCode === 200 && rawXml) {
          const matches = rawXml.match(/<text[^>]*>([\s\S]*?)<\/text>/gi)
          if (matches && matches.length > 0) {
            const xmlLines = []
            for (let m = 0; m < matches.length; m++) {
              const tagInner = matches[m].replace(/<[^>]+>/g, '')
              const decoded = decodeHtml(tagInner)
                .replace(/[\r\n\t]+/g, ' ')
                .trim()
              if (decoded) {
                xmlLines.push(decoded)
              }
            }
            if (xmlLines.length > 0) {
              return xmlLines.join(' ')
            }
          }

          // Tentativa B2: tags <p> do TTML (timed text xml)
          const pMatches = rawXml.match(/<p[^>]*>([\s\S]*?)<\/p>/gi)
          if (pMatches && pMatches.length > 0) {
            const pLines = []
            for (let pm = 0; pm < pMatches.length; pm++) {
              const tagInner = pMatches[pm].replace(/<[^>]+>/g, '')
              const decoded = decodeHtml(tagInner)
                .replace(/[\r\n\t]+/g, ' ')
                .trim()
              if (decoded) {
                pLines.push(decoded)
              }
            }
            if (pLines.length > 0) {
              return pLines.join(' ')
            }
          }
        }
      } catch (xErr) {
        console.log('[youtube_extract] XML parse falhou:', xErr.message)
      }

      return ''
    }

    // Helper interno para classificar e escolher a melhor legenda
    // Prioridade pedida:
    // 1. Português manual (kind != 'asr', pt/pt-BR)
    // 2. Português automática (kind == 'asr', pt/pt-BR)
    // 3. Qualquer manual (outro idioma)
    // 4. Qualquer automática (outro idioma)
    const pickBestTrack = (tracks) => {
      if (!tracks || !Array.isArray(tracks) || tracks.length === 0) return null

      let ptManual = null
      let ptAuto = null
      let otherManual = null
      let otherAuto = null

      for (let i = 0; i < tracks.length; i++) {
        const tr = tracks[i]
        if (!tr || !tr.baseUrl) continue

        const lc = (tr.languageCode || '').toLowerCase()
        const isPt = lc === 'pt' || lc === 'pt-br' || lc === 'pt-pt'
        const isAuto =
          tr.kind === 'asr' ||
          (typeof tr.vssId === 'string' && tr.vssId.indexOf('a.') === 0) ||
          (tr.name &&
            typeof tr.name.simpleText === 'string' &&
            tr.name.simpleText.toLowerCase().indexOf('auto') !== -1)

        if (isPt && !isAuto && !ptManual) {
          ptManual = tr
        } else if (isPt && isAuto && !ptAuto) {
          ptAuto = tr
        } else if (!isPt && !isAuto && !otherManual) {
          otherManual = tr
        } else if (!isPt && isAuto && !otherAuto) {
          otherAuto = tr
        }
      }

      return ptManual || ptAuto || otherManual || otherAuto || tracks[0]
    }

    // Helper que consulta o endpoint InnerTube com um cliente específico
    const requestInnerTubePlayer = (vid, clientConfig) => {
      try {
        const clientPayload = {
          clientName: clientConfig.clientName,
          clientVersion: clientConfig.clientVersion,
          hl: 'pt',
          gl: 'BR',
        }
        if (clientConfig.androidSdkVersion) {
          clientPayload.androidSdkVersion = clientConfig.androidSdkVersion
        }

        const requestBody = {
          context: {
            client: clientPayload,
          },
          videoId: vid,
        }

        const headers = {
          'Content-Type': 'application/json',
          Origin: 'https://www.youtube.com',
        }
        if (clientConfig.userAgent) {
          headers['User-Agent'] = clientConfig.userAgent
        }

        let endpointUrl = 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false'
        if (clientConfig.apiKey) {
          endpointUrl = endpointUrl + '&key=' + encodeURIComponent(clientConfig.apiKey)
        }

        const pRes = $http.send({
          url: endpointUrl,
          method: 'POST',
          headers: headers,
          body: JSON.stringify(requestBody),
          timeout: 12,
        })

        if (pRes.statusCode === 200 && pRes.json) {
          const pData = pRes.json
          const playStatus = (pData.playabilityStatus && pData.playabilityStatus.status) || ''
          const captionsObj = pData.captions || {}
          const tracklistRenderer = captionsObj.playerCaptionsTracklistRenderer || {}
          const captionTracks = tracklistRenderer.captionTracks || []

          return {
            status: playStatus,
            captionTracks: captionTracks,
            rawResponse: pData,
          }
        }
      } catch (callErr) {
        console.log(
          '[youtube_extract] InnerTube chamada (' +
            clientConfig.clientName +
            ') falhou para ' +
            vid +
            ':',
          callErr.message,
        )
      }
      return null
    }

    // Helper interno para obter legenda de um vídeo específico
    const fetchTranscript = (vid) => {
      // Método 1: ANDROID InnerTube moderno (20.10.38) sem chave e com chave pública de fallback
      const androidModern = requestInnerTubePlayer(vid, {
        clientName: 'ANDROID',
        clientVersion: '20.10.38',
        androidSdkVersion: 31,
        userAgent: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip',
      })

      let tracks = (androidModern && androidModern.captionTracks) || []

      // Método 2: ANDROID InnerTube estável (19.09.37)
      if (tracks.length === 0) {
        const androidStable = requestInnerTubePlayer(vid, {
          clientName: 'ANDROID',
          clientVersion: '19.09.37',
          androidSdkVersion: 30,
          userAgent: 'com.google.android.youtube/19.09.37 (Linux; U; Android 14) gzip',
        })
        tracks = (androidStable && androidStable.captionTracks) || []
      }

      // Método 3: ANDROID InnerTube com chave pública clássica do Android se ainda sem tracks
      if (tracks.length === 0) {
        const androidWithKey = requestInnerTubePlayer(vid, {
          clientName: 'ANDROID',
          clientVersion: '19.09.37',
          androidSdkVersion: 30,
          apiKey: 'AIzaSyA8eiZmM1FaDVjRy-df2KTyQ_vz_yYM39w',
          userAgent: 'com.google.android.youtube/19.09.37 (Linux; U; Android 14) gzip',
        })
        tracks = (androidWithKey && androidWithKey.captionTracks) || []
      }

      // Método 4: IOS InnerTube de fallback
      if (tracks.length === 0) {
        const iosPlayer = requestInnerTubePlayer(vid, {
          clientName: 'IOS',
          clientVersion: '19.09.3',
          userAgent: 'com.google.ios.youtube/19.09.3 (iPhone14,3; U; CPU iOS 17_0 like Mac OS X)',
        })
        tracks = (iosPlayer && iosPlayer.captionTracks) || []
      }

      // Se obtivemos tracks pelo InnerTube, tentar decodificar a legenda
      if (tracks.length > 0) {
        const bestTrack = pickBestTrack(tracks)
        if (bestTrack && bestTrack.baseUrl) {
          const text = parseTimedTextFromUrl(bestTrack.baseUrl)
          if (text && text.trim().length > 0) {
            return {
              hasCaptions: true,
              text: text.trim(),
              language: bestTrack.languageCode || 'pt',
            }
          }
        }
      }

      // Método 5: Fallback da página watch?v=... caso InnerTube direto não retorne
      try {
        const watchRes = $http.send({
          url: 'https://www.youtube.com/watch?v=' + vid,
          method: 'GET',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
          },
          timeout: 12,
        })

        const html = watchRes.raw || ''
        const captionMatch = html.match(/"captionTracks":\s*(\[[^\]]+\])/)
        if (captionMatch) {
          let tracksJson = []
          try {
            tracksJson = JSON.parse(captionMatch[1])
          } catch (_) {}

          if (tracksJson && tracksJson.length > 0) {
            const bestWatchTrack = pickBestTrack(tracksJson)
            if (bestWatchTrack && bestWatchTrack.baseUrl) {
              const text = parseTimedTextFromUrl(bestWatchTrack.baseUrl)
              if (text && text.trim().length > 0) {
                return {
                  hasCaptions: true,
                  text: text.trim(),
                  language: bestWatchTrack.languageCode || 'pt',
                }
              }
            }
          }
        }
      } catch (watchErr) {
        console.log(
          '[youtube_extract] Watch page fallback falhou para ' + vid + ':',
          watchErr.message,
        )
      }

      // Sem legenda de verdade: não inventar nada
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
        let originalUrl = v.url || 'https://www.youtube.com/watch?v=' + vid

        // Se faltar título ou descrição, busca na API de vídeos
        if (!title || !description) {
          try {
            const vRes = $http.send({
              url:
                'https://www.googleapis.com/youtube/v3/videos?part=snippet&id=' +
                encodeURIComponent(vid) +
                '&key=' +
                encodeURIComponent(apiKey),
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
        console.log(
          '[youtube_extract] Erro ao processar vídeo individual: ' + vid + ':',
          itemErr.message,
        )
        results.push({
          id: vid,
          title: v.title || 'Vídeo ' + vid,
          description: v.description || '',
          publishedAt: v.publishedAt || '',
          url: v.url || 'https://www.youtube.com/watch?v=' + vid,
          thumbnail: v.thumbnail || '',
          hasCaptions: false,
          transcript: '',
          status: 'error',
          error: itemErr.message || 'Falha ao processar vídeo',
        })
      }
    }

    const withCaps = []
    const withoutCaps = []
    for (let resIdx = 0; resIdx < results.length; resIdx++) {
      if (results[resIdx].hasCaptions) {
        withCaps.push(results[resIdx])
      } else {
        withoutCaps.push(results[resIdx])
      }
    }

    return e.json(200, {
      success: true,
      totalProcessed: results.length,
      extractedCount: withCaps.length,
      withoutCaptionsCount: withoutCaps.length,
      results: results,
    })
  } catch (err) {
    console.log('[youtube_extract] Erro geral:', err.message)
    return e.json(500, { error: err.message || 'Erro interno ao extrair vídeos do YouTube.' })
  }
})
