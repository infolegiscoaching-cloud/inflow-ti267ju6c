/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    // 1. Adicionar campos de vCard e Quote/Reply na coleção whatsapp_messages
    try {
      const msgCol = app.findCollectionByNameOrId('whatsapp_messages')

      if (!msgCol.fields.getByName('vcard_name')) {
        msgCol.fields.add(
          new TextField({
            name: 'vcard_name',
            required: false,
          }),
        )
      }

      if (!msgCol.fields.getByName('vcard_phone')) {
        msgCol.fields.add(
          new TextField({
            name: 'vcard_phone',
            required: false,
          }),
        )
      }

      if (!msgCol.fields.getByName('vcard_raw')) {
        msgCol.fields.add(
          new TextField({
            name: 'vcard_raw',
            required: false,
          }),
        )
      }

      if (!msgCol.fields.getByName('quoted_message_id')) {
        msgCol.fields.add(
          new TextField({
            name: 'quoted_message_id',
            required: false,
          }),
        )
      }

      if (!msgCol.fields.getByName('quoted_text')) {
        msgCol.fields.add(
          new TextField({
            name: 'quoted_text',
            required: false,
          }),
        )
      }

      if (!msgCol.fields.getByName('quoted_sender_name')) {
        msgCol.fields.add(
          new TextField({
            name: 'quoted_sender_name',
            required: false,
          }),
        )
      }

      app.save(msgCol)
    } catch (err) {
      console.log(
        '[migration 1773000008] Erro ao adicionar novos campos em whatsapp_messages:',
        err,
      )
    }

    // 2. Limpar mensagens inbound gravadas com operator_name ou operator_user indevidos
    try {
      const inboundWithOp = app.findRecordsByFilter(
        'whatsapp_messages',
        'direction = "inbound" && (operator_name != "" || operator_user != "")',
        '-created',
        500,
        0,
      )

      for (const rec of inboundWithOp) {
        rec.set('operator_name', '')
        rec.set('operator_user', '')
        app.save(rec)
      }
    } catch (err) {
      console.log('[migration 1773000008] Erro ao limpar inbound com operator_name:', err)
    }

    // 3. Limpar operator_name corrompidos nas mensagens (como "[Mensagem", "[Documento", "[Foto")
    try {
      const corruptOps = app.findRecordsByFilter(
        'whatsapp_messages',
        'operator_name ~ "["',
        '-created',
        500,
        0,
      )
      for (const rec of corruptOps) {
        rec.set('operator_name', '')
        app.save(rec)
      }
    } catch (err) {
      console.log('[migration 1773000008] Erro ao limpar operator_name corrompidos:', err)
    }

    // 4. Limpar current_operator_name corrompido em whatsapp_conversations
    try {
      const corruptConvs = app.findRecordsByFilter(
        'whatsapp_conversations',
        'current_operator_name ~ "["',
        '-created',
        500,
        0,
      )
      for (const conv of corruptConvs) {
        conv.set('current_operator_name', '')
        app.save(conv)
      }
    } catch (err) {
      console.log('[migration 1773000008] Erro ao limpar convs corrompidas:', err)
    }
  },
  (app) => {
    // Reversão no-op
  },
)
