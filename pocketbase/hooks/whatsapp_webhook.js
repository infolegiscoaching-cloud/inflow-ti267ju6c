routerAdd('GET', '/backend/v1/whatsapp/webhook', (e) => {
  try {
    const mode = e.requestInfo().query['hub.mode'] || ''
    const token = e.requestInfo().query['hub.verify_token'] || ''
    const challenge = e.requestInfo().query['hub.challenge'] || ''

    if (mode === 'subscribe') {
      // Verificar se bate com o token de algum dos números cadastrados ou fallback padrão
      const numbers = $app.findRecordsByFilter(
        'whatsapp_numbers',
        `webhook_verify_token = "${token}"`,
        '-created',
        1,
        0,
      )

      if ((numbers && numbers.length > 0) || token === 'inflow_wa_webhook_token_2026') {
        return e.string(200, challenge)
      }
    }

    return e.string(403, 'Forbidden')
  } catch (err) {
    return e.string(500, err.message || 'Error')
  }
})

routerAdd('POST', '/backend/v1/whatsapp/webhook', (e) => {
  try {
    const body = e.requestInfo().body || {}

    if (body.object !== 'whatsapp_business_account') {
      return e.json(200, { status: 'ignored' })
    }

    const entries = body.entry || []
    const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')

    for (const entry of entries) {
      const changes = entry.changes || []
      for (const change of changes) {
        const value = change.value || {}
        const metadata = value.metadata || {}
        const phoneNumberId = metadata.phone_number_id || ''

        // Identificar o número da empresa no sistema pelo phone_number_id ou display_phone_number
        let targetNumber = null
        if (phoneNumberId) {
          const matches = $app.findRecordsByFilter(
            'whatsapp_numbers',
            `phone_number_id = "${phoneNumberId}"`,
            '-created',
            1,
            0,
          )
          if (matches && matches.length > 0) {
            targetNumber = matches[0]
          }
        }

        // Se não encontrou por phone_number_id, tenta pelo primeiro número se só tiver 1 conectado
        if (!targetNumber) {
          const fallbackList = $app.findRecordsByFilter(
            'whatsapp_numbers',
            'status = "conectado"',
            '-created',
            1,
            0,
          )
          if (fallbackList && fallbackList.length > 0) {
            targetNumber = fallbackList[0]
          }
        }

        const targetSector = targetNumber ? targetNumber.getString('sector') : 'Administrativo'
        const targetNumberId = targetNumber ? targetNumber.id : ''

        // 1. Processar mensagens recebidas (inbound)
        const messages = value.messages || []
        const contacts = value.contacts || []

        for (const msg of messages) {
          const from = msg.from || ''
          const wamId = msg.id || ''

          // Encontrar nome do contato no payload do WhatsApp se disponível
          let contactName = ''
          for (const c of contacts) {
            if (c.wa_id === from && c.profile && c.profile.name) {
              contactName = c.profile.name
              break
            }
          }

          let textContent = ''
          if (msg.type === 'text' && msg.text && msg.text.body) {
            textContent = msg.text.body
          } else if (msg.type === 'image') {
            textContent = '[Foto recebida]'
          } else if (msg.type === 'audio') {
            textContent = '[Áudio recebido]'
          } else if (msg.type === 'document') {
            textContent = `[Documento recebido: ${msg.document?.filename || 'arquivo'}]`
          } else {
            textContent = `[Mensagem recebida: ${msg.type || 'conteúdo'}]`
          }

          // Evitar duplicidade pelo wamId
          if (wamId) {
            const existing = $app.findRecordsByFilter(
              'whatsapp_messages',
              `wam_id = "${wamId}"`,
              '-created',
              1,
              0,
            )
            if (existing && existing.length > 0) {
              continue
            }
          }

          if (targetNumberId && textContent) {
            const newRecord = new Record(msgCol)
            newRecord.set('whatsapp_number', targetNumberId)
            newRecord.set('sector', targetSector)
            newRecord.set('direction', 'inbound')
            newRecord.set('contact_number', from)
            newRecord.set('contact_name', contactName)
            newRecord.set('text', textContent)
            newRecord.set('wam_id', wamId)
            newRecord.set('delivery_status', 'received')
            $app.save(newRecord)
          }
        }

        // 2. Processar atualizações de status de entrega (sent, delivered, read, failed)
        const statuses = value.statuses || []
        for (const st of statuses) {
          const stWamId = st.id || ''
          const stStatus = st.status || '' // 'sent', 'delivered', 'read', 'failed'
          if (stWamId && stStatus) {
            const msgs = $app.findRecordsByFilter(
              'whatsapp_messages',
              `wam_id = "${stWamId}"`,
              '-created',
              1,
              0,
            )
            if (msgs && msgs.length > 0) {
              const m = msgs[0]
              m.set('delivery_status', stStatus)
              if (stStatus === 'failed' && st.errors && st.errors[0]) {
                m.set('error_message', st.errors[0].message || 'Falha na entrega')
              }
              $app.save(m)
            }
          }
        }
      }
    }

    return e.json(200, { status: 'success' })
  } catch (err) {
    return e.json(500, { error: err.message || 'Webhook processing error' })
  }
})
