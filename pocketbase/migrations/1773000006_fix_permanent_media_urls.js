/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    // Atualiza mensagens que já possuem media_file salvo mas media_url ainda aponta para .enc / mmg
    try {
      const existingMediaMsgs = app.findRecordsByFilter(
        'whatsapp_messages',
        "media_file != '' && (media_url ~ 'enc' || media_url ~ 'mmg.whatsapp.net')",
        '-created',
        500,
        0,
      )

      let fixedCount = 0
      for (const msg of existingMediaMsgs) {
        const file = msg.getString('media_file')
        if (file) {
          msg.set('media_url', `/api/files/whatsapp_messages/${msg.id}/${encodeURIComponent(file)}`)
          app.save(msg)
          fixedCount++
        }
      }
      console.log(
        `[migration 1773000006] Atualizadas ${fixedCount} mensagens com media_url permanente.`,
      )
    } catch (err) {
      console.log('[migration 1773000006] Erro ao corrigir media_url:', err.message)
    }
  },
  (app) => {
    // Revert opcional
  },
)
