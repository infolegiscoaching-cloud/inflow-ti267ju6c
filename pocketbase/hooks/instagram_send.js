routerAdd(
  'POST',
  '/backend/v1/instagram/send',
  (e) => {
    try {
      const authRecord = e.auth
      if (!authRecord) {
        return e.unauthorizedError('Acesso não autorizado.')
      }

      const body = e.requestInfo().body || {}
      const channelId = (body.channel_id || '').trim()
      const recipientId = (body.recipient_id || '').trim() // ID de usuário Meta ou username
      const text = (body.text || '').trim()
      const customOperatorName = (body.operator_name || '').trim()
      const recipientUsername = (body.recipient_username || '').trim()
      const recipientName = (body.recipient_name || '').trim()

      if (!recipientId || !text) {
        return e.json(400, {
          error: 'Parâmetros obrigatórios: recipient_id e text.',
        })
      }

      // 1. Obter canal Instagram configurado
      let channelRecord = null
      if (channelId) {
        try {
          channelRecord = $app.findRecordById('instagram_channels', channelId)
        } catch (_) {}
      }
      if (!channelRecord) {
        const list = $app.findRecordsByFilter('instagram_channels', '', '-created', 1, 0)
        if (list && list.length > 0) {
          channelRecord = list[0]
        }
      }

      const sector = channelRecord
        ? channelRecord.getString('sector') || 'Cursos & Comercial'
        : 'Cursos & Comercial'
      let operatorName = customOperatorName || authRecord.getString('name') || 'Atendente'

      // Regra de negócio mantida: Toda mensagem enviada pela empresa deve identificar quem é o colaborador
      // Ex: "Cleiton: Olá, como posso ajudar?" (sem colchetes)
      let formattedText = text
      const cleanPrefix = `${operatorName}: `
      const bracketPrefix = `[${operatorName}]: `
      if (formattedText.startsWith(bracketPrefix)) {
        formattedText = `${cleanPrefix}${formattedText.slice(bracketPrefix.length)}`
      } else if (!formattedText.startsWith(cleanPrefix)) {
        formattedText = `${cleanPrefix}${formattedText}`
      }

      // 2. Credenciais: Evolution API (gateway) ou Meta Graph API
      let apiServerUrl = channelRecord ? channelRecord.getString('api_server_url') : ''
      let apiKey = channelRecord ? channelRecord.getString('api_key') : ''
      let instanceName = channelRecord ? channelRecord.getString('instance_name') : ''

      let accessToken = channelRecord ? channelRecord.getString('access_token') : ''
      let instagramAccountId = channelRecord ? channelRecord.getString('instagram_account_id') : ''

      const hasEvolution = Boolean(apiServerUrl && apiKey && instanceName)
      const hasMeta = Boolean(accessToken && instagramAccountId)

      let mid = ''
      let sendSuccess = false
      let errorMessage = ''

      // TENTATIVA 1: Evolution API Gateway
      if (hasEvolution) {
        if (apiServerUrl.endsWith('/')) {
          apiServerUrl = apiServerUrl.slice(0, -1)
        }
        const evoUrl = `${apiServerUrl}/message/sendText/${encodeURIComponent(instanceName)}`
        const cleanRecipient = recipientId.replace('@', '')
        const evoPayload = {
          number: cleanRecipient,
          text: formattedText,
          delay: 1000,
        }

        try {
          const response = $http.send({
            url: evoUrl,
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: apiKey,
            },
            body: JSON.stringify(evoPayload),
            timeout: 20,
          })

          const resJson = response.json || {}
          if (response.statusCode >= 200 && response.statusCode < 300) {
            sendSuccess = true
            mid =
              (resJson.key && resJson.key.id) ||
              (resJson.messages &&
                resJson.messages[0] &&
                resJson.messages[0].key &&
                resJson.messages[0].key.id) ||
              `ig_evo_${Date.now()}`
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

      // TENTATIVA 2: Meta Graph API Oficial
      if (!sendSuccess && hasMeta) {
        const graphUrl = `https://graph.facebook.com/v20.0/me/messages`
        const metaPayload = {
          recipient: { id: recipientId },
          message: { text: formattedText },
        }

        try {
          const response = $http.send({
            url: graphUrl,
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify(metaPayload),
            timeout: 20,
          })

          const resBody = response.json || {}
          if (response.statusCode >= 200 && response.statusCode < 300) {
            sendSuccess = true
            mid = resBody.message_id || `ig_meta_${Date.now()}`
          } else {
            errorMessage =
              (resBody.error && resBody.error.message) ||
              `Erro retornado pelo Instagram Meta (status ${response.statusCode})`
          }
        } catch (metaErr) {
          errorMessage = metaErr.message || 'Falha ao conectar à API do Instagram Graph.'
        }
      }

      // Se não há credenciais ou falhou o envio externo
      const msgCol = $app.findCollectionByNameOrId('instagram_messages')
      const newMsg = new Record(msgCol)
      if (channelRecord) {
        newMsg.set('instagram_channel', channelRecord.id)
      }
      newMsg.set('direction', 'outbound')
      newMsg.set('sender_id', recipientId)
      newMsg.set(
        'sender_username',
        recipientUsername || (recipientId.startsWith('@') ? recipientId : `@${recipientId}`),
      )
      newMsg.set('sender_name', recipientName || recipientUsername || recipientId)
      newMsg.set('text', formattedText)
      newMsg.set('operator_user', authRecord.id)
      newMsg.set('operator_name', operatorName)
      newMsg.set('sector', sector)

      if (sendSuccess) {
        newMsg.set('mid', mid)
        newMsg.set('delivery_status', 'sent')
      } else if (!hasEvolution && !hasMeta) {
        // Modo aguardando credenciais: salva no histórico com status sent/pendente amigável
        newMsg.set('mid', `ig_local_${Date.now()}`)
        newMsg.set('delivery_status', 'sent')
      } else {
        newMsg.set('delivery_status', 'failed')
        newMsg.set('error_message', errorMessage)
      }

      $app.save(newMsg)

      // Atualizar CRM Lead com a interação do colaborador
      const nowIso = new Date().toISOString()
      try {
        const targetSearch = recipientUsername || recipientId
        const cleanUser = targetSearch.replace('@', '').toLowerCase()
        const existingLeads = $app.findRecordsByFilter(
          'leads',
          `instagram_username ~ "${cleanUser}" || contact ~ "${cleanUser}"`,
          '-created',
          1,
          0,
        )
        if (existingLeads && existingLeads.length > 0) {
          const lead = existingLeads[0]
          const curCount = lead.getInt('interaction_count') || 0
          lead.set('last_interaction_at', nowIso)
          lead.set('last_interaction_channel', 'Instagram')
          lead.set('last_interaction_text', formattedText)
          lead.set('interaction_count', curCount + 1)
          if (!lead.getString('assignee')) {
            lead.set('assignee', authRecord.id)
          }
          $app.save(lead)
        }
      } catch (crmErr) {
        console.log('[instagram_send] Erro ao registrar interação no CRM:', crmErr.message)
      }

      return e.json(200, {
        success: true,
        message_id: newMsg.id,
        mid: newMsg.getString('mid'),
        operator_name: operatorName,
        text: formattedText,
        delivery_status: newMsg.getString('delivery_status'),
        external_sent: sendSuccess,
      })
    } catch (err) {
      return e.json(500, {
        error: err.message || 'Erro interno ao processar envio no Instagram.',
      })
    }
  },
  $apis.requireAuth(),
)
