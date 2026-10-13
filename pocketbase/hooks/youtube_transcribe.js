// ============================================================
// YOUTUBE TRANSCREVER (sem legenda) — via Whisper na VPS
// Coleção youtube_transcripts: { url, video_id, title, status,
//   transcript, error, created_by, created, updated }
// Fluxo: POST /backend/v1/youtube/transcribe {url} cria registro
// 'pendente' → hook afterCreate enfileira comando na ponte VPS
// (Skip 56661, fila vps_commands) → frontend faz polling GET
// /backend/v1/youtube/transcripts → quando status 'concluido',
// botão salva na knowledge_base.
// ============================================================

routerAdd(
  'POST',
  '/backend/v1/youtube/transcribe',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) return e.unauthorizedError('Autenticação necessária.')

      const body = e.requestInfo().body || {}
      const col = $app.findCollectionByNameOrId('youtube_transcripts')

      // Suporte a lote: se enviado body.items ou body.videos (array)
      const batchItems = Array.isArray(body.items)
        ? body.items
        : Array.isArray(body.videos)
          ? body.videos
          : null

      if (batchItems && batchItems.length > 0) {
        // Limite de segurança de 10 por lote
        if (batchItems.length > 10) {
          return e.badRequestError(
            'Limite sugerido excedido: envie no máximo 10 vídeos por lote para não sobrecarregar a VPS.',
          )
        }

        const outList = []
        for (let i = 0; i < batchItems.length; i++) {
          const item = batchItems[i] || {}
          const itemUrl = (typeof item === 'string' ? item : item.url || item.id || '').trim()
          const itemTitle = (
            typeof item === 'object' && item.title ? String(item.title) : ''
          ).trim()

          const mMatch = itemUrl.match(
            /(?:watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
          )
          const vidId = mMatch ? mMatch[1] : /^[a-zA-Z0-9_-]{11}$/.test(itemUrl) ? itemUrl : ''
          if (!vidId) continue

          let ex = null
          try {
            const foundRecs = $app.findRecordsByFilter(
              'youtube_transcripts',
              'video_id = "' + vidId + '"',
              '-created',
              1,
              0,
            )
            if (foundRecs && foundRecs.length > 0) ex = foundRecs[0]
          } catch (_) {}

          if (ex) {
            const st = ex.getString('status')
            if (st === 'erro') {
              ex.set('status', 'pendente')
              ex.set('error', '')
              ex.set('transcript', '')
              if (itemTitle && !ex.getString('title')) {
                ex.set('title', itemTitle.slice(0, 200))
              }
              $app.save(ex)
              outList.push({
                id: ex.id,
                video_id: vidId,
                status: 'pendente',
                existed: false,
                title: ex.getString('title'),
              })
            } else {
              outList.push({
                id: ex.id,
                video_id: vidId,
                status: st,
                existed: true,
                title: ex.getString('title'),
                transcript: ex.getString('transcript'),
              })
            }
          } else {
            const newRec = new Record(col)
            newRec.set('url', 'https://www.youtube.com/watch?v=' + vidId)
            newRec.set('video_id', vidId)
            newRec.set('status', 'pendente')
            newRec.set('created_by', auth.id)
            if (itemTitle) {
              newRec.set('title', itemTitle.slice(0, 200))
            }
            $app.save(newRec)
            outList.push({
              id: newRec.id,
              video_id: vidId,
              status: 'pendente',
              existed: false,
              title: itemTitle || 'Vídeo ' + vidId,
            })
          }
        }

        return e.json(200, {
          ok: true,
          batch: true,
          count: outList.length,
          items: outList,
        })
      }

      // Vídeo individual
      const rawUrl = (body.url || '').trim()
      const givenTitle = (body.title || '').trim()
      const m = rawUrl.match(
        /(?:watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
      )
      const videoId = m ? m[1] : /^[a-zA-Z0-9_-]{11}$/.test(rawUrl) ? rawUrl : ''
      if (!videoId) {
        return e.badRequestError('Informe uma URL válida de vídeo do YouTube.')
      }

      // duplicado? devolve o existente (e se estiver em erro, REENVIA: reseta pra pendente)
      let existing = null
      try {
        const recs = $app.findRecordsByFilter(
          'youtube_transcripts',
          'video_id = "' + videoId + '"',
          '-created',
          1,
          0,
        )
        if (recs && recs.length > 0) existing = recs[0]
      } catch (_) {}

      const force = body.force === true || body.force === 'true'
      if (existing) {
        const st = existing.getString('status')
        if (st === 'erro' || (force && st === 'concluido')) {
          existing.set('status', 'pendente')
          existing.set('error', '')
          existing.set('transcript', '')
          if (givenTitle && !existing.getString('title')) {
            existing.set('title', givenTitle.slice(0, 200))
          }
          $app.save(existing)
          return e.json(200, { ok: true, id: existing.id, status: 'pendente', existed: false })
        }
        return e.json(200, {
          ok: true,
          id: existing.id,
          status: st,
          title: existing.getString('title'),
          transcript: existing.getString('transcript'),
          existed: true,
        })
      }

      const rec = new Record(col)
      rec.set('url', 'https://www.youtube.com/watch?v=' + videoId)
      rec.set('video_id', videoId)
      rec.set('status', 'pendente')
      rec.set('created_by', auth.id)
      if (givenTitle) {
        rec.set('title', givenTitle.slice(0, 200))
      }
      $app.save(rec)
      return e.json(200, { ok: true, id: rec.id, status: 'pendente', existed: false })
    } catch (err) {
      return e.json(500, { ok: false, error: err.message || 'Erro ao solicitar transcrição.' })
    }
  },
  $apis.requireAuth(),
)

