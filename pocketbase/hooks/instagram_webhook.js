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

    // Helper interno para decodificar Base64
    const igBase64ToBytes = (b64) => {
      try {
        const clean = String(b64).replace(/\s+/g, '')
        const b64chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
        const bytes = []
        let buffer = 0
        let bits = 0

        for (let i = 0; i < clean.length; i++) {
          const c = clean.charAt(i)
          if (c === '=') break
          const idx = b64chars.indexOf(c)
          if (idx === -1) continue
          buffer = (buffer << 6) | idx
          bits += 6
          if (bits >= 8) {
            bits -= 8
            bytes.push((buffer >> bits) & 0xff)
          }
        }
        return bytes
      } catch (err) {
        console.log('[instagram_webhook] Erro ao decodificar base64:', err.message)
        return null
      }
    }

    // Helper interno para salvar arquivo de mídia
    const igSaveMediaFile = (base64Data, filename, directUrl) => {
      try {
        if (base64Data) {
          let rawB64 = base64Data
          if (rawB64.includes('base64,')) {
            rawB64 = rawB64.split('base64,')[1]
          }
          const bytes = igBase64ToBytes(rawB64)
          if (bytes && bytes.length > 0) {
            return $filesystem.fileFromBytes(bytes, filename)
          }
        }
        if (directUrl && (directUrl.startsWith('http://') || directUrl.startsWith('https://'))) {
          // Baixa no momento do webhook e persiste localmente (nunca guarda só URL temporária da Meta)
          return $filesystem.fileFromURL(directUrl, 30)
        }
      } catch (err) {
        console.log('[instagram_webhook] igSaveMediaFile falhou:', err.message)
      }
      return null
    }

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

      let senderId = remoteJid.replace('@s.whatsapp.net', '').replace('@instagram.net', '').trim()
      const mid = key.id || data.id || ''
      const pushName = data.pushName || data.name || senderId
      let username = senderId.startsWith('@') ? senderId : `@${senderId}`

      let textContent = ''
      let mediaType = ''
      let mediaFilename = ''
      let mediaMime = ''
      let mediaSize = 0
      let directMediaUrl = ''
      let inlineBase64 = data.base64 || ''

      const messageObj = data.message || {}
      const rawMediaType = String(data.messageType || '').toLowerCase()

      // ÁUDIO
      if (
        messageObj.audioMessage ||
        rawMediaType.includes('audio') ||
        rawMediaType.includes('ptt')
      ) {
        const audio = messageObj.audioMessage || {}
        mediaType = 'audio'
        mediaMime = audio.mimetype || 'audio/ogg'
        mediaSize = Number(audio.fileLength) || 0
        directMediaUrl = audio.url || ''
        mediaFilename = `audio_ig_${Date.now()}.ogg`
        textContent = '[Áudio recebido no Direct]'
      }
      // DOCUMENTO
      else if (
        messageObj.documentMessage ||
        messageObj.documentWithCaptionMessage ||
        rawMediaType.includes('document')
      ) {
        const doc =
          messageObj.documentWithCaptionMessage?.message?.documentMessage ||
          messageObj.documentMessage ||
          {}
        mediaType = 'document'
        mediaMime = doc.mimetype || 'application/octet-stream'
        mediaSize = Number(doc.fileLength) || 0
        directMediaUrl = doc.url || ''
        mediaFilename = doc.fileName || `documento_ig_${Date.now()}`
        const caption = doc.caption ? `: ${doc.caption}` : ''
        textContent = `[Documento recebido no Direct: ${mediaFilename}${caption}]`
      }
      // FOTO / IMAGEM
      else if (messageObj.imageMessage || rawMediaType.includes('image')) {
        const img = messageObj.imageMessage || {}
        mediaType = 'image'
        mediaMime = img.mimetype || 'image/jpeg'
        mediaSize = Number(img.fileLength) || 0
        directMediaUrl = img.url || ''
        mediaFilename = `foto_ig_${Date.now()}.jpg`
        const caption = img.caption ? `: ${img.caption}` : ''
        textContent = `[Foto recebida no Direct${caption}]`.trim()
      }
      // VÍDEO
      else if (messageObj.videoMessage || rawMediaType.includes('video')) {
        const vid = messageObj.videoMessage || {}
        mediaType = 'video'
        mediaMime = vid.mimetype || 'video/mp4'
        mediaSize = Number(vid.fileLength) || 0
        directMediaUrl = vid.url || ''
        mediaFilename = `video_ig_${Date.now()}.mp4`
        const caption = vid.caption ? `: ${vid.caption}` : ''
        textContent = `[Vídeo recebido no Direct${caption}]`.trim()
      }
      // TEXTO
      else if (messageObj.conversation) {
        textContent = messageObj.conversation
      } else if (messageObj.extendedTextMessage && messageObj.extendedTextMessage.text) {
        textContent = messageObj.extendedTextMessage.text
      } else if (data.messageBody) {
        textContent = data.messageBody
      } else if (data.messageType) {
        textContent = `[Mensagem Instagram: ${data.messageType}]`
      }

      if (!textContent && !mediaType) {
        return e.json(200, { status: 'empty_message' })
      }
      if (!textContent && mediaType) {
        textContent =
          mediaType === 'audio'
            ? '[Áudio recebido no Direct]'
            : `[Arquivo recebido no Direct: ${mediaFilename}]`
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

      // Baixar mídia da Evolution se for o caso
      let pbMediaFile = null
      if (mediaType) {
        const evoServerUrl = targetChannel?.getString('api_server_url') || ''
        const evoApiKey = targetChannel?.getString('api_key') || ''
        const evoInstance = targetChannel?.getString('instance_name') || ''

        if (!inlineBase64 && evoServerUrl && evoApiKey && evoInstance && mid) {
          try {
            let cleanUrl = evoServerUrl.endsWith('/') ? evoServerUrl.slice(0, -1) : evoServerUrl
            const b64Res = $http.send({
              url: `${cleanUrl}/chat/getBase64FromMediaMessage/${encodeURIComponent(evoInstance)}`,
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                apikey: evoApiKey,
              },
              body: JSON.stringify({
                message: { key: { id: mid } },
                convertToMp4: false,
              }),
              timeout: 25,
            })
            const b64Json = b64Res.json || {}
            if (b64Json.base64) {
              inlineBase64 = b64Json.base64
            }
          } catch (fetchErr) {
            console.log(
              '[instagram_webhook] Falha ao obter base64 via Evolution:',
              fetchErr.message,
            )
          }
        }

        try {
          pbMediaFile = igSaveMediaFile(inlineBase64, mediaFilename, directMediaUrl)
        } catch (saveErr) {
          console.log('[instagram_webhook] Erro ao instanciar arquivo:', saveErr.message)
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

      if (mediaType) {
        newMsg.set('media_type', mediaType)
        newMsg.set('media_filename', mediaFilename)
        if (mediaMime) newMsg.set('media_mime', mediaMime)
        if (mediaSize) newMsg.set('media_size', mediaSize)
        if (directMediaUrl) newMsg.set('media_url', directMediaUrl)
        if (pbMediaFile) {
          newMsg.set('media_file', pbMediaFile)
        }
      }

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

        const summaryText = mediaType
          ? mediaType === 'audio'
            ? '🎤 Mensagem de voz'
            : `📄 Documento: ${mediaFilename}`
          : textContent

        if (existingLeads && existingLeads.length > 0) {
          const lead = existingLeads[0]
          const curCount = lead.getInt('interaction_count') || 0
          lead.set('last_interaction_at', nowIso)
          lead.set('last_interaction_channel', 'Instagram')
          lead.set('last_interaction_text', summaryText)
          lead.set('interaction_count', curCount + 1)
          if (!lead.getString('instagram_username')) {
            lead.set('instagram_username', username)
          }
          $app.save(lead)
        } else {
          const newLead = new Record(leadsCol)
          newLead.set('name', pushName || username)
          newLead.set('contact', username)
          newLead.set('instagram_username', username)
          newLead.set('channel', 'Instagram')
          newLead.set('stage', 'Novo Lead')
          newLead.set('status', 'Novo')
          newLead.set('sector', channelSector)
          newLead.set('notes', `Lead criado via mensagem direta no Instagram: "${summaryText}"`)
          newLead.set('last_interaction_at', nowIso)
          newLead.set('last_interaction_channel', 'Instagram')
          newLead.set('last_interaction_text', summaryText)
          newLead.set('interaction_count', 1)
          $app.save(newLead)
        }
      } catch (crmErr) {
        console.log('[instagram_webhook] Erro ao sincronizar lead CRM:', crmErr.message)
      }

      return e.json(200, { status: 'success', source: 'evolution_instagram' })
    }

    // =========================================================================
    // 2. FORMATO META GRAPH API OFICIAL (object === 'instagram' ou 'page')
    // =========================================================================
    if (body.object === 'instagram' || body.object === 'page') {
      const entries = body.entry || []

      for (const entry of entries) {
        const messaging = entry.messaging || []

        for (const item of messaging) {
          const senderId = (item.sender && item.sender.id) || ''
          const message = item.message || {}
          const mid = message.mid || ''
          let text = message.text || ''

          // Ignorar se a mensagem for outbound disparada pela própria página
          if (targetChannel && targetChannel.getString('instagram_account_id')) {
            if (senderId === targetChannel.getString('instagram_account_id')) {
              continue
            }
          }

          // Checar anexos da Meta Graph API (attachments: [{ type, payload: { url } }])
          let mediaType = ''
          let mediaFilename = ''
          let mediaMime = ''
          let metaAttachmentUrl = ''
          const attachments = message.attachments || []

          if (attachments && attachments.length > 0) {
            const firstAtt = attachments[0] || {}
            const attType = String(firstAtt.type || '').toLowerCase()
            const payload = firstAtt.payload || {}
            metaAttachmentUrl = payload.url || ''

            if (attType === 'audio') {
              mediaType = 'audio'
              mediaMime = 'audio/mp4'
              mediaFilename = `audio_meta_${Date.now()}.m4a`
              if (!text) text = '[Áudio recebido no Direct]'
            } else if (attType === 'file') {
              mediaType = 'document'
              mediaMime = 'application/octet-stream'
              mediaFilename = `documento_meta_${Date.now()}`
              if (!text) text = `[Documento recebido no Direct: ${mediaFilename}]`
            } else if (attType === 'image') {
              mediaType = 'image'
              mediaMime = 'image/jpeg'
              mediaFilename = `foto_meta_${Date.now()}.jpg`
              if (!text) text = '[Foto recebida no Direct]'
            } else if (attType === 'video') {
              mediaType = 'video'
              mediaMime = 'video/mp4'
              mediaFilename = `video_meta_${Date.now()}.mp4`
              if (!text) text = '[Vídeo recebido no Direct]'
            } else {
              mediaType = 'other'
              mediaFilename = `anexo_meta_${Date.now()}`
              if (!text) text = `[Anexo recebido no Direct: ${attType}]`
            }
          }

          if (!text && !mediaType) continue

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

          // A URL de mídia da Meta é TEMPORÁRIA — baixar no momento do webhook e persistir localmente!
          let pbMediaFile = null
          if (mediaType && metaAttachmentUrl) {
            try {
              pbMediaFile = igSaveMediaFile(null, mediaFilename, metaAttachmentUrl)
            } catch (dlErr) {
              console.log(
                '[instagram_webhook] Falha ao baixar mídia temporária da Meta:',
                dlErr.message,
              )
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

          if (mediaType) {
            newMsg.set('media_type', mediaType)
            newMsg.set('media_filename', mediaFilename)
            if (mediaMime) newMsg.set('media_mime', mediaMime)
            if (pbMediaFile) {
              newMsg.set('media_file', pbMediaFile)
            }
          }

          $app.save(newMsg)

          // CRM: Atualizar ou criar Lead
          try {
            const summaryText = mediaType
              ? mediaType === 'audio'
                ? '🎤 Mensagem de voz'
                : `📄 Documento: ${mediaFilename}`
              : text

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
              lead.set('last_interaction_text', summaryText)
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
              newLead.set('notes', `Lead criado via Instagram Direct: "${summaryText}"`)
              newLead.set('last_interaction_at', nowIso)
              newLead.set('last_interaction_channel', 'Instagram')
              newLead.set('last_interaction_text', summaryText)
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
