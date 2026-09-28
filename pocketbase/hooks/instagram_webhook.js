routerAdd('GET', '/backend/v1/instagram/webhook', (e) => {
  try {
    const query = e.requestInfo().query || {}
    const mode = query['hub.mode'] || ''
    const token = query['hub.verify_token'] || ''
    const challenge = query['hub.challenge'] || ''

    if (mode === 'subscribe') {
      const channels = $app.findRecordsByFilter(
        'instagram_channels',
        `webhook_verify_token = "${token}"`,
        '-created',
        1,
        0,
      )

      if (
        (channels && channels.length > 0) ||
        token === 'inflow_ig_webhook_token_2026' ||
        token === 'inflow_wa_webhook_token_2026'
      ) {
        return e.string(200, challenge)
      }
    }

    return e.string(200, 'Instagram Webhook OK')
  } catch (err) {
    return e.string(500, err.message || 'Error')
  }
})

routerAdd('POST', '/backend/v1/instagram/webhook', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const msgCol = $app.findCollectionByNameOrId('instagram_messages')
    const leadsCol = $app.findCollectionByNameOrId('leads')

    // Localizar canal do Instagram configurado (ou primeiro ativo/existente)
    let targetChannel = null
    const channels = $app.findRecordsByFilter('instagram_channels', '', '-created', 1, 0)
    if (channels && channels.length > 0) {
      targetChannel = channels[0]
    }

    const channelId = targetChannel ? targetChannel.id : ''
    const channelSector = targetChannel ? targetChannel.getString('sector') || 'Cursos' : 'Cursos'
    const nowIso = new Date().toISOString()

    // =========================================================================
    // 1. FORMATO EVOLUTION API / INSTAGRAM TYPE (event === 'messages.upsert' ou similar)
    // =========================================================================
    const isEvolutionEvent =
      body.event === 'messages.upsert' ||
      body.event === 'MESSAGES_UPSERT' ||
      body.event === 'messages.update' ||
      Boolean(body.instance && body.data)

    if (isEvolutionEvent) {
      const data = body.data || {}
      const key = data.key || {}
      if (key.fromMe === true) {
        return e.json(200, { status: 'ignored_outbound' })
      }

      const remoteJid = key.remoteJid || data.remoteJid || ''
      if (remoteJid.includes('@g.us') || remoteJid.includes('status@broadcast')) {
        return e.json(200, { status: 'ignored_group_or_status' })
      }

      // No Instagram via gateway, remoteJid ou pushName
      let senderId = remoteJid.replace('@s.whatsapp.net', '').replace('@instagram.net', '').trim()
      const mid = key.id || data.id || ''
      const pushName = data.pushName || data.name || senderId
      let username = senderId.startsWith('@') ? senderId : `@${senderId}`

      let textContent = ''
      const messageObj = data.message || {}
      if (messageObj.conversation) {
        textContent = messageObj.conversation
      } else if (messageObj.extendedTextMessage && messageObj.extendedTextMessage.text) {
        textContent = messageObj.extendedTextMessage.text
      } else if (data.messageBody) {
        textContent = data.messageBody
      } else if (messageObj.imageMessage) {
        textContent = `[Foto recebida no Direct: ${messageObj.imageMessage.caption || ''}]`.trim()
      } else if (messageObj.audioMessage) {
        textContent = '[Áudio recebido no Direct]'
      } else if (data.messageType) {
        textContent = `[Mensagem Instagram: ${data.messageType}]`
      }

      if (!textContent) {
        return e.json(200, { status: 'empty_message' })
      }

      // Evitar duplicidade pelo mid
      if (mid) {
        const existing = $app.findRecordsByFilter(
          'instagram_messages',
          `mid = "${mid}"`,
          '-created',
          1,
          0,
        )
        if (existing && existing.length > 0) {
          return e.json(200, { status: 'already_processed' })
        }
      }

      // Salvar mensagem no histórico do Instagram
      const newMsg = new Record(msgCol)
      if (channelId) {
        newMsg.set('instagram_channel', channelId)
      }
      newMsg.set('direction', 'inbound')
      newMsg.set('sender_id', senderId)
      newMsg.set('sender_username', username)
      newMsg.set('sender_name', pushName)
      newMsg.set('text', textContent)
      newMsg.set('mid', mid)
      newMsg.set('delivery_status', 'received')
      newMsg.set('sector', channelSector)
      $app.save(newMsg)

      // CRM: Atualizar ou criar Lead
      try {
        const cleanUsername = username.replace('@', '').toLowerCase()
        const existingLeads = $app.findRecordsByFilter(
          'leads',
          `instagram_username ~ "${cleanUsername}" || contact ~ "${cleanUsername}" || name ~ "${pushName}"`,
          '-created',
          1,
          0,
        )

        if (existingLeads && existingLeads.length > 0) {
          const lead = existingLeads[0]
          const curCount = lead.getInt('interaction_count') || 0
          lead.set('last_interaction_at', nowIso)
          lead.set('last_interaction_channel', 'Instagram')
          lead.set('last_interaction_text', textContent)
          lead.set('interaction_count', curCount + 1)
          if (!lead.getString('instagram_username')) {
            lead.set('instagram_username', username)
          }
          $app.save(lead)
        } else {
          // Criar novo lead automaticamente
          const newLead = new Record(leadsCol)
          newLead.set('name', pushName || username)
          newLead.set('contact', username)
          newLead.set('instagram_username', username)
          newLead.set('channel', 'Instagram')
          newLead.set('stage', 'Novo Lead')
          newLead.set('status', 'Novo')
          newLead.set('sector', channelSector)
          newLead.set('notes', `Lead criado via mensagem direta no Instagram: "${textContent}"`)
          newLead.set('last_interaction_at', nowIso)
          newLead.set('last_interaction_channel', 'Instagram')
          newLead.set('last_interaction_text', textContent)
          newLead.set('interaction_count', 1)
          $app.save(newLead)
        }
      } catch (crmErr) {
        console.log('[instagram_webhook] Erro ao sincronizar lead CRM:', crmErr.message)
      }

      return e.json(200, { status: 'success', source: 'evolution_instagram' })
    }

    // =========================================================================
    // 2. FORMATO META GRAPH API OFICIAL (object === 'instagram')
    // =========================================================================
    if (body.object === 'instagram' || body.object === 'page') {
      const entries = body.entry || []

      for (const entry of entries) {
        const messaging = entry.messaging || []

        for (const item of messaging) {
          const senderId = (item.sender && item.sender.id) || ''
          const recipientId = (item.recipient && item.recipient.id) || ''
          const message = item.message || {}
          const mid = message.mid || ''
          const text = message.text || ''

          // Ignorar se a mensagem for outbound disparada pela própria página
          if (targetChannel && targetChannel.getString('instagram_account_id')) {
            if (senderId === targetChannel.getString('instagram_account_id')) {
              continue
            }
          }

          if (!text) continue

          // Evitar duplicidade pelo mid
          if (mid) {
            const existing = $app.findRecordsByFilter(
              'instagram_messages',
              `mid = "${mid}"`,
              '-created',
              1,
              0,
            )
            if (existing && existing.length > 0) {
              continue
            }
          }

          const username = `@user_${senderId.slice(-6)}`
          const contactName = `Usuário Instagram (${senderId.slice(-4)})`

          // Salvar mensagem no histórico do Instagram
          const newMsg = new Record(msgCol)
          if (channelId) {
            newMsg.set('instagram_channel', channelId)
          }
          newMsg.set('direction', 'inbound')
          newMsg.set('sender_id', senderId)
          newMsg.set('sender_username', username)
          newMsg.set('sender_name', contactName)
          newMsg.set('text', text)
          newMsg.set('mid', mid)
          newMsg.set('delivery_status', 'received')
          newMsg.set('sector', channelSector)
          $app.save(newMsg)

          // CRM: Atualizar ou criar Lead
          try {
            const existingLeads = $app.findRecordsByFilter(
              'leads',
              `instagram_username = "${username}" || contact = "${username}" || contact = "${senderId}"`,
              '-created',
              1,
              0,
            )

            if (existingLeads && existingLeads.length > 0) {
              const lead = existingLeads[0]
              const curCount = lead.getInt('interaction_count') || 0
              lead.set('last_interaction_at', nowIso)
              lead.set('last_interaction_channel', 'Instagram')
              lead.set('last_interaction_text', text)
              lead.set('interaction_count', curCount + 1)
              if (!lead.getString('instagram_username')) {
                lead.set('instagram_username', username)
              }
              $app.save(lead)
            } else {
              const newLead = new Record(leadsCol)
              newLead.set('name', contactName)
              newLead.set('contact', username)
              newLead.set('instagram_username', username)
              newLead.set('channel', 'Instagram')
              newLead.set('stage', 'Novo Lead')
              newLead.set('status', 'Novo')
              newLead.set('sector', channelSector)
              newLead.set('notes', `Lead criado via Instagram Direct: "${text}"`)
              newLead.set('last_interaction_at', nowIso)
              newLead.set('last_interaction_channel', 'Instagram')
              newLead.set('last_interaction_text', text)
              newLead.set('interaction_count', 1)
              $app.save(newLead)
            }
          } catch (crmErr) {
            console.log('[instagram_webhook] Erro ao sincronizar lead CRM:', crmErr.message)
          }
        }
      }

      return e.json(200, { status: 'success', source: 'meta_instagram' })
    }

    return e.json(200, { status: 'ignored' })
  } catch (err) {
    return e.json(500, { error: err.message || 'Instagram webhook processing error' })
  }
})
