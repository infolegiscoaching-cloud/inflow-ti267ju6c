routerAdd(
  'POST',
  '/backend/v1/whatsapp/send',
  (e) => {
    try {
      const authRecord = e.auth
      if (!authRecord) {
        return e.unauthorizedError('Acesso não autorizado.')
      }

      const body = e.requestInfo().body || {}
      const whatsappNumberId = (body.whatsapp_number_id || '').trim()
      const contactNumber = (body.contact_number || '').trim()
      const text = (body.text || '').trim()
      const customOperatorName = (body.operator_name || '').trim()

      // Parâmetros de mídia / anexo
      const mediaFile = body.media_file || ''
      const mediaType = body.media_type || ''
      const mediaFilename = body.media_filename || ''
      const mediaMime = body.media_mime || ''
      const mediaSize = Number(body.media_size) || 0
      let mediaUrl = body.media_url || ''
      const mediaBase64 = body.media_base64 || ''
      const isMedia = Boolean(mediaType || mediaFile || mediaUrl || mediaBase64)

      if (!whatsappNumberId || !contactNumber) {
        return e.json(400, {
          error: 'Parâmetros obrigatórios: whatsapp_number_id, contact_number.',
        })
      }

      if (!text && !isMedia) {
        return e.json(400, {
          error: 'A mensagem deve conter texto ou arquivo de mídia anexado.',
        })
      }

      // 1. Obter número de WhatsApp configurado
      let numberRecord
      try {
        numberRecord = $app.findRecordById('whatsapp_numbers', whatsappNumberId)
      } catch (_) {
        return e.json(404, { error: 'Número de WhatsApp não encontrado no sistema.' })
      }

      const sector = numberRecord.getString('sector')

      // 2. Verificar se o colaborador está autorizado para este número
      const isGestor = authRecord.getString('role') === 'gestor'
      let operatorName = customOperatorName || authRecord.getString('name') || 'Atendente'

      if (!isGestor) {
        // Verificar se usuário tem atribuição ativa ou se o setor bate
        const assignments = $app.findRecordsByFilter(
          'whatsapp_assignments',
          `whatsapp_number = "${whatsappNumberId}" && user = "${authRecord.id}" && is_active = true`,
          '-created',
          1,
          0,
        )

        if (!assignments || assignments.length === 0) {
          const userSector = authRecord.getString('sector')
          if (userSector !== sector) {
            return e.json(403, {
              error: `Você não está autorizado a atender pelo número do setor ${sector}. Solicite ao gestor ou assuma o atendimento com seu nome.`,
            })
          }
        } else {
          const registeredName = assignments[0].getString('operator_name')
          if (registeredName) {
            operatorName = registeredName
          }
        }
      }

      const quotedMessageId = body.quoted_message_id || ''
      const quotedText = body.quoted_text || ''
      const quotedSenderName = body.quoted_sender_name || ''
      // Registro já criado no espelho (anexo): atualiza em vez de duplicar
      const existingMessageId = (body.existing_message_id || '').trim()

      // Converte bytes para base64 (goja não expõe Buffer/btoa)
      const bytesToBase64 = (bytes) => {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
        const parts = []
        const len = bytes.length
        for (let i = 0; i < len; i += 3) {
          const b1 = bytes[i]
          const b2 = i + 1 < len ? bytes[i + 1] : 0
          const b3 = i + 2 < len ? bytes[i + 2] : 0
          parts.push(
            chars[b1 >> 2] +
              chars[((b1 & 3) << 4) | (b2 >> 4)] +
              (i + 1 < len ? chars[((b2 & 15) << 2) | (b3 >> 6)] : '=') +
              (i + 2 < len ? chars[b3 & 63] : '='),
          )
        }
        return parts.join('')
      }

      // Lê o arquivo de mídia armazenado no próprio PocketBase (registro
      // whatsapp_messages, campo media_file) e devolve o conteúdo em base64 cru.
      // A Evolution API exige base64 ou URL pública — caminhos relativos
      // (/api/files/...) não são legíveis por ela, por isso a conversão é feita
      // server-side, sem depender do frontend.
      const readStoredMediaAsBase64 = (msgRecord, filename) => {
        let fsys = null
        let reader = null
        try {
          const fileKey = `${msgRecord.baseFilesPath()}/${filename}`
          fsys = $app.newFilesystem()
          reader = fsys.getReader(fileKey)
          const bytes = toBytes(reader)
          if (!bytes || bytes.length === 0) return ''
          return bytesToBase64(bytes)
        } catch (err) {
          console.log('[whatsapp_send] Erro ao ler mídia do armazenamento PocketBase:', err.message)
          return ''
        } finally {
          try {
            if (reader) reader.close()
          } catch (_) {}
          try {
            if (fsys) fsys.close()
          } catch (_) {}
        }
      }

      // Captura do erro real de envio (gravado em error_message quando falha)
      let errorMessage = ''
      // Resolve a mídia em base64 server-side: usa o base64 recebido do
      // frontend (se houver) ou lê o arquivo do armazenamento PocketBase.
      let evoMediaBase64 = ''
      if (isMedia) {
        if (mediaBase64) {
          evoMediaBase64 = mediaBase64.includes('base64,')
            ? mediaBase64.split('base64,')[1]
            : mediaBase64
        } else if (mediaFile) {
          let storedMsg = null
          try {
            storedMsg = existingMessageId
              ? $app.findRecordById('whatsapp_messages', existingMessageId)
              : null
          } catch (_) {
            storedMsg = null
          }
          if (storedMsg && storedMsg.getString('media_file')) {
            evoMediaBase64 = readStoredMediaAsBase64(storedMsg, storedMsg.getString('media_file'))
          }
        }
        if (!evoMediaBase64) {
          errorMessage = mediaFile
            ? 'Arquivo de mídia não encontrado no armazenamento do PocketBase. Reenvie o anexo.'
            : 'Nenhuma mídia válida (base64 ou arquivo armazenado) foi recebida para o envio.'
        }
      }

      // Resolve o wam_id real da mensagem citada (o id pode ser interno do PocketBase)
      const resolveQuotedWamId = () => {
        try {
          const qRec = $app.findRecordById('whatsapp_messages', quotedMessageId)
          return (qRec && qRec.getString('wam_id')) || quotedMessageId
        } catch (_) {
          return quotedMessageId
        }
      }

      // Regra de negócio mantida: Toda mensagem enviada pela empresa deve identificar quem é o colaborador
      // Ex: "Cleiton: Olá, como posso ajudar?" (sem colchetes)
      let formattedText = text
      // Normalizar colchetes prévios
      const bracketPrefix = `[${operatorName}]: `
      if (formattedText.startsWith(bracketPrefix)) {
        formattedText = formattedText.slice(bracketPrefix.length)
      }
      const plainPrefix = `${operatorName}: `
      if (formattedText.startsWith(plainPrefix)) {
        formattedText = formattedText.slice(plainPrefix.length)
      }
      const boldPrefix = `*${operatorName}*: `
      if (formattedText.startsWith(boldPrefix)) {
        formattedText = formattedText.slice(boldPrefix.length)
      }
      const boldColonPrefix = `*${operatorName}:* `
      if (formattedText.startsWith(boldColonPrefix)) {
        formattedText = formattedText.slice(boldColonPrefix.length)
      }

      // No WhatsApp externo, remetente em negrito sem colchetes: *Nome*: mensagem
      const evoBoldPrefix = `*${operatorName}*: `
      // Grupos (@g.us / @lid): texto SEM prefixo de atendente — o WhatsApp mostra
      // o nome de quem enviou naturalmente dentro do grupo.
      const isGroupSend = contactNumber.includes('@g.us') || contactNumber.includes('@lid')
      let externalFormattedText = isGroupSend ? formattedText : `${evoBoldPrefix}${formattedText}`
      // Para o banco e histórico local: "Nome: mensagem"
      let dbFormattedText = `${plainPrefix}${formattedText}`

      // 3. Formatar número do destinatário (apenas dígitos, código do país)
      // Grupos passam o JID completo e não recebem prefixo de país
      let cleanedPhone = contactNumber
      if (!isGroupSend) {
        cleanedPhone = contactNumber.replace(/\D/g, '')
        if (cleanedPhone.length === 10 || cleanedPhone.length === 11) {
          cleanedPhone = '55' + cleanedPhone
        }
      }

      // REDE DE PROTEÇÃO CONTRA DUPLICAÇÃO: antes de despachar à Evolution/Meta,
      // verifica se uma mensagem outbound IDÊNTICA (mesma linha, mesmo contato,
      // mesmo texto) já foi confirmada pela API (wam_id preenchido) nos últimos
      // ~10 segundos. Duplo disparo do frontend (Enter + botão, duplo-clique,
      // re-render) chega aqui 2x e o cliente receberia a mesma mensagem 2x —
      // nesse caso NÃO reenvia: apenas retorna o registro já enviado.
      if (text && !existingMessageId) {
        let recent = []
        try {
          recent = $app.findRecordsByFilter(
            'whatsapp_messages',
            `whatsapp_number = "${whatsappNumberId}" && contact_number = "${cleanedPhone}" && direction = "outbound" && text = "${text}" && wam_id != ""`,
            '-created',
            1,
            0,
          )
        } catch (dedupeErr) {
          console.log('[whatsapp_send] dedupe: erro ao buscar recentes:', dedupeErr.message)
          recent = []
        }
        if (recent && recent.length > 0) {
          let candidate = recent[0]
          let recentText = candidate.getString('text') || ''
          let recentWamId = candidate.getString('wam_id') || ''
          // O texto gravado no espelho vem com prefixo "Nome: " — comparar sem prefixo
          let normalizedRecent = recentText
          if (normalizedRecent.startsWith(plainPrefix)) {
            normalizedRecent = normalizedRecent.slice(plainPrefix.length)
          }
          if (normalizedRecent === text && recentWamId) {
            let createdStr = candidate.getString('created') || ''
            let createdMs = createdStr ? new Date(createdStr).getTime() : NaN
            let nowMs = Date.now()
            if (!isNaN(createdMs) && nowMs - createdMs <= 10 * 1000) {
              console.log(
                `[whatsapp_send] dedupe: envio idêntico já confirmado (${recentWamId}) há ${nowMs - createdMs}ms — não reenviando.`,
              )
              return e.json(200, {
                success: true,
                message_id: candidate.id,
                wam_id: recentWamId,
                operator_name: candidate.getString('operator_name') || operatorName,
                text: recentText,
                deduped: true,
              })
            }
          }
        }
      }

      // 4. Obter credenciais: Evolution API (prioritária) ou Meta API (fallback)
      // Checa variáveis de ambiente do backend ou campos do número
      let evolutionServerUrl =
        numberRecord.getString('evolution_server_url') ||
        $os.getenv('EVOLUTION_API_URL') ||
        $os.getenv('EVOLUTION_SERVER_URL') ||
        ''
      let evolutionApiKey =
        numberRecord.getString('evolution_api_key') ||
        $os.getenv('EVOLUTION_APIKEY') ||
        $os.getenv('EVOLUTION_API_KEY') ||
        ''
      let evolutionInstance =
        numberRecord.getString('evolution_instance_name') ||
        numberRecord.getString('phone_number_id') ||
        ''

      const phoneNumberId = numberRecord.getString('phone_number_id')
      const accessToken = numberRecord.getString('access_token')

      const hasEvolution = Boolean(evolutionServerUrl && evolutionApiKey && evolutionInstance)
      const hasMeta = Boolean(phoneNumberId && accessToken)

      if (!hasEvolution && !hasMeta) {
        return e.json(400, {
          error:
            'Este número de WhatsApp ainda não possui credenciais configuradas da Evolution API (Server URL, API Key e Instância) nem da Meta Cloud API. Configure no painel de gestão para ativar o envio real.',
          needs_credentials: true,
          number_id: whatsappNumberId,
          sector: sector,
        })
      }

      let wamId = ''
      let sendSuccess = false

      // TENTATIVA 1: Evolution API
      if (hasEvolution) {
        if (evolutionServerUrl.endsWith('/')) {
          evolutionServerUrl = evolutionServerUrl.slice(0, -1)
        }

        if (isMedia && evoMediaBase64) {
          // Envio de mídia via Evolution API (/message/sendMedia)
          const evoMediaUrl = `${evolutionServerUrl}/message/sendMedia/${encodeURIComponent(evolutionInstance)}`
          let evoMediaType = 'document'
          if (mediaType === 'image') evoMediaType = 'image'
          else if (mediaType === 'audio') evoMediaType = 'audio'
          else if (mediaType === 'video') evoMediaType = 'video'

          const evoPayload = {
            number: cleanedPhone,
            mediatype: evoMediaType,
            mimetype: mediaMime || 'application/octet-stream',
            caption: externalFormattedText || '',
            media: evoMediaBase64,
            fileName: mediaFilename || 'arquivo',
            delay: 1200,
          }
          if (isGroupSend && quotedMessageId) {
            evoPayload.options = {
              quoted: {
                key: { id: resolveQuotedWamId(), remoteJid: cleanedPhone },
              },
            }
          }

          try {
            const response = $http.send({
              url: evoMediaUrl,
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                apikey: evolutionApiKey,
              },
              body: JSON.stringify(evoPayload),
              timeout: 30,
            })

            const resJson = response.json || {}
            if (response.statusCode >= 200 && response.statusCode < 300) {
              sendSuccess = true
              wamId =
                (resJson.key && resJson.key.id) ||
                (resJson.messages &&
                  resJson.messages[0] &&
                  resJson.messages[0].key &&
                  resJson.messages[0].key.id) ||
                `evo_${Date.now()}`
            } else {
              errorMessage =
                (resJson.response && resJson.response.message) ||
                resJson.message ||
                `Erro Evolution API Media (${response.statusCode})`
            }
          } catch (evoErr) {
            errorMessage =
              evoErr.message ||
              'Falha ao conectar ao servidor da Evolution API para envio de mídia.'
          }
        } else if (!isMedia) {
          // Envio de texto normal via Evolution API
          const evoUrl = `${evolutionServerUrl}/message/sendText/${encodeURIComponent(evolutionInstance)}`
          const evoPayload = {
            number: cleanedPhone,
            text: externalFormattedText,
            delay: 1200,
            linkPreview: false,
          }

          // Se houver mensagem citada (quote/reply)
          if (quotedMessageId) {
            // Grupo: jid da citação é o próprio jid do grupo (sem @s.whatsapp.net)
            evoPayload.quoted = {
              key: {
                id: resolveQuotedWamId(),
                remoteJid: isGroupSend ? cleanedPhone : `${cleanedPhone}@s.whatsapp.net`,
              },
              message: {
                conversation: quotedText || 'Mensagem citada',
              },
            }
          }

          try {
            const response = $http.send({
              url: evoUrl,
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                apikey: evolutionApiKey,
              },
              body: JSON.stringify(evoPayload),
              timeout: 20,
            })

            const resJson = response.json || {}

            if (response.statusCode >= 200 && response.statusCode < 300) {
              sendSuccess = true
              wamId =
                (resJson.key && resJson.key.id) ||
                (resJson.messages &&
                  resJson.messages[0] &&
                  resJson.messages[0].key &&
                  resJson.messages[0].key.id) ||
                `evo_${Date.now()}`
            } else {
              errorMessage =
                (resJson.response && resJson.response.message) ||
                resJson.message ||
                `Erro Evolution API (${response.statusCode})`
            }
          } catch (evoErr) {
            errorMessage = evoErr.message || 'Falha ao conectar ao servidor da Evolution API.'
          }
        }
      }

      // TENTATIVA 2: Meta Cloud API (se não enviou via Evolution e tem credenciais Meta)
      if (!sendSuccess && hasMeta) {
        const graphUrl = `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`
        let metaPayload = null

        if (
          isMedia &&
          mediaUrl &&
          (mediaUrl.startsWith('http://') || mediaUrl.startsWith('https://'))
        ) {
          // A Meta Cloud API só aceita URL pública para mídia (não base64 nem
          // caminho relativo do PocketBase): sem URL utilizável, não envia e
          // preserva o erro já registrado (ex. arquivo não encontrado).
          let metaMediaType = 'document'
          if (mediaType === 'image') metaMediaType = 'image'
          else if (mediaType === 'audio') metaMediaType = 'audio'
          else if (mediaType === 'video') metaMediaType = 'video'

          metaPayload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: cleanedPhone,
            type: metaMediaType,
            [metaMediaType]: {
              link: mediaUrl,
              caption: externalFormattedText || undefined,
              filename: mediaFilename || undefined,
            },
          }
        } else if (isMedia) {
          // Mídia sem URL pública utilizável: nada a enviar via Meta
          metaPayload = null
        } else {
          metaPayload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: cleanedPhone,
            type: 'text',
            text: {
              preview_url: false,
              body: externalFormattedText,
            },
          }
        }

        if (metaPayload) {
          try {
            const response = $http.send({
              url: graphUrl,
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${accessToken}`,
              },
              body: JSON.stringify(metaPayload),
              timeout: 25,
            })

            const resBody = response.json || {}
            if (response.statusCode >= 200 && response.statusCode < 300) {
              sendSuccess = true
              wamId =
                resBody.messages && resBody.messages[0] && resBody.messages[0].id
                  ? resBody.messages[0].id
                  : `meta_${Date.now()}`
            } else {
              errorMessage =
                (resBody.error && resBody.error.message) ||
                `Erro retornado pelo WhatsApp Meta (status ${response.statusCode})`
            }
          } catch (metaErr) {
            errorMessage = metaErr.message || 'Falha ao conectar à API da Meta.'
          }
        }
      }

      // Se falhou nas duas APIs
      if (!sendSuccess) {
        const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
        // Se o frontend já criou o registro do anexo, atualiza-o (não duplica)
        let failedMsg = null
        if (existingMessageId) {
          try {
            failedMsg = $app.findRecordById('whatsapp_messages', existingMessageId)
          } catch (_) {
            failedMsg = null
          }
        }
        if (!failedMsg) {
          failedMsg = new Record(msgCol)
          failedMsg.set('whatsapp_number', whatsappNumberId)
          failedMsg.set('sector', sector)
          failedMsg.set('direction', 'outbound')
          failedMsg.set('contact_number', cleanedPhone)
          failedMsg.set('contact_name', body.contact_name || '')
          if (isGroupSend) {
            failedMsg.set('is_group', true)
            failedMsg.set('group_jid', cleanedPhone)
            if (body.group_name) failedMsg.set('group_name', body.group_name)
            failedMsg.set('sender_name', operatorName)
          }
        }
        failedMsg.set(
          'text',
          dbFormattedText || (mediaFilename ? `[Arquivo: ${mediaFilename}]` : ''),
        )
        failedMsg.set('operator_user', authRecord.id)
        failedMsg.set('operator_name', operatorName)
        if (isMedia) {
          if (mediaFile) failedMsg.set('media_file', mediaFile)
          if (mediaType) failedMsg.set('media_type', mediaType)
          if (mediaFilename) failedMsg.set('media_filename', mediaFilename)
          if (mediaMime) failedMsg.set('media_mime', mediaMime)
          if (mediaSize) failedMsg.set('media_size', mediaSize)
          if (mediaUrl) failedMsg.set('media_url', mediaUrl)
        }
        failedMsg.set('delivery_status', 'failed')
        failedMsg.set('error_message', errorMessage)
        $app.save(failedMsg)
        console.log(`[whatsapp_send] Falha no envio para ${cleanedPhone}: ${errorMessage}`)

        return e.json(400, {
          error: `Falha no envio da mensagem: ${errorMessage}`,
        })
      }

      // Sucesso no envio: persistir com status sent
      const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
      // Anexo: atualiza o registro já criado pelo frontend em vez de duplicar
      let newMsg = null
      if (existingMessageId) {
        try {
          newMsg = $app.findRecordById('whatsapp_messages', existingMessageId)
        } catch (_) {
          newMsg = null
        }
      }
      if (!newMsg) {
        newMsg = new Record(msgCol)
        newMsg.set('whatsapp_number', whatsappNumberId)
        newMsg.set('sector', sector)
        newMsg.set('direction', 'outbound')
        newMsg.set('contact_number', cleanedPhone)
        newMsg.set('contact_name', body.contact_name || '')
        if (isGroupSend) {
          newMsg.set('is_group', true)
          newMsg.set('group_jid', cleanedPhone)
          if (body.group_name) newMsg.set('group_name', body.group_name)
          newMsg.set('sender_name', operatorName)
        }
      }
      newMsg.set('text', dbFormattedText || (mediaFilename ? `[Arquivo: ${mediaFilename}]` : ''))
      newMsg.set('operator_user', authRecord.id)
      newMsg.set('operator_name', operatorName)
      newMsg.set('wam_id', wamId)
      newMsg.set('delivery_status', 'sent')
      if (isMedia) {
        if (mediaFile) newMsg.set('media_file', mediaFile)
        if (mediaType) newMsg.set('media_type', mediaType)
        if (mediaFilename) newMsg.set('media_filename', mediaFilename)
        if (mediaMime) newMsg.set('media_mime', mediaMime)
        if (mediaSize) newMsg.set('media_size', mediaSize)
        if (mediaUrl) newMsg.set('media_url', mediaUrl)
      }
      if (quotedMessageId) {
        newMsg.set('quoted_message_id', quotedMessageId)
        newMsg.set('quoted_text', quotedText)
        newMsg.set('quoted_sender_name', quotedSenderName)
      }
      // Quando um atendente humano responde manualmente, a conversa passa a ser gerida por humano
      newMsg.set('needs_human_takeover', false)
      $app.save(newMsg)

      // Atualizar ou vincular atendente na conversa (whatsapp_conversations)
      try {
        const convs = $app.findRecordsByFilter(
          'whatsapp_conversations',
          `whatsapp_number = "${whatsappNumberId}" && contact_number = "${cleanedPhone}"`,
          '-created',
          1,
          0,
        )
        if (convs && convs.length > 0) {
          const conv = convs[0]
          conv.set('current_operator_name', operatorName)
          conv.set('status', 'em_atendimento')
          conv.set('last_message_at', new Date().toISOString())
          conv.set('last_message_text', dbFormattedText)
          conv.set('last_message_direction', 'outbound')
          $app.save(conv)
        }
      } catch (convSaveErr) {
        console.log(
          '[whatsapp_send] Erro ao sincronizar conversa com operador:',
          convSaveErr.message,
        )
      }

      // CRM LEADS: Registrar interação no Lead — nunca em grupo
      if (!isGroupSend)
        try {
          const leadsCol = $app.findCollectionByNameOrId('leads')
          const nowIso = new Date().toISOString()
          const cleanNumber = cleanedPhone.replace(/\D/g, '')
          const phoneFilter = cleanNumber.length >= 8 ? cleanNumber.slice(-8) : cleanNumber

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
            lead.set('last_interaction_text', dbFormattedText)
            lead.set('interaction_count', curCount + 1)
            if (!lead.getString('assignee')) {
              lead.set('assignee', authRecord.id)
            }
            $app.save(lead)
          }
        } catch (crmOutboundErr) {
          console.log('[whatsapp_send] Erro ao registrar interação no CRM:', crmOutboundErr.message)
        }

      return e.json(200, {
        success: true,
        message_id: newMsg.id,
        wam_id: wamId,
        operator_name: operatorName,
        text: dbFormattedText || (mediaFilename ? `[Arquivo: ${mediaFilename}]` : ''),
        media_type: isMedia ? mediaType : undefined,
        media_filename: isMedia ? mediaFilename : undefined,
      })
    } catch (err) {
      return e.json(500, {
        error: err.message || 'Erro interno ao processar envio do WhatsApp.',
      })
    }
  },
  $apis.requireAuth(),
)