// RESET interno (só com token da ponte): volta um registro pra 'pendente'
// limpo — usado para re-transcrever em PT quando saiu em idioma errado
routerAdd('POST', '/backend/v1/youtube/transcripts/reset-by-video', (e) => {
  const info = e.requestInfo()
  const TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
  const hs = info.headers || {}
  let tk = ''
  for (const k in hs) {
    if (String(k).toLowerCase().replace(/_/g, '-') === 'x-bridge-token') {
      tk = hs[k]
      break
    }
  }
  if (!TOKEN || tk !== TOKEN) return e.json(403, { ok: false, error: 'token inválido' })
  const body = info.body || {}
  const vid = (body.video_id || '').trim()
  if (!vid) return e.badRequestError('video_id obrigatório.')
  let rec = null
  try {
    const recs = $app.findRecordsByFilter(
      'youtube_transcripts',
      'video_id = "' + vid + '"',
      '-created',
      1,
      0,
    )
    if (recs && recs.length > 0) rec = recs[0]
  } catch (_) {}
  if (!rec) return e.notFoundError('Registro não encontrado.')
  rec.set('transcript', '')
  rec.set('status', 'pendente')
  rec.set('error', '')
  $app.save(rec)
  return e.json(200, { ok: true, id: rec.id, status: 'pendente' })
})

routerAdd(
  'GET',
  '/backend/v1/youtube/transcripts',
  (e) => {
    try {
      if (!e.auth) return e.unauthorizedError('Autenticação necessária.')
      const recs = $app.findRecordsByFilter('youtube_transcripts', '', '-created', 50, 0)
      const out = []
      for (let i = 0; i < recs.length; i++) {
        const r = recs[i]
        out.push({
          id: r.id,
          url: r.getString('url'),
          video_id: r.getString('video_id'),
          title: r.getString('title'),
          status: r.getString('status'),
          transcript: r.getString('transcript'),
          error: r.getString('error'),
          created: r.getString('created'),
        })
      }
      return e.json(200, { ok: true, items: out })
    } catch (err) {
      return e.json(500, { ok: false, error: err.message || 'Erro ao listar transcrições.' })
    }
  },
  $apis.requireAuth(),
)

// PARAR: cancela uma transcrição em andamento (marca ERRO_FINAL e
// mata os processos do vídeo na VPS por melhor esforço)
routerAdd(
  'POST',
  '/backend/v1/youtube/transcripts/{id}/cancel',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) return e.unauthorizedError('Autenticação necessária.')
      const id = e.request.pathValue('id')
      let rec
      try {
        rec = $app.findRecordById('youtube_transcripts', id)
      } catch (_) {
        return e.notFoundError('Transcrição não encontrada.')
      }
      const st = rec.getString('status')
      if (st === 'concluido') {
        return e.badRequestError('Já concluído — nada para parar.')
      }

      let tituloReal = rec.getString('title') || ''
      if (
        tituloReal.indexOf('cmd:') === 0 ||
        tituloReal.indexOf('read:') === 0 ||
        tituloReal.indexOf('wait|') === 0 ||
        tituloReal.indexOf('coleta|') === 0
      ) {
        tituloReal = tituloReal.split('|')[1] || ''
      }
      rec.set('status', 'erro')
      rec.set('error', 'ERRO_FINAL|Cancelado por você.')
      if (tituloReal) rec.set('title', tituloReal)
      $app.save(rec)

      // melhor esforço: matar os processos deste vídeo na VPS
      try {
        const TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
        const BASE = ($secrets.get('FINANCEIRO_BACKEND_URL') || '').replace(/\/$/, '')
        if (TOKEN && BASE) {
          $http.send({
            url: BASE + '/backend/v1/vps/queue',
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Bridge-Token': TOKEN },
            body: JSON.stringify({
              comando:
                "pkill -f 'yt_" +
                rec.getString('video_id') +
                "' 2>/dev/null; pkill -f 'watch?v=" +
                rec.getString('video_id') +
                "' 2>/dev/null; echo CANCELADO",
            }),
            timeout: 15,
          })
        }
      } catch (_) {}

      return e.json(200, { ok: true, id: rec.id, status: 'erro' })
    } catch (err) {
      return e.json(500, { ok: false, error: err.message || 'Erro ao cancelar.' })
    }
  },
  $apis.requireAuth(),
)

