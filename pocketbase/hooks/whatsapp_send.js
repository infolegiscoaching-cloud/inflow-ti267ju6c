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

      if (!whatsappNumberId || !contactNumber || !text) {
        return e.json(400, {
          error: 'Parâmetros obrigatórios: whatsapp_number_id, contact_number e text.',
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
          // Checar se o setor do colaborador é o mesmo do número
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

      // Regra de negócio: Toda mensagem enviada pela empresa deve identificar quem é o colaborador
      // Ex: "[Cleiton]: Olá, como posso ajudar?"
      // Se a mensagem já contiver a identificação do operador no início, não duplicar
      let formattedText = text
      const prefix = `[${operatorName}]: `
      if (!formattedText.startsWith(prefix)) {
        formattedText = `${prefix}${formattedText}`
      }

      const phoneNumberId = numberRecord.getString('phone_number_id')
      const accessToken = numberRecord.getString('access_token')

      // 3. Checagem de credenciais reais da WhatsApp Cloud API (Meta)
      if (!phoneNumberId || !accessToken) {
        return e.json(400, {
          error:
            'Este número de WhatsApp ainda não possui credenciais da WhatsApp Business Cloud API configuradas (Token e Phone Number ID). Configure as credenciais no painel de gestão para ativar o envio real.',
          needs_credentials: true,
          number_id: whatsappNumberId,
          sector: sector,
        })
      }

      // 4. Formatar número do destinatário (apenas dígitos, código do país)
      let cleanedPhone = contactNumber.replace(/\D/g, '')
      if (cleanedPhone.length === 10 || cleanedPhone.length === 11) {
        // Telefone brasileiro sem DDI 55
        cleanedPhone = '55' + cleanedPhone
      }

      // 5. Enviar requisição para a API oficial do WhatsApp (Meta Graph API)
      const graphUrl = `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`
      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: cleanedPhone,
        type: 'text',
        text: {
          preview_url: false,
          body: formattedText,
        },
      }

      const response = $http.send({
        url: graphUrl,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(payload),
        timeout: 20,
      })

      const resBody = response.json || {}

      if (response.statusCode >= 400) {
        const metaError =
          (resBody.error && resBody.error.message) ||
          `Erro retornado pelo WhatsApp (status ${response.statusCode})`

        // Gravar mensagem no banco com status failed para manter histórico da tentativa
        const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
        const failedMsg = new Record(msgCol)
        failedMsg.set('whatsapp_number', whatsappNumberId)
        failedMsg.set('sector', sector)
        failedMsg.set('direction', 'outbound')
        failedMsg.set('contact_number', cleanedPhone)
        failedMsg.set('text', formattedText)
        failedMsg.set('operator_user', authRecord.id)
        failedMsg.set('operator_name', operatorName)
        failedMsg.set('delivery_status', 'failed')
        failedMsg.set('error_message', metaError)
        $app.save(failedMsg)

        return e.json(400, {
          error: `Falha no envio via Meta WhatsApp API: ${metaError}`,
          details: resBody,
        })
      }

      // Sucesso na API do WhatsApp
      const wamId =
        resBody.messages && resBody.messages[0] && resBody.messages[0].id
          ? resBody.messages[0].id
          : ''

      // 6. Persistir mensagem no banco de dados com dados completos do operador
      const msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
      const newMsg = new Record(msgCol)
      newMsg.set('whatsapp_number', whatsappNumberId)
      newMsg.set('sector', sector)
      newMsg.set('direction', 'outbound')
      newMsg.set('contact_number', cleanedPhone)
      newMsg.set('contact_name', body.contact_name || '')
      newMsg.set('text', formattedText)
      newMsg.set('operator_user', authRecord.id)
      newMsg.set('operator_name', operatorName)
      newMsg.set('wam_id', wamId)
      newMsg.set('delivery_status', 'sent')
      $app.save(newMsg)

      return e.json(200, {
        success: true,
        message_id: newMsg.id,
        wam_id: wamId,
        operator_name: operatorName,
        text: formattedText,
      })
    } catch (err) {
      return e.json(500, {
        error: err.message || 'Erro interno ao processar envio do WhatsApp.',
      })
    }
  },
  $apis.requireAuth(),
)
