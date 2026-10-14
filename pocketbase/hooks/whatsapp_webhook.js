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

      // Extrair o texto da mensagem nos diversos formatos suportados pela Evolution API
      let textContent = ''
      const messageObj = data.message || {}
      if (messageObj.conversation) {
        textContent = messageObj.conversation
      } else if (messageObj.extendedTextMessage && messageObj.extendedTextMessage.text) {
        textContent = messageObj.extendedTextMessage.text
      } else if (data.messageBody) {
        textContent = data.messageBody
      } else if (messageObj.imageMessage) {
        textContent = `[Foto recebida: ${messageObj.imageMessage.caption || ''}]`.trim()
      } else if (messageObj.audioMessage) {
        textContent = '[Áudio recebido]'
      } else if (messageObj.documentMessage) {
        textContent = `[Documento recebido: ${messageObj.documentMessage.fileName || 'arquivo'}]`
      } else if (data.messageType) {
        textContent = `[Mensagem: ${data.messageType}]`
      }

      if (!textContent) {
        return e.json(200, { status: 'empty_message' })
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
      // 1. Por evolution_instance_name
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

      // 2. Fallback por setor deduzido ou primeiro número conectado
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

      // 3. Fallback final pelo setor Administrativo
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
      $app.save(newRecord)

      // CRM LEADS: Quando chega mensagem nova no WhatsApp de contato não cadastrado, cria lead no CRM.
      // Se já existir, não duplica — atualiza dados e registra a nova interação.
      try {
        const leadsCol = $app.findCollectionByNameOrId('leads')
        const nowIso = new Date().toISOString()
        const cleanNumber = fromNumber.replace(/\D/g, '')
        const phoneFilter = cleanNumber.length >= 8 ? cleanNumber.slice(-8) : cleanNumber

        const existingLeads = $app.findRecordsByFilter(
          'leads',
          `contact ~ "${phoneFilter}" || phone_number ~ "${phoneFilter}" || (contact_number != "" && contact_number ~ "${phoneFilter}")`,
          '-created',
          1,
          0,
        )

        if (existingLeads && existingLeads.length > 0) {
          const lead = existingLeads[0]
          const curCount = lead.getInt('interaction_count') || 0
          lead.set('last_interaction_at', nowIso)
          lead.set('last_interaction_channel', 'WhatsApp')
          lead.set('last_interaction_text', textContent)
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
            `Lead criado via mensagem no WhatsApp (${targetSector}): "${textContent}"`,
          )
          newLead.set('last_interaction_at', nowIso)
          newLead.set('last_interaction_channel', 'WhatsApp')
          newLead.set('last_interaction_text', textContent)
          newLead.set('interaction_count', 1)
          $app.save(newLead)
        }
      } catch (crmLeadErr) {
        console.log('[whatsapp_webhook] Erro ao sincronizar CRM Lead:', crmLeadErr.message)
      }
      // =======================================================================
      // FLUXO DO AGENTE DE IA DA INFOLEGIS
      // Se o número tiver ai_auto_reply = true (ou vazio por padrão)
      // e o atendimento ainda não tiver sido assumido por um atendente humano
      // =======================================================================
      const aiEnabled = targetNumber.getBool('ai_auto_reply') !== false

      if (aiEnabled) {
        // Verificar se algum operador humano já assumiu ou enviou mensagens manuais nesta conversa
        let hasHumanAttendant = false
        let hasHumanIntervention = false

        // Checar mensagens anteriores desse contato no mesmo número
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

        // Se NÃO foi assumido por humano e não está aguardando intervenção humana, a IA responde
        if (!hasHumanAttendant && !hasHumanIntervention) {
          try {
            // Obter ID de usuário de sistema para o agente do Skip Cloud
            let serviceUserId = ''
            try {
              const adminUser = $app.findAuthRecordByEmail(
                '_pb_users_auth_',
                'infolegis.coaching@gmail.com',
              )
              serviceUserId = adminUser.id
            } catch (_) {
              const anyUsers = $app.findRecordsByFilter('_pb_users_auth_', '', '-created', 1, 0)
              if (anyUsers && anyUsers.length > 0) {
                serviceUserId = anyUsers[0].id
              }
            }

            if (serviceUserId) {
              // Montar histórico recente para contexto do agente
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

              const promptMessage = `[Nova mensagem de cliente recebida no WhatsApp do Setor ${targetSector}]
Nome do Contato: ${pushName}
Telefone: ${fromNumber}

Histórico recente da conversa:
${historyContext || textContent}

Mensagem atual do cliente:
"${textContent}"

Por favor, responda de acordo com suas instruções oficiais da Infolegis e script de vendas. Se identificar interesse comercial (solicitação de contratação, valores, matrícula, agendamento de reunião), adicione [INTERESSE_DETECTADO] ao final.`

              // CÉREBRO GROQ (grátis, ~930 tok/s) com fallback Ollama VPS —
              // substitui o agente pago do Skip. Mesma persona do agente comercial.
              let aiReply = ''
              try {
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

                if (GROQ_KEY) {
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
                // sanitização WhatsApp: sem asteriscos/markdown
                aiReply = aiReply
                  .replace(/\*\*/g, '')
                  .replace(/\*(?!\s)/g, '')
                  .replace(/^#{1,6}\s*/gm, '')
                const interestDetected = aiReply.includes('[INTERESSE_DETECTADO]') // Limpar a tag técnica da mensagem que vai para o cliente
                const cleanReply = aiReply.replace(/\[INTERESSE_DETECTADO\]/gi, '').trim()

                // Formatar com o prefixo oficial de atendente (Íris, sem colchetes)
                const operatorName = 'Íris'
                const formattedOutbound = `${operatorName}: ${cleanReply}`

                // 1. Salvar resposta da IA no histórico de mensagens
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

                // 2. Se interesse for detectado, marcar também a mensagem inbound com alerta
                if (interestDetected) {
                  newRecord.set('interest_detected', true)
                  newRecord.set('needs_human_takeover', true)
                  $app.save(newRecord)
                }

                // 3. Disparar o envio real da resposta para a Evolution API (ou Meta API como fallback)
                let serverUrl =
                  targetNumber.getString('evolution_server_url') ||
                  $os.getenv('EVOLUTION_API_URL') ||
                  ''
                let apikey =
                  targetNumber.getString('evolution_api_key') ||
                  $os.getenv('EVOLUTION_APIKEY') ||
                  ''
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
                    text: formattedOutbound,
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
                } else {
                  // Fallback para WhatsApp Cloud API Meta se configurado
                  const phoneNumberId = targetNumber.getString('phone_number_id')
                  const accessToken = targetNumber.getString('access_token')
                  if (phoneNumberId && accessToken) {
                    let cleanPhone = fromNumber.replace(/\D/g, '')
                    if (cleanPhone.length === 10 || cleanPhone.length === 11) {
                      cleanPhone = '55' + cleanPhone
                    }
                    try {
                      $http.send({
                        url: `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`,
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${accessToken}`,
                        },
                        body: JSON.stringify({
                          messaging_product: 'whatsapp',
                          recipient_type: 'individual',
                          to: cleanPhone,
                          type: 'text',
                          text: { body: formattedOutbound },
                        }),
                        timeout: 15,
                      })
                    } catch (metaErr) {
                      console.log(
                        '[whatsapp_webhook] Erro ao enviar resposta da IA via Meta API:',
                        metaErr.message,
                      )
                    }
                  }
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

              // CRM LEADS: Meta inbound
              try {
                const leadsCol = $app.findCollectionByNameOrId('leads')
                const nowIso = new Date().toISOString()
                const cleanNumber = from.replace(/\D/g, '')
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
                  lead.set('last_interaction_text', textContent)
                  lead.set('interaction_count', curCount + 1)
                  $app.save(lead)
                } else {
                  const newLead = new Record(leadsCol)
                  newLead.set('name', contactName || from)
                  newLead.set('contact', from)
                  newLead.set('phone_number', from)
                  newLead.set('channel', 'WhatsApp')
                  newLead.set('stage', 'Novo Lead')
                  newLead.set('status', 'Novo')
                  newLead.set('sector', targetSector)
                  newLead.set('notes', `Lead criado via WhatsApp: "${textContent}"`)
                  newLead.set('last_interaction_at', nowIso)
                  newLead.set('last_interaction_channel', 'WhatsApp')
                  newLead.set('last_interaction_text', textContent)
                  newLead.set('interaction_count', 1)
                  $app.save(newLead)
                }
              } catch (crmMetaErr) {
                console.log('[whatsapp_webhook] Erro ao sincronizar CRM Meta:', crmMetaErr.message)
              }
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