// EXCLUIR INDIVIDUAL: Remove o registro da fila de transcrição e
// também qualquer registro correspondente salvo na Base de Conhecimento (knowledge_base),
// além de tentar matar processos da VPS se ainda estivesse ativo.
routerAdd(
  'DELETE',
  '/backend/v1/youtube/transcripts/{id}',
  (e) => {
    try {
      var auth = e.auth
      if (!auth) return e.unauthorizedError('Autenticação necessária.')
      var id = e.request.pathValue('id')
      var rec
      try {
        rec = $app.findRecordById('youtube_transcripts', id)
      } catch (_) {
        return e.notFoundError('Transcrição não encontrada.')
      }

      var videoId = rec.getString('video_id')
      var videoUrl = rec.getString('url')
      var st = rec.getString('status')

      // 1. Se estava em andamento, tenta parar processos na VPS (melhor esforço)
      if (st === 'pendente' || st === 'transcrevendo' || st === 'coletando') {
        try {
          var TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
          var BASE = ($secrets.get('FINANCEIRO_BACKEND_URL') || '').replace(/\/$/, '')
          if (TOKEN && BASE && videoId) {
            $http.send({
              url: BASE + '/backend/v1/vps/queue',
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-Bridge-Token': TOKEN },
              body: JSON.stringify({
                comando:
                  "pkill -f 'yt_" +
                  videoId +
                  "' 2>/dev/null; pkill -f 'watch?v=" +
                  videoId +
                  "' 2>/dev/null; rm -f /tmp/yt_" +
                  videoId +
                  '.mp3 /tmp/yt_' +
                  videoId +
                  '.txt /tmp/yt_' +
                  videoId +
                  '.log; echo CANCELADO_E_LIMPO',
              }),
              timeout: 15,
            })
          }
        } catch (_) {}
      }

      // 2. Remove registro(s) da knowledge_base vinculados a este vídeo (pela URL)
      try {
        if (videoUrl) {
          var kbRecs = $app.findRecordsByFilter(
            'knowledge_base',
            'url = "' + videoUrl + '"',
            '-created',
            50,
            0,
          )
          for (var k = 0; k < kbRecs.length; k++) {
            try {
              $app.delete(kbRecs[k])
            } catch (_) {}
          }
        }
      } catch (_) {}

      // 3. Exclui o próprio registro de youtube_transcripts
      $app.delete(rec)

      return e.json(200, { ok: true, id: id, deleted: true })
    } catch (err) {
      return e.json(500, { ok: false, error: err.message || 'Erro ao excluir transcrição.' })
    }
  },
  $apis.requireAuth(),
)

// EXCLUIR EM LOTE: Remove múltiplos itens da fila e seus registros salvos na base
routerAdd(
  'POST',
  '/backend/v1/youtube/transcripts/batch-delete',
  (e) => {
    try {
      var auth = e.auth
      if (!auth) return e.unauthorizedError('Autenticação necessária.')
      var body = e.requestInfo().body || {}
      var ids = Array.isArray(body.ids) ? body.ids : []
      if (!ids || ids.length === 0) {
        return e.badRequestError('Nenhum id informado para exclusão.')
      }

      var deletedCount = 0
      var TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
      var BASE = ($secrets.get('FINANCEIRO_BACKEND_URL') || '').replace(/\/$/, '')

      for (var i = 0; i < ids.length; i++) {
        var id = ids[i]
        if (!id) continue
        var rec = null
        try {
          rec = $app.findRecordById('youtube_transcripts', id)
        } catch (_) {
          continue
        }

        var videoId = rec.getString('video_id')
        var videoUrl = rec.getString('url')
        var st = rec.getString('status')

        // Mata processo da VPS se estiver ativo
        if (st === 'pendente' || st === 'transcrevendo' || st === 'coletando') {
          try {
            if (TOKEN && BASE && videoId) {
              $http.send({
                url: BASE + '/backend/v1/vps/queue',
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Bridge-Token': TOKEN },
                body: JSON.stringify({
                  comando:
                    "pkill -f 'yt_" +
                    videoId +
                    "' 2>/dev/null; pkill -f 'watch?v=" +
                    videoId +
                    "' 2>/dev/null; rm -f /tmp/yt_" +
                    videoId +
                    '.mp3 /tmp/yt_' +
                    videoId +
                    '.txt /tmp/yt_' +
                    videoId +
                    '.log; echo CANCELADO_E_LIMPO',
                }),
                timeout: 10,
              })
            }
          } catch (_) {}
        }

        // Remove da knowledge_base se salvo
        try {
          if (videoUrl) {
            var kbRecs = $app.findRecordsByFilter(
              'knowledge_base',
              'url = "' + videoUrl + '"',
              '-created',
              50,
              0,
            )
            for (var k = 0; k < kbRecs.length; k++) {
              try {
                $app.delete(kbRecs[k])
              } catch (_) {}
            }
          }
        } catch (_) {}

        // Exclui youtube_transcripts
        try {
          $app.delete(rec)
          deletedCount++
        } catch (_) {}
      }

      return e.json(200, { ok: true, deletedCount: deletedCount })
    } catch (err) {
      return e.json(500, { ok: false, error: err.message || 'Erro ao excluir lote.' })
    }
  },
  $apis.requireAuth(),
)
