// ============================================================
// Salva transcrição concluída na Base de Conhecimento:
// POST /backend/v1/knowledge/from-transcript { transcript_id }
// → cria knowledge_base (type 'documento' não serve: é file;
// usar type 'link' com url do vídeo e indexed_content pronto)
// ============================================================

routerAdd(
  'POST',
  '/backend/v1/knowledge/from-transcript',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) return e.unauthorizedError('Autenticação necessária.')

      const body = e.requestInfo().body || {}
      const tid = (body.transcript_id || '').trim()
      if (!tid) return e.badRequestError('transcript_id obrigatório.')

      const tr = $app.findRecordById('youtube_transcripts', tid)
      const transcript = tr.getString('transcript') || ''
      if (tr.getString('status') !== 'concluido' || transcript.length < 20) {
        return e.badRequestError('Transcrição ainda não está pronta.')
      }

      // já salvo? (mesma url)
      let existing = null
      try {
        const found = $app.findRecordsByFilter(
          'knowledge_base',
          'url = "' + tr.getString('url') + '"',
          '-created',
          1,
          0,
        )
        if (found && found.length > 0) existing = found[0]
      } catch (_) {}

      if (existing) {
        existing.set('indexed_content', transcript.slice(0, 25000))
        existing.set('indexed_status', 'indexado')
        existing.set('indexed_at', new Date().toISOString())
        $app.save(existing)
        return e.json(200, { ok: true, id: existing.id, updated: true })
      }

      const col = $app.findCollectionByNameOrId('knowledge_base')
      const rec = new Record(col)
      rec.set(
        'title',
        'Transcrição YouTube: ' + (tr.getString('title') || tr.getString('video_id')),
      )
      rec.set('type', 'link')
      rec.set('url', tr.getString('url'))
      rec.set(
        'description',
        'Transcrição automática (Whisper) do vídeo do YouTube. Vídeo: ' + tr.getString('url'),
      )
      rec.set('sector', 'Geral')
      rec.set('is_active', true)
      rec.set('indexed_content', transcript.slice(0, 25000))
      rec.set('indexed_status', 'indexado')
      rec.set('indexed_at', new Date().toISOString())
      $app.save(rec)
      return e.json(200, { ok: true, id: rec.id, created: true })
    } catch (err) {
      return e.json(500, { ok: false, error: err.message || 'Erro ao salvar na base.' })
    }
  },
  $apis.requireAuth(),
)
