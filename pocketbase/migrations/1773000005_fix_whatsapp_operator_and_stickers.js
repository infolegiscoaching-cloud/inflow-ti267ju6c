/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    // 1. Limpar e corrigir registros corrompidos com operator_name '[Mensagem' ou '[Documento recebido' ou '[Foto recebida'
    try {
      const corruptRecords = app.findRecordsByFilter(
        'whatsapp_messages',
        'operator_name ~ "["',
        '-created',
        500,
        0,
      )

      for (const rec of corruptRecords) {
        const rawOp = rec.getString('operator_name') || ''
        const opUser = rec.getString('operator_user') || ''
        const text = rec.getString('text') || ''

        let correctedOp = ''
        // Se tiver operator_user associado, tentar buscar o nome do usuário
        if (opUser) {
          try {
            const userRec = app.findRecordById('users', opUser)
            if (userRec) {
              correctedOp = userRec.getString('name') || ''
            }
          } catch (_) {}
        }

        // Se ainda não achou, tentar extrair nome do texto (ex: "Bianca: ...")
        if (!correctedOp && text) {
          const match = text.match(/^([A-Za-zÀ-ÖØ-öø-ÿ]{2,20}):\s*/)
          if (match && !match[1].startsWith('[')) {
            correctedOp = match[1]
          }
        }

        if (!correctedOp) {
          // Fallback para Atendente (Celular)
          correctedOp = 'Atendente (Celular)'
        }

        rec.set('operator_name', correctedOp)
        app.save(rec)
      }
    } catch (err) {
      console.log('[migration 1773000005] Erro ao corrigir operator_name corrompidos:', err)
    }

    // 2. Corrigir registros de stickers que ficaram salvos como texto '[Mensagem: stickerMessage]'
    try {
      const stickerRecords = app.findRecordsByFilter(
        'whatsapp_messages',
        'text ~ "stickerMessage"',
        '-created',
        500,
        0,
      )

      for (const rec of stickerRecords) {
        rec.set('media_type', 'image')
        if (!rec.getString('media_mime')) {
          rec.set('media_mime', 'image/webp')
        }
        if (!rec.getString('media_filename')) {
          rec.set('media_filename', 'sticker_' + rec.id + '.webp')
        }
        rec.set('text', '[Figurinha]')
        app.save(rec)
      }
    } catch (err) {
      console.log('[migration 1773000005] Erro ao corrigir figurinhas:', err)
    }
  },
  (app) => {
    // Reversão no-op idempotente
  },
)
