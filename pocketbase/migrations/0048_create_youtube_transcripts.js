// Migração: coleção youtube_transcripts — transcrições Whisper (vídeos sem legenda)
migrate(
  (app) => {
    const col = new Collection({
      name: 'youtube_transcripts',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""',
      updateRule: null,
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        { name: 'url', type: 'url', required: true },
        { name: 'video_id', type: 'text', required: true, max: 20 },
        { name: 'title', type: 'text', required: false, max: 200 },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['pendente', 'transcrevendo', 'coletando', 'concluido', 'erro'],
          maxSelect: 1,
        },
        { name: 'transcript', type: 'text', required: false, maxSize: 2000000, system: false },
        // NOTA: maxSize 2MB; o limite real do PocketBase para text é alto — se ainda falhar,
        // a coleta trunca em 5000 abaixo. Preferimos manter o campo grande para textos longos.
        { name: 'error', type: 'text', required: false, max: 1000 },
        {
          name: 'created_by',
          type: 'relation',
          collectionId: app.findCollectionByNameOrId('users').id,
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_yt_tr_video ON youtube_transcripts (video_id)',
        'CREATE INDEX idx_yt_tr_status ON youtube_transcripts (status)',
      ],
    })
    app.save(col)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('youtube_transcripts')
      app.delete(col)
    } catch (_) {}
  },
)
