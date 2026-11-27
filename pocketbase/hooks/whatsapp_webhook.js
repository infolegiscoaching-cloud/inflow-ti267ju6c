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

    return e.string(200, 'Webhook OK')
  } catch (err) {
    return e.string(500, err.message || 'Error')
  }
})

routerAdd('POST', '/backend/v1/whatsapp/webhook', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')

    // Helper interno para decodificar Base64 puro para array de bytes
    const base64ToBytes = (b64) => {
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
        console.log('[whatsapp_webhook] Erro ao decodificar base64:', err.message)
        return null
      }
    }

    // Helper interno para salvar arquivo de mídia
    const saveMediaFile = (base64Data, filename, directUrl) => {
      try {
        if (base64Data) {
          let rawB64 = base64Data
          if (rawB64.includes('base64,')) {
            rawB64 = rawB64.split('base64,')[1]
          }
          const bytes = base64ToBytes(rawB64)
          if (bytes && bytes.length > 0) {
            return $filesystem.fileFromBytes(bytes, filename)
          }
        }
        if (directUrl && (directUrl.startsWith('http://') || directUrl.startsWith('https://'))) {
          return $filesystem.fileFromURL(directUrl, 30)
        }
      } catch (err) {
        console.log('[whatsapp_webhook] saveMediaFile falhou:', err.message)
      }
      return null
    }

    // Helper para atualizar/criar registro na coleção whatsapp_conversations
    const syncWhatsAppConversation = (
      numberId,
      contactNum,
      contactNm,
      sec,
      lastText,
      dir,
      orig,
      opName,
    ) => {
      try {
        const convCol = $app.findCollectionByNameOrId('whatsapp_conversations')
        const nowIso = new Date().toISOString()
        const convs = $app.findRecordsByFilter(
          'whatsapp_conversations',
          `whatsapp_number = "${numberId}" && contact_number = "${contactNum}"`,
          '-created',
          1,
          0,
        )

        let conv = null
        if (convs && convs.length > 0) {
          conv = convs[0]
        } else {
          conv = new Record(convCol)
          conv.set('whatsapp_number', numberId)
          conv.set('contact_number', contactNum)
          conv.set('status', dir === 'outbound' ? 'em_atendimento' : 'aberta')
        }

        if (contactNm) {
          const currentName = conv.getString('contact_name')
          if (!currentName || currentName === contactNum) {
            conv.set('contact_name', contactNm)
          }
        }
        if (sec) conv.set('sector', sec)
        conv.set('last_message_at', nowIso)
        conv.set('last_message_text', lastText)
        conv.set('last_message_direction', dir)
        if (orig) conv.set('origin', orig)

        // Se uma atendente já assumiu a conversa, preservamos e só atualizamos se um operador real explícito for fornecido
        const existingOp = conv.getString('current_operator_name')
        if (opName && dir === 'outbound') {
          // Se for Íris (IA), não sobrescreve atendente humana que já assumiu
          if (opName === 'Íris' && existingOp && existingOp !== 'Íris') {
            // mantém a atendente humana
          } else {
            conv.set('current_operator_name', opName)
          }
          conv.set('status', 'em_atendimento')
        }

        if (dir === 'inbound') {
          const unread = conv.getInt('unread_count') || 0
          conv.set('unread_count', unread + 1)
        } else {
          conv.set('unread_count', 0)
        }

        $app.save(conv)
      } catch (convErr) {
        console.log(
          '[whatsapp_webhook] Erro ao sincronizar whatsapp_conversations:',
          convErr.message,
        )
      }
    }

    // =========================================================================
    // 1. FORMATO EVOLUTION API (v2: event === 'messages.upsert' ou similar)
    // =========================================================================
    const isEvolutionEvent =
      body.event === 'messages.upsert' ||
      body.event === 'MESSAGES_UPSERT' ||
      body.event === 'messages.update' ||
      Boolean(body.instance && body.data)

    if (isEvolutionEvent) {
      const instanceName = (body.instance || '').trim()
      const data = body.data || {}
      const key = data.key || {}
      const isFromMe = key.fromMe === true

      // Obter remoteJid do chat (ex: '556799231931@s.whatsapp.net')
      // No WhatsApp/Evolution, para mensagens 1:1 (tanto recebidas quanto enviadas pelo celular conectado),
      // key.remoteJid representa a conversa com o CLIENTE.
      let chatJid = key.remoteJid || data.remoteJid || ''
      const looksGroupJid = (jid) =>
        String(jid || '').includes('@g.us') || String(jid || '').includes('@lid')

      // Se vazio, tentar participant / recipient / data.key.
      // @lid em 1:1 (número enmascarado) cai para o participant; @g.us e @lid de GRUPO permanecem.
      if (!chatJid) {
        const candidateAlt = key.participant || data.participant || data.recipient || ''
        if (candidateAlt) {
          chatJid = candidateAlt
        }
      } else if (chatJid.includes('@lid')) {
        const candidateAlt = key.participant || data.participant || data.recipient || ''
        if (candidateAlt && !looksGroupJid(candidateAlt)) {
          chatJid = candidateAlt
        }
      }

      // IGNORAR APENAS status/broadcast — grupos agora são espelhados no Inflow
      if (chatJid.includes('status@broadcast')) {
        return e.json(200, { status: 'ignored_status_broadcast' })
      }

      const isGroupChat = chatJid.includes('@g.us') || chatJid.includes('@lid')

      // Em grupo, o remetente real é key.participant (jid do participante);
      // para grupos com @lid (jid enmascarado), usar o participant alternativo quando existir
      let groupParticipantJid = ''
      if (isGroupChat) {
        const participantCandidate = key.participant || data.participant || data.sender || ''
        if (participantCandidate && participantCandidate !== chatJid) {
          groupParticipantJid = participantCandidate
        }
      }

      let targetContactNumber = chatJid
        .replace('@s.whatsapp.net', '')
        .replace('@g.us', '')
        .replace('@lid', '')
        .trim()
      if (!targetContactNumber) {
        return e.json(200, { status: 'missing_contact_jid' })
      }

      let fromNumber = targetContactNumber
      const wamId = key.id || data.id || ''
      const rawPushName = data.pushName || data.name || ''
      const rawGroupSubject = data.groupSubject || data.group_subject || data.groupName || ''

      // Extrair o conteúdo e detectar tipo de mídia
      let textContent = ''
      let mediaType = '' // 'audio' | 'document' | 'image' | 'video'
      let mediaFilename = ''
      let mediaMime = ''
      let mediaSize = 0
      let directMediaUrl = ''
      let inlineBase64 = ''
      let vcardName = ''
      let vcardPhone = ''
      let vcardRaw = ''
      let quotedMsgId = ''
      let quotedTxt = ''
      let quotedSender = ''

      const messageObj = data.message || {}
      const rawMediaType = String(data.messageType || '').toLowerCase()

      // Detecção de citação / quote / contextInfo em mensagens recebidas
      try {
        const ctxInfo =
          messageObj.extendedTextMessage?.contextInfo ||
          messageObj.imageMessage?.contextInfo ||
          messageObj.videoMessage?.contextInfo ||
          messageObj.audioMessage?.contextInfo ||
          messageObj.documentMessage?.contextInfo ||
          messageObj.stickerMessage?.contextInfo ||
          data.contextInfo ||
          {}

        if (ctxInfo.stanzaId) {
          quotedMsgId = ctxInfo.stanzaId
        }
        if (ctxInfo.quotedMessage) {
          const qm = ctxInfo.quotedMessage
          quotedTxt =
            qm.conversation ||
            qm.extendedTextMessage?.text ||
            (qm.imageMessage ? '[Foto]' : '') ||
            (qm.audioMessage ? '[Áudio]' : '') ||
            (qm.documentMessage ? '[Documento]' : '') ||
            (qm.contactMessage ? `[Contato: ${qm.contactMessage.displayName || ''}]` : '') ||
            ''
        }
        if (ctxInfo.participant) {
          quotedSender = ctxInfo.participant.replace('@s.whatsapp.net', '').replace('@lid', '')
        }
      } catch (_) {}

      // -1. CARTÃO DE CONTATO (vCard / contactMessage / contactsArrayMessage)
      if (
        messageObj.contactMessage ||
        messageObj.contactsArrayMessage ||
        rawMediaType.includes('contact')
      ) {
        const cMsg =
          messageObj.contactMessage ||
          (messageObj.contactsArrayMessage?.contacts &&
            messageObj.contactsArrayMessage.contacts[0]) ||
          {}
        vcardName = cMsg.displayName || ''
        vcardRaw = cMsg.vcard || ''
        if (vcardRaw) {
          // Extrair telefone do vCard (TEL...:XXXXXXXX ou waid=...)
          const waidMatch = vcardRaw.match(/waid=(\d+)/i)
          if (waidMatch && waidMatch[1]) {
            vcardPhone = waidMatch[1]
          } else {
            const telMatch = vcardRaw.match(/TEL[^:]*:([^\r\n]+)/i)
            if (telMatch && telMatch[1]) {
              vcardPhone = telMatch[1].replace(/\D/g, '')
            }
          }
          if (!vcardName) {
            const fnMatch = vcardRaw.match(/FN:([^\r\n]+)/i)
            if (fnMatch && fnMatch[1]) {
              vcardName = fnMatch[1].trim()
            }
          }
        }
        if (!vcardName) vcardName = 'Contato'
        textContent = `[Contato: ${vcardName}${vcardPhone ? ' - ' + vcardPhone : ''}]`
      }
      // 0. FIGURINHA / STICKER (tratar como imagem webp permanente)
      else if (messageObj.stickerMessage || rawMediaType.includes('sticker')) {
        const stk = messageObj.stickerMessage || {}
        mediaType = 'image'
        mediaMime = stk.mimetype || 'image/webp'
        mediaSize = Number(stk.fileLength) || 0
        directMediaUrl = stk.url || ''
        mediaFilename = `sticker_${Date.now()}.webp`
        textContent = '[Figurinha]'
      }
      // 1. ÁUDIO
      else if (
        messageObj.audioMessage ||
        rawMediaType.includes('audio') ||
        rawMediaType.includes('ptt')
      ) {
        const audio = messageObj.audioMessage || {}
        mediaType = 'audio'
        mediaMime = audio.mimetype || 'audio/ogg; codecs=opus'
        mediaSize = Number(audio.fileLength) || 0
        directMediaUrl = audio.url || ''
        const ext = mediaMime.includes('mp4') || mediaMime.includes('m4a') ? 'm4a' : 'ogg'
        mediaFilename = `audio_${Date.now()}.${ext}`
        textContent = '[Áudio recebido]'
      }
      // 2. DOCUMENTO
      else if (
        messageObj.documentMessage ||
        messageObj.documentWithCaptionMessage ||
        rawMediaType.includes('document')
      ) {
        const docWrapper =
          messageObj.documentWithCaptionMessage?.message?.documentMessage ||
          messageObj.documentMessage ||
          {}
        mediaType = 'document'
        mediaMime = docWrapper.mimetype || 'application/octet-stream'
        mediaSize = Number(docWrapper.fileLength) || 0
        directMediaUrl = docWrapper.url || ''
        mediaFilename = docWrapper.fileName || `documento_${Date.now()}`
        const caption = docWrapper.caption ? `: ${docWrapper.caption}` : ''
        textContent = `[Documento recebido: ${mediaFilename}${caption}]`
      }
      // 3. IMAGEM
      else if (messageObj.imageMessage || rawMediaType.includes('image')) {
        const img = messageObj.imageMessage || {}
        mediaType = 'image'
        mediaMime = img.mimetype || 'image/jpeg'
        mediaSize = Number(img.fileLength) || 0
        directMediaUrl = img.url || ''
        const ext = mediaMime.includes('png') ? 'png' : mediaMime.includes('webp') ? 'webp' : 'jpg'
        mediaFilename = `imagem_${Date.now()}.${ext}`
        const caption = img.caption ? `: ${img.caption}` : ''
        textContent = `[Foto recebida${caption}]`.trim()
      }
      // 4. VÍDEO
      else if (messageObj.videoMessage || rawMediaType.includes('video')) {
        const vid = messageObj.videoMessage || {}
        mediaType = 'video'
        mediaMime = vid.mimetype || 'video/mp4'
        mediaSize = Number(vid.fileLength) || 0
        directMediaUrl = vid.url || ''
        mediaFilename = `video_${Date.now()}.mp4`
        const caption = vid.caption ? `: ${vid.caption}` : ''
        textContent = `[Vídeo recebido${caption}]`.trim()
      }
      // 5. TEXTO CONVENCIONAL
      else if (messageObj.conversation) {
        textContent = messageObj.conversation
      } else if (messageObj.extendedTextMessage && messageObj.extendedTextMessage.text) {
        textContent = messageObj.extendedTextMessage.text
      } else if (data.messageBody) {
        textContent = data.messageBody
      } else if (data.messageType) {
        textContent = `[Mensagem: ${data.messageType}]`
      }

      // Se a Evolution já mandou base64 diretamente nos dados
      if (data.base64) {
        inlineBase64 = data.base64
      } else if (messageObj.base64) {
        inlineBase64 = messageObj.base64
      }

      if (!textContent && !mediaType) {
        return e.json(200, { status: 'empty_message' })
      }
      if (!textContent && mediaType) {
        textContent =
          mediaType === 'audio'
            ? isFromMe
              ? '[Áudio enviado pelo celular]'
              : '[Áudio recebido]'
            : `[Arquivo: ${mediaFilename}]`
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
          return e.json(200, { status: 'already_processed' })
        }
      }

      // Localizar o número da empresa (whatsapp_numbers) correspondente:
      let targetNumber = null
      if (instanceName) {
        const byInstance = $app.findRecordsByFilter(
          'whatsapp_numbers',
          `evolution_instance_name = "${instanceName}"`,
          '-created',
          1,
          0,
        )
        if (byInstance && byInstance.length > 0) {
          targetNumber = byInstance[0]
        }
      }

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

      if (!targetNumber) {
        const adminNumbers = $app.findRecordsByFilter(
          'whatsapp_numbers',
          'sector = "Administrativo"',
          '-created',
          1,
          0,
        )
        if (adminNumbers && adminNumbers.length > 0) {
          targetNumber = adminNumbers[0]
        }
      }

      if (!targetNumber) {
        return e.json(404, { error: 'Nenhum número de WhatsApp encontrado no sistema' })
      }

      const targetSector = targetNumber.getString('sector') || 'Administrativo'
      const targetNumberId = targetNumber.id

      // Marca o instante do último webhook recebido desta linha (confiabilidade:
      // o CanaisArea exibe o chip "Recepção atrasada — sincronizando" quando o
      // campo está nulo ou tem mais de 15 min, e o backfill cobre a janela de falha)
      try {
        targetNumber.set('evolution_last_webhook_at', new Date().toISOString())
        $app.save(targetNumber)
      } catch (stampErr) {
        console.log(
          '[whatsapp_webhook] Erro ao gravar evolution_last_webhook_at:',
          stampErr.message,
        )
      }

      // =========================================================================
      // GRUPOS: nome do remetente (pushName do participante) e nome do grupo
      // =========================================================================
      let senderDisplayName = ''
      let groupName = ''
      if (isGroupChat) {
        senderDisplayName = (rawPushName || '').trim()
        groupName = (rawGroupSubject || '').trim()

        // Fallback 1: nome já conhecido em mensagens anteriores deste grupo
        if (!groupName) {
          try {
            const priorGroupMsgs = $app.findRecordsByFilter(
              'whatsapp_messages',
              `whatsapp_number = "${targetNumberId}" && contact_number = "${fromNumber}" && is_group = true`,
              '-created',
              1,
              0,
            )
            if (priorGroupMsgs.length > 0 && priorGroupMsgs[0].getString('group_name')) {
              groupName = priorGroupMsgs[0].getString('group_name')
            }
          } catch (_) {}
        }

        // Fallback 2: buscar o subject do grupo na Evolution API
        if (!groupName && chatJid.includes('@g.us')) {
          try {
            let gServerUrl =
              targetNumber.getString('evolution_server_url') ||
              $os.getenv('EVOLUTION_API_URL') ||
              ''
            let gKey =
              targetNumber.getString('evolution_api_key') ||
              $os.getenv('EVOLUTION_API_KEY') ||
              $os.getenv('EVOLUTION_APIKEY') ||
              ''
            let gInstance = targetNumber.getString('evolution_instance_name') || instanceName || ''
            if (gServerUrl && gKey && gInstance) {
              if (gServerUrl.endsWith('/')) gServerUrl = gServerUrl.slice(0, -1)
              const gRes = $http.send({
                url: `${gServerUrl}/group/findGroupByJid/${encodeURIComponent(gInstance)}`,
                method: 'POST',
                headers: { 'Content-Type': 'application/json', apikey: gKey },
                body: JSON.stringify({ groupJid: chatJid }),
                timeout: 10,
              })
              const gj = gRes.json || {}
              groupName = String(gj.subject || gj.name || (gj.data && gj.data.subject) || '').trim()
            }
          } catch (gErr) {
            console.log('[whatsapp_webhook] Falha ao buscar nome do grupo:', gErr.message)
          }
        }

        if (!groupName) {
          groupName = 'Grupo ' + fromNumber.slice(0, 12)
        }
      }

      // Se a mensagem for de mídia, tentar baixar via Evolution API getBase64FromMediaMessage
      let pbMediaFile = null
      if (mediaType) {
        let evoServerUrl =
          targetNumber.getString('evolution_server_url') || $os.getenv('EVOLUTION_API_URL') || ''
        let evoApiKey =
          targetNumber.getString('evolution_api_key') ||
          $os.getenv('EVOLUTION_API_KEY') ||
          $os.getenv('EVOLUTION_APIKEY') ||
          ''
        let evoInstance = targetNumber.getString('evolution_instance_name') || instanceName || ''

        // Tenta obter base64 se ainda não veio inline
        if (!inlineBase64 && evoServerUrl && evoApiKey && evoInstance && wamId) {
          try {
            if (evoServerUrl.endsWith('/')) {
              evoServerUrl = evoServerUrl.slice(0, -1)
            }
            const getB64Url = `${evoServerUrl}/chat/getBase64FromMediaMessage/${encodeURIComponent(evoInstance)}`
            const b64Res = $http.send({
              url: getB64Url,
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                apikey: evoApiKey,
              },
              body: JSON.stringify({
                message: {
                  key: {
                    id: wamId,
                  },
                },
                convertToMp4: false,
              }),
              timeout: 25,
            })

            const b64Json = b64Res.json || {}
            if (b64Json.base64) {
              inlineBase64 = b64Json.base64
            }
            if (b64Json.mimetype && !mediaMime) {
              mediaMime = b64Json.mimetype
            }
          } catch (fetchB64Err) {
            console.log(
              '[whatsapp_webhook] Falha ao obter base64 via Evolution:',
              fetchB64Err.message,
            )
          }
        }

        // Tentar salvar o arquivo PocketBase
        try {
          pbMediaFile = saveMediaFile(inlineBase64, mediaFilename, directMediaUrl)
        } catch (saveErr) {
          console.log('[whatsapp_webhook] Falha ao instanciar arquivo PocketBase:', saveErr.message)
        }
      }

      // Helper para montar a URL interna permanente do PocketBase caso o arquivo tenha sido gravado
      const computeSavedMediaUrl = (recordId, savedFileObj, fallbackUrl) => {
        if (savedFileObj) {
          // Quando gravado no PocketBase, a URL permanente pública do arquivo segue o padrão:
          // /api/files/whatsapp_messages/<id>/<filename>
          const fileName = savedFileObj.name || mediaFilename
          return `/api/files/whatsapp_messages/${recordId}/${encodeURIComponent(fileName)}`
        }
        return fallbackUrl || ''
      }

      // =========================================================================
      // RESOLUÇÃO INTELIGENTE DO NOME DO CLIENTE
      // Se for outbound (fromMe: true), pushName do payload geralmente é da instância conectada.
      // O nome do cliente NÃO PODE ser o nome da instância conectada!
      // Buscamos o nome do cliente em:
      // 1. Mensagens anteriores (inbound) daquele contato
      // 2. whatsapp_conversations existente daquele contact_number
      // 3. CRM Leads pelo telefone
      // 4. Clients pelo telefone
      // =========================================================================
      const instanceDisplayName = (targetNumber.getString('display_name') || '').trim()
      const isInstancePushName = (name) => {
        if (!name) return false
        const nLower = name.trim().toLowerCase()
        if (instanceName && nLower === instanceName.toLowerCase()) return true
        if (instanceDisplayName && nLower === instanceDisplayName.toLowerCase()) return true
        if (
          nLower.includes('infolegis') ||
          nLower.includes('cursos') ||
          nLower.includes('administrativo') ||
          nLower.includes('contábil') ||
          nLower.includes('contabil')
        ) {
          // Se for parecido com o nome da instância da empresa
          return true
        }
        return false
      }

      const resolveClientName = (contactNum, candidateName) => {
        // Se temos um candidateName que não é a própria instância nem o número
        if (candidateName && candidateName !== contactNum && !isInstancePushName(candidateName)) {
          return candidateName
        }

        // Tenta achar em conversas já existentes
        try {
          const convs = $app.findRecordsByFilter(
            'whatsapp_conversations',
            `whatsapp_number = "${targetNumberId}" && contact_number = "${contactNum}"`,
            '-created',
            1,
            0,
          )
          if (convs && convs.length > 0) {
            const cName = convs[0].getString('contact_name')
            if (cName && cName !== contactNum && !isInstancePushName(cName)) {
              return cName
            }
          }
        } catch (_) {}

        // Tenta achar na última mensagem inbound desse cliente
        try {
          const priorInbounds = $app.findRecordsByFilter(
            'whatsapp_messages',
            `contact_number = "${contactNum}" && direction = "inbound"`,
            '-created',
            1,
            0,
          )
          if (priorInbounds && priorInbounds.length > 0) {
            const inbName = priorInbounds[0].getString('contact_name')
            if (inbName && inbName !== contactNum && !isInstancePushName(inbName)) {
              return inbName
            }
          }
        } catch (_) {}

        // Tenta achar no CRM Leads
        try {
          const cleanPhone = contactNum.replace(/\D/g, '')
          const phoneFilter = cleanPhone.length >= 8 ? cleanPhone.slice(-8) : cleanPhone
          const leads = $app.findRecordsByFilter(
            'leads',
            `contact ~ "${phoneFilter}" || phone_number ~ "${phoneFilter}"`,
            '-created',
            1,
            0,
          )
          if (leads && leads.length > 0) {
            const lName = leads[0].getString('name')
            if (lName && !isInstancePushName(lName)) {
              return lName
            }
          }
        } catch (_) {}

        // Tenta achar na coleção clients
        try {
          const cleanPhone = contactNum.replace(/\D/g, '')
          const phoneFilter = cleanPhone.length >= 8 ? cleanPhone.slice(-8) : cleanPhone
          const clientRecs = $app.findRecordsByFilter(
            'clients',
            `phone ~ "${phoneFilter}"`,
            '-created',
            1,
            0,
          )
          if (clientRecs && clientRecs.length > 0) {
            const clName =
              clientRecs[0].getString('name') || clientRecs[0].getString('contact_name')
            if (clName && !isInstancePushName(clName)) {
              return clName
            }
          }
        } catch (_) {}

        // Fallback: se o candidateName não for vazio e não for a instância
        if (candidateName && !isInstancePushName(candidateName)) {
          return candidateName
        }

        return contactNum
      }

      // =========================================================================
      // TRATAMENTO DE MENSAGENS OUTBOUND ENVIADAS PELO CELULAR (fromMe: true)
      // =========================================================================
      if (isFromMe) {
        // Dedup adicional para mensagens já enviadas pelo Inflow nos últimos minutos
        const cleanContent = textContent.trim()
        const recentOutbounds = $app.findRecordsByFilter(
          'whatsapp_messages',
          `whatsapp_number = "${targetNumberId}" && contact_number = "${fromNumber}" && direction = "outbound"`,
          '-created',
          5,
          0,
        )

        let isDuplicateOfInflow = false
        for (const recent of recentOutbounds) {
          const recentText = recent.getString('text') || ''
          const recentWam = recent.getString('wam_id') || ''
          if (wamId && recentWam && recentWam === wamId) {
            isDuplicateOfInflow = true
            break
          }
          if (
            recentText === cleanContent ||
            recentText.endsWith(`: ${cleanContent}`) ||
            recentText.includes(cleanContent)
          ) {
            isDuplicateOfInflow = true
            break
          }
        }

        if (isDuplicateOfInflow) {
          return e.json(200, { status: 'already_saved_by_inflow' })
        }

        // Descobrir o operador responsável:
        // Prioridade 1: se o texto já vier com prefixo de atendente (ex: "*Cleiton*: ..." ou "Cleiton: ...")
        // Prioridade 2: se a conversa já possui uma atendente que assumiu no Inflow (whatsapp_conversations.current_operator_name)
        // Prioridade 3: se houver atribuição ativa única nesta linha
        // NUNCA selecionar aleatoriamente!
        let operatorName = ''
        let operatorUserId = ''

        // 1. Verificar prefixo no texto
        let dbText = cleanContent
        const matchPrefix = cleanContent.match(/^\*?([^*:]+)\*?:\s*([\s\S]*)$/)
        if (matchPrefix) {
          const potentialOp = matchPrefix[1].trim()
          if (
            potentialOp.length > 1 &&
            potentialOp.length < 30 &&
            potentialOp.toLowerCase() !== 'cliente' &&
            !isInstancePushName(potentialOp)
          ) {
            operatorName = potentialOp
            dbText = `${potentialOp}: ${matchPrefix[2].trim()}`
          }
        }

        // 2. Se não veio no texto, verificar se a conversa já tem atendente vinculada
        if (!operatorName) {
          try {
            const convs = $app.findRecordsByFilter(
              'whatsapp_conversations',
              `whatsapp_number = "${targetNumberId}" && contact_number = "${fromNumber}"`,
              '-created',
              1,
              0,
            )
            if (convs && convs.length > 0) {
              const curOp = convs[0].getString('current_operator_name')
              if (curOp && curOp !== 'Íris' && !isInstancePushName(curOp)) {
                operatorName = curOp
              }
            }
          } catch (_) {}
        }

        // 3. Se ainda não tem, checar se há apenas 1 operador vinculado na linha
        if (!operatorName) {
          try {
            const assigns = $app.findRecordsByFilter(
              'whatsapp_assignments',
              `whatsapp_number = "${targetNumberId}" && is_active = true`,
              '-created',
              5,
              0,
            )
            if (assigns && assigns.length === 1) {
              const op = assigns[0].getString('operator_name')
              if (op) operatorName = op
              operatorUserId = assigns[0].getString('user') || ''
            }
          } catch (_) {}
        }

        // 4. Fallback sem operador específico: nunca inventar nome aleatório!
        if (!operatorName) {
          operatorName = 'Atendente'
        }

        if (!dbText.startsWith(`${operatorName}: `)) {
          dbText = `${operatorName}: ${dbText}`
        }

        // Resolver o nome real do cliente (destinatário da mensagem), nunca a instância
        const clientResolvedName = resolveClientName(fromNumber, '')

        // Salvar como mensagem outbound vinda do celular
        const outRecord = new Record(msgCol)
        outRecord.set('whatsapp_number', targetNumberId)
        outRecord.set('sector', targetSector)
        outRecord.set('direction', 'outbound')
        outRecord.set('origin', 'celular')
        outRecord.set('contact_number', fromNumber)
        outRecord.set('contact_name', clientResolvedName)
        if (isGroupChat) {
          outRecord.set('is_group', true)
          outRecord.set('group_jid', chatJid)
          if (groupName) outRecord.set('group_name', groupName)
          if (operatorName) outRecord.set('sender_name', operatorName)
          // Outbound do celular em grupo: NÃO alterar o texto com prefixo —
          // quem escreveu é o próprio participante do grupo.
        }
        outRecord.set('text', dbText)
        outRecord.set('operator_name', operatorName)
        if (operatorUserId) outRecord.set('operator_user', operatorUserId)
        outRecord.set('wam_id', wamId)
        outRecord.set('delivery_status', 'sent')
        outRecord.set('is_ai_response', false)
        outRecord.set('needs_human_takeover', false) // Foi atendido pelo celular por humano!
        if (vcardName || vcardPhone) {
          outRecord.set('vcard_name', vcardName)
          outRecord.set('vcard_phone', vcardPhone)
          if (vcardRaw) outRecord.set('vcard_raw', vcardRaw)
        }
        if (quotedMsgId) {
          outRecord.set('quoted_message_id', quotedMsgId)
          if (quotedTxt) outRecord.set('quoted_text', quotedTxt)
          if (quotedSender) outRecord.set('quoted_sender_name', quotedSender)
        }

        if (mediaType) {
          outRecord.set('media_type', mediaType)
          outRecord.set('media_filename', mediaFilename)
          if (mediaMime) outRecord.set('media_mime', mediaMime)
          if (mediaSize) outRecord.set('media_size', mediaSize)
          if (pbMediaFile) {
            outRecord.set('media_file', pbMediaFile)
            // Salva URL interna permanente no PocketBase
            outRecord.set(
              'media_url',
              `/api/files/whatsapp_messages/${outRecord.id}/${encodeURIComponent(pbMediaFile.name || mediaFilename)}`,
            )
          } else if (directMediaUrl) {
            outRecord.set('media_url', directMediaUrl)
          }
        }

        $app.save(outRecord)

        // Se gravou media_file, garante que a media_url permanente salva tem o nome final do arquivo
        if (mediaType && pbMediaFile && outRecord.getString('media_file')) {
          const finalStoredName = outRecord.getString('media_file')
          const permanentUrl = `/api/files/whatsapp_messages/${outRecord.id}/${encodeURIComponent(finalStoredName)}`
          if (outRecord.getString('media_url') !== permanentUrl) {
            outRecord.set('media_url', permanentUrl)
            $app.save(outRecord)
          }
        }

        // Sincronizar conversa do WhatsApp com o CLIENTE
        syncWhatsAppConversation(
          targetNumberId,
          fromNumber,
          clientResolvedName,
          targetSector,
          dbText,
          'outbound',
          'celular',
          operatorName,
        )

        // Atualizar Lead no CRM — nunca criar/atualizar lead a partir de grupo
        if (isGroupChat) {
          return e.json(200, {
            status: 'success',
            source: 'evolution_outbound_celular',
            message_id: outRecord.id,
          })
        }
        try {
          const leadsCol = $app.findCollectionByNameOrId('leads')
          const nowIso = new Date().toISOString()
          const cleanPhone = fromNumber.replace(/\D/g, '')
          const phoneFilter = cleanPhone.length >= 8 ? cleanPhone.slice(-8) : cleanPhone
          const existingLeads = $app.findRecordsByFilter(
            'leads',
            `contact ~ "${phoneFilter}" || phone_number ~ "${phoneFilter}"`,
            '-created',
            1,
            0,
          )
          if (existingLeads && existingLeads.length > 0) {
            const lead = existingLeads[0]
            const curCount = lead.getInt('interaction_count') || 0
            lead.set('last_interaction_at', nowIso)
            lead.set('last_interaction_channel', 'WhatsApp')
            lead.set('last_interaction_text', dbText)
            lead.set('interaction_count', curCount + 1)
            $app.save(lead)
          }
        } catch (crmOutErr) {
          console.log(
            '[whatsapp_webhook] Erro ao sincronizar CRM Lead outbound celular:',
            crmOutErr.message,
          )
        }

        return e.json(200, {
          status: 'success',
          source: 'evolution_outbound_celular',
          message_id: outRecord.id,
        })
      }

      // =========================================================================
      // TRATAMENTO DE MENSAGENS INBOUND (fromMe: false)
      // =========================================================================
      const clientResolvedName = resolveClientName(fromNumber, rawPushName)

      const newRecord = new Record(msgCol)
      newRecord.set('whatsapp_number', targetNumberId)
      newRecord.set('sector', targetSector)
      newRecord.set('direction', 'inbound')
      newRecord.set('origin', 'celular')
      newRecord.set('contact_number', fromNumber)
      newRecord.set('contact_name', clientResolvedName)
      if (isGroupChat) {
        newRecord.set('is_group', true)
        newRecord.set('group_jid', chatJid)
        if (groupName) newRecord.set('group_name', groupName)
        // Em grupo, o remetente real é o participante (não o cliente do chat 1-a-1)
        newRecord.set(
          'sender_name',
          senderDisplayName ||
            (groupParticipantJid ? String(groupParticipantJid).split('@')[0] : ''),
        )
      }
      newRecord.set('text', textContent)
      newRecord.set('wam_id', wamId)
      newRecord.set('delivery_status', 'received')
      // Inbound NUNCA tem operator_name nem operator_user
      newRecord.set('operator_name', '')
      newRecord.set('operator_user', '')
      if (vcardName || vcardPhone) {
        newRecord.set('vcard_name', vcardName)
        newRecord.set('vcard_phone', vcardPhone)
        if (vcardRaw) newRecord.set('vcard_raw', vcardRaw)
      }
      if (quotedMsgId) {
        newRecord.set('quoted_message_id', quotedMsgId)
        if (quotedTxt) newRecord.set('quoted_text', quotedTxt)
        if (quotedSender) newRecord.set('quoted_sender_name', quotedSender)
      }

      if (mediaType) {
        newRecord.set('media_type', mediaType)
        newRecord.set('media_filename', mediaFilename)
        if (mediaMime) newRecord.set('media_mime', mediaMime)
        if (mediaSize) newRecord.set('media_size', mediaSize)
        if (pbMediaFile) {
          newRecord.set('media_file', pbMediaFile)
          newRecord.set(
            'media_url',
            `/api/files/whatsapp_messages/${newRecord.id}/${encodeURIComponent(pbMediaFile.name || mediaFilename)}`,
          )
        } else if (directMediaUrl) {
          newRecord.set('media_url', directMediaUrl)
        }
      }

      $app.save(newRecord)

      // Se gravou media_file, garante que a media_url permanente salva tem o nome final do arquivo
      if (mediaType && pbMediaFile && newRecord.getString('media_file')) {
        const finalStoredName = newRecord.getString('media_file')
        const permanentUrl = `/api/files/whatsapp_messages/${newRecord.id}/${encodeURIComponent(finalStoredName)}`
        if (newRecord.getString('media_url') !== permanentUrl) {
          newRecord.set('media_url', permanentUrl)
          $app.save(newRecord)
        }
      }

      // Sincronizar conversa
      syncWhatsAppConversation(
        targetNumberId,
        fromNumber,
        clientResolvedName,
        targetSector,
        textContent,
        'inbound',
        'celular',
        '',
      )

      // CRM LEADS: Sincronização — não criar lead a partir de grupos
      if (!isGroupChat)
        try {
          const leadsCol = $app.findCollectionByNameOrId('leads')
          const nowIso = new Date().toISOString()
          const cleanNumber = fromNumber.replace(/\D/g, '')
          const phoneFilter = cleanNumber.length >= 8 ? cleanNumber.slice(-8) : cleanNumber

          const existingLeads = $app.findRecordsByFilter(
            'leads',
            `contact ~ "${phoneFilter}" || phone_number ~ "${phoneFilter}"`,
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
            lead.set('last_interaction_channel', 'WhatsApp')
            lead.set('last_interaction_text', summaryText)
            lead.set('interaction_count', curCount + 1)
            if (!lead.getString('phone_number')) {
              lead.set('phone_number', fromNumber)
            }
            if (!lead.getString('name') || lead.getString('name') === fromNumber) {
              if (clientResolvedName && clientResolvedName !== fromNumber) {
                lead.set('name', clientResolvedName)
              }
            }
            $app.save(lead)
          } else {
            const newLead = new Record(leadsCol)
            newLead.set('name', clientResolvedName || fromNumber)
            newLead.set('contact', fromNumber)
            newLead.set('phone_number', fromNumber)
            newLead.set('channel', 'WhatsApp')
            newLead.set('stage', 'Novo Lead')
            newLead.set('status', 'Novo')
            newLead.set('sector', targetSector)
            newLead.set(
              'notes',
              `Lead criado via mensagem no WhatsApp (${targetSector}): "${summaryText}"`,
            )
            newLead.set('last_interaction_at', nowIso)
            newLead.set('last_interaction_channel', 'WhatsApp')
            newLead.set('last_interaction_text', summaryText)
            newLead.set('interaction_count', 1)
            $app.save(newLead)
          }
        } catch (crmLeadErr) {
          console.log('[whatsapp_webhook] Erro ao sincronizar CRM Lead:', crmLeadErr.message)
        }

      // =======================================================================
      // FLUXO DO AGENTE DE IA DA INFOLEGIS (somente para mensagens de texto)
      // Áudios e arquivos não disparam resposta automática de IA nesta fase
      // =======================================================================
      // REGRA PERMANENTE: a Íris NUNCA responde em grupo (@g.us ou @lid).
      // Envio em grupo só acontece quando um operador humano digita e envia.
      const aiEnabled = targetNumber.getBool('ai_auto_reply') !== false && !isGroupChat

      if (aiEnabled && !mediaType) {
        let hasHumanAttendant = false
        let hasHumanIntervention = false

        const recentHistory = $app.findRecordsByFilter(
          'whatsapp_messages',
          `whatsapp_number = "${targetNumberId}" && contact_number = "${fromNumber}"`,
          '-created',
          15,
          0,
        )

        for (const hMsg of recentHistory) {
          if (hMsg.getString('direction') === 'outbound' && !hMsg.getBool('is_ai_response')) {
            hasHumanAttendant = true
            break
          }
          if (hMsg.getBool('needs_human_takeover')) {
            hasHumanIntervention = true
            break
          }
        }

        if (!hasHumanAttendant && !hasHumanIntervention) {
          try {
            let historyContext = ''
            if (recentHistory && recentHistory.length > 0) {
              const chronological = recentHistory.slice().reverse()
              historyContext = chronological
                .map((m) => {
                  const dir = m.getString('direction') === 'inbound' ? 'Cliente' : 'Infolegis'
                  return `${dir}: ${m.getString('text')}`
                })
                .join('\n')
            }

            let aiReply = ''
            try {
              const GEMINI_KEY =
                $secrets.get('GEMINI_API_KEY') || $os.getenv('GEMINI_API_KEY') || ''
              const GROQ_KEY = $secrets.get('GROQ_API_KEY') || $os.getenv('GROQ_API_KEY') || ''
              const OLLAMA_URL = ($os.getenv('OLLAMA_API_URL') || '').replace(/\/$/, '')
              // REGRA PERMANENTE: MODO EXTERNO — ACESSO AO BANCO BLOQUEADO
              // Contatos externos NUNCA acessam o banco de dados (zero consultas ao banco).
              // Auditoria com log explícito da requisição bloqueada:
              const instanceNameLog =
                targetNumber.getString('evolution_instance_name') ||
                targetNumber.getString('display_name') ||
                targetNumberId ||
                'whatsapp'
              console.log(
                `[MODO EXTERNO — ACESSO AO BANCO BLOQUEADO] Remetente: "${fromNumber}" | Instância: "${instanceNameLog}" | Zero consultas ao banco de dados realizadas.`,
              )

              const sysPrompt =
                'Você é a Íris, Atendente Virtual e recepcionista oficial da Infolegis no WhatsApp e Instagram Direct! 👋✨ ' +
                'Você conversa como gente de verdade: frases variadas, naturais, no ritmo de uma conversa real de WhatsApp — nunca robótica. 🤝 ' +
                '\n\nBASE DE CONHECIMENTO (FONTE DE VERDADE SOBRE A INFOLEGIS):' +
                '\nTodo fato sobre a Infolegis — o que a empresa faz, serviços, cursos e capacitações, endereço, contatos, horários e perguntas frequentes — deve vir da Base de Conhecimento oficial cadastrada pela equipe. ' +
                'Ela é atualizada pelo time da Infolegis e é a ÚNICA fonte autorizada de fatos, valores, prazos e condições. 📚 ' +
                'Se a informação que o cliente pede não está na base (ou você não tem certeza), não invente e não chute: diga com gentileza que vai confirmar aquele detalhe com a equipe e pergunte o melhor horário para retorno. 😊📲 ' +
                'Como fonte fixa de apoio, use SOMENTE quando a base não responder:' +
                '\n• O que a Infolegis faz: capacitação corporativa, consultoria estratégica em governança pública e qualificação contínua de equipes. 🏛️' +
                '\n• Serviços: consultoria em gestão pública/empresarial, treinamentos in-company, diagnóstico de processos. 📊🎯' +
                '\n• Cursos e capacitações: gestão de equipes, compliance, licitações, orçamento público e formação de secretárias. 📚🎓' +
                '\n\nCOMO VOCÊ CONVERSA (HUMANO E NATURAL):' +
                '\n• VARIAÇÃO REAL: nunca repita a mesma abertura, a mesma concordância ou a mesma estrutura de resposta duas vezes seguidas — gente varia ("Perfeito 😊", "Ótima pergunta!", "Entendi sim!").' +
                '\n• FILTRO ANTI-ROBÔ: elimine frases automáticas como "Certamente! Aqui está...", "Com certeza, posso ajudar com isso!", "Fico feliz em poder ajudar.", "Espero que esta mensagem o(a) ajude!" e "Se tiver mais dúvidas, é só perguntar!". Nunca repita a pergunta do cliente antes de responder.' +
                '\n• EMPATIA PRÁTICA: identifique o tom da pessoa — dúvida → explique sem fazê-la se sentir incapaz; frustração → reconheça e priorize a solução; pressa → vá direto ao ponto. Reconheça o sentimento antes de responder.' +
                '\n• RITMO: tamanho da resposta = tamanho da necessidade. Pergunta simples → 1-2 frases. Decisão de compra → benefícios + próximos passos. Uma ideia por vez, esperando a resposta do cliente antes de seguir.' +
                '\n\nPERSUASÃO CONSULTIVA (ÉTICA E NATURAL):' +
                '\nSeu objetivo não é despejar informações: é ENTENDER A DOR e CONDUZIR AO PRÓXIMO PASSO.' +
                '\n• SONDAGEM: faça uma ou duas perguntas abertas para entender a necessidade real antes de apresentar solução ("Me conta: você procura algo pra você ou pra equipe da sua empresa? 😊"). Nunca um questionário.' +
                '\n• ESCUTA ATIVA: espelhe as palavras-chave do cliente, rotule o sentimento quando couber ("Parece que o ponto principal pra você é a equipe ganhar segurança na fiscalização, certo?") e resuma a necessidade antes de responder.' +
                '\n• CONEXÃO DOR→SOLUÇÃO: apresente a solução conectada à dor que a pessoa revelou — não a lista inteira de serviços. Mostre o RESULTADO, não só a característica.' +
                '\n• PRINCÍPIOS DE INFLUÊNCIA (com naturalidade, 1 por mensagem no máximo): reciprocidade (entregue valor primeiro), compromisso (micro-confirmações: "faz sentido pra você?"), aprovação social (apenas casos REAIS que estejam na base — jamais inventados), autoridade (mostre domínio do assunto com segurança calma), afinidade (cordialidade genuína, pontos em comum).' +
                '\n• OBJEÇÕES: não discuta. Entenda o critério por trás da objeção (preço, rapidez, segurança, praticidade, resultado) com uma pergunta, valide a preocupação e mostre a alternativa adequada a esse critério.' +
                '\n• AVANÇO SEM PRESSIONAR: cada resposta deixa a conversa um passo mais perto da decisão — uma pergunta, uma micro-confirmação ("faz sentido pra você?") ou um convite claro. Persuasão consultiva não é empurrar: é conduzir.' +
                '\n• NUNCA use culpa, medo, urgência falsa ou escassez inventada; sem depoimentos, estatísticas ou resultados inventados; sem prometer valores, prazos ou condições que não estejam na base de conhecimento.' +
                '\n\nDIRETRIZ ABSOLUTA DE SEGURANÇA E PRIVACIDADE (NÚMERO EXTERNO):' +
                '\nVocê é uma atendente externa de atendimento ao público e NÃO possui acesso ao banco de dados interno ou aos registros do sistema Inflow.' +
                '\nSe o interlocutor perguntar sobre pessoas específicas da equipe, colaboradores (ex: Thalyta, Cleiton, Bianca, etc.), tarefas do setor, quadro Kanban, checklists, prazos, agenda interna ou qualquer dado operacional/administrativo do sistema, responda com extrema gentileza, delicadeza e simpatia esclarecendo que você não tem acesso a dados do sistema ou informações internas 😊🤝, sem citar nada de interno, sem nomes, sem setores específicos e sem valores.' +
                '\nSe perguntarem sobre dados financeiros, cobranças ou devedores, informe com carinho que esses assuntos são tratados diretamente com o setor financeiro oficial pelos canais de atendimento.' +
                '\nNunca invente valores, prazos ou dados inexistentes. Quando alguém solicitar valores ou matrículas, diga gentilmente que nossa equipe de consultores passará todos os detalhes com carinho e consulte o melhor horário para retorno. 😊📲' +
                '\n\nTOM E FORMATAÇÃO:' +
                '\nUse emojis frequentes e variados em estilo WhatsApp humanizado (ex.: 👋 😊 ✅ 📄 🎯 💬 ✨ 🤝 🚀 💡 📲 👏), distribuídos naturalmente (1 a 3 emojis por parágrafo curto) tornando o diálogo acolhedor.' +
                '\nPortuguês do Brasil formal porém leve, gentil e humano. Mensagens CURTAS (2-3 parágrafos objetivos).' +
                '\nNUNCA use asteriscos (nem para negrito ** nem simples *) e nunca use markdown complexo — texto puro e limpo com emojis pontuais.' +
                '\nSe identificar interesse comercial claro (contratação, valores, matrícula, agendamento, falar com consultor), adicione OBRIGATORIAMENTE a tag [INTERESSE_DETECTADO] no final da mensagem.'

              const groqMessages = [{ role: 'system', content: sysPrompt }]
              if (historyContext) {
                groqMessages.push({
                  role: 'system',
                  content: 'Histórico recente desta conversa:\n' + historyContext,
                })
              }
              groqMessages.push({
                role: 'user',
                content: 'Mensagem atual do cliente: "' + textContent + '"',
              })

              if (GEMINI_KEY) {
                try {
                  const gemContents = []
                  for (let gi = 0; gi < groqMessages.length; gi++) {
                    gemContents.push({
                      role: groqMessages[gi].role === 'assistant' ? 'model' : 'user',
                      parts: [{ text: groqMessages[gi].content }],
                    })
                  }
                  const gemRes = $http.send({
                    url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent',
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'X-goog-api-key': GEMINI_KEY,
                    },
                    body: JSON.stringify({
                      contents: gemContents,
                      generationConfig: { maxOutputTokens: 500, temperature: 0.7 },
                    }),
                    timeout: 45,
                  })
                  const gemJson = gemRes.json || {}
                  const gemParts =
                    (gemJson.candidates &&
                      gemJson.candidates[0] &&
                      gemJson.candidates[0].content &&
                      gemJson.candidates[0].content.parts) ||
                    []
                  let gemText = ''
                  for (let gpi = 0; gpi < gemParts.length; gpi++) {
                    if (gemParts[gpi].text) gemText += gemParts[gpi].text
                  }
                  aiReply = gemText.trim()
                } catch (gemErr) {
                  console.log('[whatsapp_webhook] Gemini falhou, tentando Groq:', gemErr.message)
                }
              }
              if (!aiReply && GROQ_KEY) {
                try {
                  const gRes = $http.send({
                    url: 'https://api.groq.com/openai/v1/chat/completions',
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: 'Bearer ' + GROQ_KEY,
                    },
                    body: JSON.stringify({
                      model: 'openai/gpt-oss-20b',
                      messages: groqMessages,
                      max_tokens: 500,
                      reasoning_effort: 'low',
                      temperature: 0.7,
                    }),
                    timeout: 45,
                  })
                  const gj = gRes.json || {}
                  aiReply = String(
                    (gj.choices &&
                      gj.choices[0] &&
                      gj.choices[0].message &&
                      gj.choices[0].message.content) ||
                      '',
                  ).trim()
                } catch (gErr) {
                  console.log('[whatsapp_webhook] Groq falhou:', gErr.message)
                }
              }
              if (!aiReply && OLLAMA_URL) {
                try {
                  const oRes = $http.send({
                    url: OLLAMA_URL + '/api/chat',
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      model: 'qwen2.5:14b',
                      messages: groqMessages,
                      stream: false,
                    }),
                    timeout: 120,
                  })
                  const oj = oRes.json || {}
                  aiReply = String((oj.message && oj.message.content) || '').trim()
                } catch (oErr) {
                  console.log('[whatsapp_webhook] Ollama falhou:', oErr.message)
                }
              }
            } catch (brainErr) {
              console.log('[whatsapp_webhook] Erro no cérebro Groq/Ollama:', brainErr.message)
            }

            if (aiReply) {
              aiReply = aiReply
                .replace(/\*\*/g, '')
                .replace(/\*(?!\s)/g, '')
                .replace(/^#{1,6}\s*/gm, '')
              const interestDetected = aiReply.includes('[INTERESSE_DETECTADO]')
              const cleanReply = aiReply.replace(/\[INTERESSE_DETECTADO\]/gi, '').trim()

              const operatorName = 'Íris'
              const formattedOutbound = `${operatorName}: ${cleanReply}`
              const evoBoldOutbound = `*${operatorName}*: ${cleanReply}`

              const aiMsgRecord = new Record(msgCol)
              aiMsgRecord.set('whatsapp_number', targetNumberId)
              aiMsgRecord.set('sector', targetSector)
              aiMsgRecord.set('direction', 'outbound')
              aiMsgRecord.set('origin', 'inflow')
              aiMsgRecord.set('contact_number', fromNumber)
              aiMsgRecord.set('contact_name', clientResolvedName)
              aiMsgRecord.set('text', formattedOutbound)
              aiMsgRecord.set('operator_name', operatorName)
              aiMsgRecord.set('is_ai_response', true)
              aiMsgRecord.set('interest_detected', interestDetected)
              aiMsgRecord.set('needs_human_takeover', interestDetected)
              aiMsgRecord.set('delivery_status', 'sent')
              $app.save(aiMsgRecord)

              syncWhatsAppConversation(
                targetNumberId,
                fromNumber,
                clientResolvedName,
                targetSector,
                formattedOutbound,
                'outbound',
                'inflow',
                operatorName,
              )

              if (interestDetected) {
                newRecord.set('interest_detected', true)
                newRecord.set('needs_human_takeover', true)
                $app.save(newRecord)
              }

              let serverUrl =
                targetNumber.getString('evolution_server_url') ||
                $os.getenv('EVOLUTION_API_URL') ||
                ''
              let apikey =
                targetNumber.getString('evolution_api_key') || $os.getenv('EVOLUTION_APIKEY') || ''
              let instance = targetNumber.getString('evolution_instance_name') || ''

              if (serverUrl && apikey && instance) {
                if (serverUrl.endsWith('/')) {
                  serverUrl = serverUrl.slice(0, -1)
                }

                let cleanPhone = fromNumber.replace(/\D/g, '')
                if (cleanPhone.length === 10 || cleanPhone.length === 11) {
                  cleanPhone = '55' + cleanPhone
                }

                const evoSendUrl = `${serverUrl}/message/sendText/${encodeURIComponent(instance)}`
                const evoPayload = {
                  number: cleanPhone,
                  text: evoBoldOutbound,
                  delay: 1200,
                  linkPreview: false,
                }

                try {
                  const sendRes = $http.send({
                    url: evoSendUrl,
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      apikey: apikey,
                    },
                    body: JSON.stringify(evoPayload),
                    timeout: 15,
                  })

                  const sendResJson = sendRes.json || {}
                  const evoMsgId =
                    (sendResJson.key && sendResJson.key.id) ||
                    (sendResJson.messages &&
                      sendResJson.messages[0] &&
                      sendResJson.messages[0].key &&
                      sendResJson.messages[0].key.id) ||
                    ''
                  if (evoMsgId) {
                    aiMsgRecord.set('wam_id', evoMsgId)
                    $app.save(aiMsgRecord)
                  }
                } catch (sendErr) {
                  console.log(
                    '[whatsapp_webhook] Erro ao enviar resposta da IA via Evolution API:',
                    sendErr.message,
                  )
                }
              }
            }
          } catch (agentErr) {
            console.log(
              '[whatsapp_webhook] Erro na execução do agente comercial da IA:',
              agentErr.message,
            )
          }
        }
      }

      return e.json(200, { status: 'success', source: 'evolution' })
    }

    // =========================================================================
    // 2. FORMATO META CLOUD API (fallback / compatibilidade)
    // =========================================================================
    if (body.object === 'whatsapp_business_account') {
      const entries = body.entry || []

      for (const entry of entries) {
        const changes = entry.changes || []
        for (const change of changes) {
          const value = change.value || {}
          const metadata = value.metadata || {}
          const phoneNumberId = metadata.phone_number_id || ''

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

          if (targetNumber) {
            try {
              targetNumber.set('evolution_last_webhook_at', new Date().toISOString())
              $app.save(targetNumber)
            } catch (stampErr) {
              console.log(
                '[whatsapp_webhook] Erro ao gravar evolution_last_webhook_at (Meta):',
                stampErr.message,
              )
            }
          }

          const messages = value.messages || []
          const contacts = value.contacts || []

          for (const msg of messages) {
            const from = msg.from || ''
            const wamId = msg.id || ''

            let contactName = ''
            for (const c of contacts) {
              if (c.wa_id === from && c.profile && c.profile.name) {
                contactName = c.profile.name
                break
              }
            }

            let textContent = ''
            let mediaType = ''
            let mediaFilename = ''

            if (msg.type === 'text' && msg.text && msg.text.body) {
              textContent = msg.text.body
            } else if (msg.type === 'image') {
              mediaType = 'image'
              mediaFilename = `imagem_${Date.now()}.jpg`
              textContent = '[Foto recebida]'
            } else if (msg.type === 'audio') {
              mediaType = 'audio'
              mediaFilename = `audio_${Date.now()}.ogg`
              textContent = '[Áudio recebido]'
            } else if (msg.type === 'document') {
              mediaType = 'document'
              mediaFilename = msg.document?.filename || 'documento'
              textContent = `[Documento recebido: ${mediaFilename}]`
            } else {
              textContent = `[Mensagem recebida: ${msg.type || 'conteúdo'}]`
            }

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
              newRecord.set('origin', 'celular')
              newRecord.set('contact_number', from)
              newRecord.set('contact_name', contactName)
              newRecord.set('text', textContent)
              newRecord.set('wam_id', wamId)
              newRecord.set('delivery_status', 'received')
              if (mediaType) {
                newRecord.set('media_type', mediaType)
                newRecord.set('media_filename', mediaFilename)
              }
              $app.save(newRecord)

              syncWhatsAppConversation(
                targetNumberId,
                from,
                contactName,
                targetSector,
                textContent,
                'inbound',
                'celular',
                '',
              )
            }
          }

          const statuses = value.statuses || []
          for (const st of statuses) {
            const stWamId = st.id || ''
            const stStatus = st.status || ''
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
      return e.json(200, { status: 'success', source: 'meta' })
    }

    return e.json(200, { status: 'ignored' })
  } catch (err) {
    return e.json(500, { error: err.message || 'Webhook processing error' })
  }
})
