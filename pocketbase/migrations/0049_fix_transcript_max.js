/// <reference path="../pb_data/types.d.ts" />
// Fix: campo 'transcript' foi criado com max 5000 (limite default) —
// transcrições longas (24k+) falhavam ao salvar. Amplia para 2MB.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('youtube_transcripts')
    let f = null
    try {
      f = col.fields.getByName('transcript')
    } catch (_) {
      try {
        f = col.fields.GetByName('transcript')
      } catch (_) {}
    }
    if (f) {
      f.max = 2000000
      app.save(col)
      console.log('[0049] transcript.max ampliado para 2000000')
    } else {
      console.error('[0049] campo transcript não encontrado')
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('youtube_transcripts')
    let f = null
    try {
      f = col.fields.getByName('transcript')
    } catch (_) {
      try {
        f = col.fields.GetByName('transcript')
      } catch (_) {}
    }
    if (f) {
      f.max = 5000
      app.save(col)
    }
  },
)
