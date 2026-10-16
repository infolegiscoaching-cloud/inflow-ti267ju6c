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

      // Se a mensagem foi enviada pelo próprio número (fromMe: true), ignoramos no inbound
      const key = data.key || {}
      if (key.fromMe === true) {
        return e.json(200, { status: 'ignored_outbound' })
      }

      // Obter remoteJid (ex: '5567999999999@s.whatsapp.net')
      const remoteJid = key.remoteJid || data.remoteJid || ''
      // Ignorar mensagens de grupos (@g.us) ou status/broadcast
      if (remoteJid.includes('@g.us') || remoteJid.includes('status@broadcast')) {
        return e.json(200, { status: 'ignored_group_or_status' })
      }

      let fromNumber = remoteJid.replace('@s.whatsapp.net', '').replace('@lid', '').trim()
      const wamId = key.id || data.id || ''
      const pushName = data.pushName || data.name || fromNumber

      // Extrair o conteúdo e detectar tipo de mídia
      let textContent = ''
      let mediaType = '' // 'audio' | 'document' | 'image' | 'video'
      let mediaFilename = ''
      let mediaMime = ''
      let mediaSize = 0
      let directMediaUrl = ''
      let inlineBase64 = ''

      const messageObj = data.message || {}
      const rawMediaType = String(data.messageType || '').toLowerCase()

      // 1. ÁUDIO
      if (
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
          mediaType === 'audio' ? '[Áudio recebido]' : `[Arquivo recebido: ${mediaFilename}]`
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

      // Salvar a mensagem inbound no banco de dados
      const newRecord = new Record(msgCol)
      newRecord.set('whatsapp_number', targetNumberId)
      newRecord.set('sector', targetSector)
      newRecord.set('direction', 'inbound')
      newRecord.set('contact_number', fromNumber)
      newRecord.set('contact_name', pushName)
      newRecord.set('text', textContent)
      newRecord.set('wam_id', wamId)
      newRecord.set('delivery_status', 'received')

      if (mediaType) {
        newRecord.set('media_type', mediaType)
        newRecord.set('media_filename', mediaFilename)
        if (mediaMime) newRecord.set('media_mime', mediaMime)
        if (mediaSize) newRecord.set('media_size', mediaSize)
        if (directMediaUrl) newRecord.set('media_url', directMediaUrl)
        if (pbMediaFile) {
          newRecord.set('media_file', pbMediaFile)
        }
      }

      $app.save(newRecord)

      // CRM LEADS: Sincronização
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
          $app.save(lead)
        } else {
          const newLead = new Record(leadsCol)
          newLead.set('name', pushName || fromNumber)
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
      const aiEnabled = targetNumber.getBool('ai_auto_reply') !== false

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
              const sysPrompt =
                'Você é o Agente Comercial e Atendente Virtual da Infolegis no WhatsApp. ' +
                'Apresenta a Infolegis (capacitação corporativa, consultoria em governança pública, treinamentos in-company) com cordialidade e profissionalismo. ' +
                'NUNCA invente valores, datas ou cursos específicos — diga que a equipe especializada passará os detalhes e pergunte o melhor horário. ' +
                'Português do Brasil formal, gentil, empático. Mensagens CURTAS (2-3 parágrafos). ' +
                'REGRA ABSOLUTA DE FORMATAÇÃO: NUNCA use asteriscos (nem para negrito **nem simples *) e nunca use markdown — texto puro e limpo, ideal para WhatsApp. ' +
                'Se identificar interesse comercial (contratação, valores, matrícula, agendamento, falar com consultor), ' +
                'adicione OBRIGATORIAMENTE a tag [INTERESSE_DETECTADO] no final da mensagem.'

              const groqMessages = [{ role: 'system', content: sysPrompt }]
              if (historyContext) {
                groqMessages.push({
                  role: 'system',
                  content: 'Histórico recente da conversa:\n' + historyContext,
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
              aiMsgRecord.set('contact_number', fromNumber)
              aiMsgRecord.set('contact_name', pushName)
              aiMsgRecord.set('text', formattedOutbound)
              aiMsgRecord.set('operator_name', operatorName)
              aiMsgRecord.set('is_ai_response', true)
              aiMsgRecord.set('interest_detected', interestDetected)
              aiMsgRecord.set('needs_human_takeover', interestDetected)
              aiMsgRecord.set('delivery_status', 'sent')
              $app.save(aiMsgRecord)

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
