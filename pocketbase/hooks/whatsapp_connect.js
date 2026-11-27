/// <reference path="../pb_data/types.d.ts" />

/**
 * Endpoint para conectar instância do WhatsApp na Evolution API via QR code / pairingCode,
 * checar status, registrar webhooks automaticamente e importar histórico de mensagens.
 * NOTA DE ARQUITETURA JSVM (PocketBase): todas as funções/helpers devem ficar estritamente
 * INLINE dentro dos callbacks de routerAdd, pois o JSVM executa em pools separados e
 * referências top-level disparam erro de deploy ("Hook scoping error").
 */

routerAdd('POST', '/backend/v1/whatsapp-numbers/{id}/connect', (e) => {
  // Eventos obrigatórios para a recepção ao vivo. Registrar o webhook só com a URL
  // (ou só com MESSAGES_UPSERT) faz a Evolution não disparar os eventos de mensagem.
  const EVENTOS_OBRIGATORIOS = [
    'MESSAGES_UPSERT',
    'MESSAGES_UPDATE',
    'MESSAGES_DELETE',
    'CONNECTION_UPDATE',
    'QRCODE_UPDATED',
  ]

  // Compara a configuração REAL da instância (GET /webhook/find) com a desejada.
  // Retorna true quando divergente (precisa regravar). Aceita as formas camelCase
  // (webhookByEvents/byEvents) que a Evolution v2 devolve.
  function webhookDivergente(wh, targetUrl) {
    if (!wh) return true
    var urlAtual = String(wh.url || '').replace(/\/$/, '')
    if (!urlAtual || urlAtual !== String(targetUrl || '').replace(/\/$/, '')) return true
    if (wh.enabled === false) return true
    var byEvents = typeof wh.webhookByEvents !== 'undefined' ? wh.webhookByEvents : wh.byEvents
    if (byEvents === true) return true
    var evs = Array.isArray(wh.events) ? wh.events : []
    if (evs.length < EVENTOS_OBRIGATORIOS.length) return true
    for (var di = 0; di < EVENTOS_OBRIGATORIOS.length; di++) {
      if (evs.indexOf(EVENTOS_OBRIGATORIOS[di]) === -1) return true
    }
    return false
  }

  function evoBase() {
    var base = $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    return base
  }
  function evoKey() {
    return $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
  }
  function evoCall(metodo, path, body) {
    var base = evoBase()
    var key = evoKey()
    if (!base || !key) {
      return { ok: false, status: 0, erro: 'Evolution API não configurada.' }
    }
    try {
      var opts = {
        url: base + path,
        method: metodo,
        headers: {
          'Content-Type': 'application/json',
          apikey: key,
        },
        timeout: 30,
      }
      if (body !== undefined && body !== null) {
        opts.body = JSON.stringify(body)
      }
      var res = $http.send(opts)
      var parsed = {}
      try {
        parsed = res.json || {}
      } catch (_) {}
      return {
        ok: res.statusCode >= 200 && res.statusCode < 300,
        status: res.statusCode,
        data: parsed,
      }
    } catch (err) {
      return { ok: false, status: 0, erro: String(err && err.message ? err.message : err) }
    }
  }

  function sanitizarInstancia(nome) {
    var s = String(nome || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
    if (!s) s = 'inflow_wa'
    return s.slice(0, 40)
  }

  function estadoParaStatus(estado) {
    var s = String(estado || '').toLowerCase()
    if (s === 'open') return 'conectado'
    if (s === 'connecting') return 'connecting'
    return 'aguardando_credenciais'
  }

  function getWebhookUrl(request) {
    var base = $os.getenv('PB_INSTANCE_URL') || $os.getenv('SITE_URL') || ''
    if (!base && request) {
      var origin = ''
      try {
        origin = request.header.get('Origin') || ''
      } catch (_) {}
      var host = ''
      try {
        host = request.header.get('Host') || ''
      } catch (_) {}
      if (origin) {
        base = origin
      } else if (host) {
        base = 'https://' + host
      }
    }
    if (base.endsWith('/')) base = base.slice(0, -1)
    if (!base) base = 'https://api.infolegis.net'
    return base + '/backend/v1/whatsapp/webhook'
  }

  // URL do webhook a usar no re-registro: prioriza a URL JÁ PERSISTIDA no registro
  // (corrigida pela migration 1773000017 para o host shrd03) e só cai no cálculo
  // dinâmico quando o campo está vazio. Assim o re-registro nunca "desfaz" a correção.
  function urlWebhookAlvo(rec, request) {
    var salva = String(rec.getString('evolution_webhook_url') || '')
    if (salva) return salva
    return getWebhookUrl(request)
  }

  function registrarWebhook(instanceName, webhookTargetUrl) {
    var payload = {
      webhook: {
        enabled: true,
        url: webhookTargetUrl,
        byEvents: false,
        base64: true,
        events: EVENTOS_OBRIGATORIOS,
      },
    }
    var res = evoCall('POST', '/webhook/set/' + encodeURIComponent(instanceName), payload)
    if (res.ok) {
      return { ok: true, url: webhookTargetUrl, error: '' }
    }
    var msg =
      res.erro ||
      (res.data && res.data.response && res.data.response.message) ||
      (res.data && res.data.message) ||
      'Falha na comunicação com a Evolution API (HTTP ' + res.status + ')'
    return { ok: false, url: webhookTargetUrl, error: msg }
  }

  function importarHistoricoInline(instanceName, numberRecord) {
    var base =
      numberRecord.getString('evolution_server_url') ||
      $os.getenv('EVOLUTION_API_URL') ||
      $os.getenv('EVOLUTION_SERVER_URL') ||
      ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    var key =
      numberRecord.getString('evolution_api_key') ||
      $os.getenv('EVOLUTION_APIKEY') ||
      $os.getenv('EVOLUTION_API_KEY') ||
      ''

    if (!base || !key || !instanceName) {
      return {
        success: false,
        imported: 0,
        reason: 'Evolution API não configurada ou sem instanceName',
        raw_response: null,
      }
    }

    var targetNumberId = numberRecord.id
    var targetSector = numberRecord.getString('sector') || 'Administrativo'
    var msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
    var convCol = null
    try {
      convCol = $app.findCollectionByNameOrId('whatsapp_conversations')
    } catch (_) {}

    var totalImported = 0
    var rawResponseDetails = []

    var chatsList = []
    var findChatsRes = null
    try {
      console.log('[whatsapp_connect] Buscando chats na Evolution v2 para:', instanceName)
      findChatsRes = $http.send({
        url: base + '/chat/findChats/' + encodeURIComponent(instanceName) + '?take=100&skip=0',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: key },
        body: JSON.stringify({ take: 100, skip: 0 }),
        timeout: 30,
      })
      console.log(
        '[whatsapp_connect] Resposta /chat/findChats HTTP',
        findChatsRes.statusCode,
        'body:',
        String(findChatsRes.raw || '').slice(0, 300),
      )
    } catch (err) {
      console.log('[whatsapp_connect] Erro ao chamar /chat/findChats:', err)
      rawResponseDetails.push({
        endpoint: '/chat/findChats',
        error: String(err && err.message ? err.message : err),
      })
    }

    if (findChatsRes && findChatsRes.json) {
      var j = findChatsRes.json
      if (Array.isArray(j)) {
        chatsList = j
      } else if (Array.isArray(j.chats)) {
        chatsList = j.chats
      } else if (Array.isArray(j.data)) {
        chatsList = j.data
      } else if (Array.isArray(j.records)) {
        chatsList = j.records
      }
      rawResponseDetails.push({
        endpoint: '/chat/findChats',
        status: findChatsRes.statusCode,
        chats_found: chatsList.length,
      })
    } else if (findChatsRes) {
      rawResponseDetails.push({
        endpoint: '/chat/findChats',
        status: findChatsRes.statusCode,
        body: String(findChatsRes.raw || '').slice(0, 300),
      })
    }

    var candidateJids = []
    for (var ci = 0; ci < chatsList.length && ci < 100; ci++) {
      var c = chatsList[ci] || {}
      var jid = c.id || c.remoteJid || c.jid || ''
      if (jid && !jid.includes('@g.us') && !jid.includes('status@broadcast')) {
        candidateJids.push({
          jid: jid,
          name: c.name || c.pushName || '',
        })
      }
    }
    console.log(
      '[whatsapp_connect] Total de conversas elegíveis encontradas:',
      candidateJids.length,
    )

    var isInstancePushName = function (name) {
      if (!name) return false
      var nLower = String(name).trim().toLowerCase()
      if (instanceName && nLower === instanceName.toLowerCase()) return true
      var instDisplay = String(numberRecord.getString('display_name') || '').toLowerCase()
      if (instDisplay && nLower === instDisplay) return true
      if (
        nLower.indexOf('infolegis') !== -1 ||
        nLower.indexOf('cursos') !== -1 ||
        nLower.indexOf('administrativo') !== -1 ||
        nLower.indexOf('contábil') !== -1 ||
        nLower.indexOf('contabil') !== -1
      ) {
        return true
      }
      return false
    }

    var resolveClientNameForHistory = function (contactNum, candidateName) {
      if (candidateName && candidateName !== contactNum && !isInstancePushName(candidateName)) {
        return candidateName
      }
      try {
        var convs = $app.findRecordsByFilter(
          'whatsapp_conversations',
          `whatsapp_number = "${targetNumberId}" && contact_number = "${contactNum}"`,
          '-created',
          1,
          0,
        )
        if (convs && convs.length > 0) {
          var cName = convs[0].getString('contact_name')
          if (cName && cName !== contactNum && !isInstancePushName(cName)) return cName
        }
      } catch (_) {}

      try {
        var priorInbounds = $app.findRecordsByFilter(
          'whatsapp_messages',
          `contact_number = "${contactNum}" && direction = "inbound"`,
          '-created',
          1,
          0,
        )
        if (priorInbounds && priorInbounds.length > 0) {
          var inbName = priorInbounds[0].getString('contact_name')
          if (inbName && inbName !== contactNum && !isInstancePushName(inbName)) return inbName
        }
      } catch (_) {}

      try {
        var cleanPhone = contactNum.replace(/\D/g, '')
        var phoneFilter = cleanPhone.length >= 8 ? cleanPhone.slice(-8) : cleanPhone
        var leads = $app.findRecordsByFilter(
          'leads',
          `contact ~ "${phoneFilter}" || phone_number ~ "${phoneFilter}"`,
          '-created',
          1,
          0,
        )
        if (leads && leads.length > 0) {
          var lName = leads[0].getString('name')
          if (lName && !isInstancePushName(lName)) return lName
        }
      } catch (_) {}

      if (candidateName && !isInstancePushName(candidateName)) {
        return candidateName
      }
      return contactNum
    }

    var processSingleMessage = function (m, defaultJid, defaultName) {
      try {
        var keyObj = m.key || {}
        // O remoteJid é o jid da conversa (o cliente), não da instância
        var remoteJid = keyObj.remoteJid || m.remoteJid || defaultJid || ''
        if (!remoteJid || remoteJid.indexOf('@lid') !== -1) {
          var altJid = keyObj.participant || m.participant || defaultJid || ''
          if (altJid && altJid.indexOf('@lid') === -1) remoteJid = altJid
        }
        if (remoteJid.includes('@g.us') || remoteJid.includes('status@broadcast')) {
          return false
        }

        var fromNumber = remoteJid.replace('@s.whatsapp.net', '').replace('@lid', '').trim()
        if (!fromNumber) return false

        var wamId = keyObj.id || m.id || ''
        if (wamId) {
          var existing = $app.findRecordsByFilter(
            'whatsapp_messages',
            `wam_id = "${wamId}"`,
            '-created',
            1,
            0,
          )
          if (existing && existing.length > 0) {
            return false
          }
        }

        var isFromMe = keyObj.fromMe === true || m.fromMe === true
        var rawName = defaultName || m.pushName || m.name || ''
        var clientName = resolveClientNameForHistory(fromNumber, isFromMe ? defaultName : rawName)

        var textContent = ''
        var mediaType = ''
        var msgObj = m.message || {}

        if (msgObj.conversation) {
          textContent = msgObj.conversation
        } else if (msgObj.extendedTextMessage && msgObj.extendedTextMessage.text) {
          textContent = msgObj.extendedTextMessage.text
        } else if (m.messageBody) {
          textContent = m.messageBody
        } else if (msgObj.audioMessage) {
          mediaType = 'audio'
          textContent = isFromMe ? '[Áudio enviado pelo celular]' : '[Áudio recebido]'
        } else if (msgObj.imageMessage) {
          mediaType = 'image'
          textContent = '[Foto recebida]'
        } else if (msgObj.documentMessage || msgObj.documentWithCaptionMessage) {
          mediaType = 'document'
          textContent = '[Documento]'
        } else if (msgObj.videoMessage) {
          mediaType = 'video'
          textContent = '[Vídeo]'
        } else if (m.messageType) {
          textContent = `[Mensagem: ${m.messageType}]`
        }

        if (!textContent && !mediaType) return false

        var rec = new Record(msgCol)
        rec.set('whatsapp_number', targetNumberId)
        rec.set('sector', targetSector)
        rec.set('direction', isFromMe ? 'outbound' : 'inbound')
        rec.set('origin', 'histórico')
        rec.set('contact_number', fromNumber)
        rec.set('contact_name', clientName)
        rec.set('wam_id', wamId)
        rec.set('delivery_status', isFromMe ? 'sent' : 'received')
        rec.set('is_ai_response', false)
        rec.set('needs_human_takeover', false)

        if (isFromMe) {
          var opName = 'Atendente (Celular)'
          rec.set('operator_name', opName)
          if (!textContent.startsWith(opName + ': ')) {
            rec.set('text', opName + ': ' + textContent)
          } else {
            rec.set('text', textContent)
          }
        } else {
          rec.set('text', textContent)
        }

        if (mediaType) {
          rec.set('media_type', mediaType)
        }

        $app.save(rec)
        totalImported++

        if (convCol) {
          try {
            var convs = $app.findRecordsByFilter(
              'whatsapp_conversations',
              `whatsapp_number = "${targetNumberId}" && contact_number = "${fromNumber}"`,
              '-created',
              1,
              0,
            )
            var conv = null
            if (convs && convs.length > 0) {
              conv = convs[0]
            } else {
              conv = new Record(convCol)
              conv.set('whatsapp_number', targetNumberId)
              conv.set('contact_number', fromNumber)
              conv.set('status', isFromMe ? 'em_atendimento' : 'aberta')
            }
            if (clientName) {
              var curName = conv.getString('contact_name')
              if (!curName || curName === fromNumber || isInstancePushName(curName)) {
                conv.set('contact_name', clientName)
              }
            }
            conv.set('sector', targetSector)
            conv.set('origin', 'histórico')
            if (!conv.getString('last_message_text')) {
              conv.set('last_message_text', rec.getString('text'))
              conv.set('last_message_direction', isFromMe ? 'outbound' : 'inbound')
              conv.set('last_message_at', new Date().toISOString())
            }
            $app.save(conv)
          } catch (_) {}
        }

        return true
      } catch (saveErr) {
        console.log('[whatsapp_connect] Erro ao salvar mensagem do histórico:', saveErr.message)
        return false
      }
    }

    if (candidateJids.length > 0) {
      for (var ji = 0; ji < candidateJids.length; ji++) {
        var targetChat = candidateJids[ji]
        var chatNum = targetChat.jid.replace('@s.whatsapp.net', '').replace('@lid', '').trim()

        var msgs = []
        try {
          console.log('[whatsapp_connect] Buscando mensagens para jid:', targetChat.jid)
          var fetchRes = $http.send({
            url:
              base + '/chat/findMessages/' + encodeURIComponent(instanceName) + '?take=200&skip=0',
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: key },
            body: JSON.stringify({
              where: {
                key: {
                  remoteJid: targetChat.jid,
                },
              },
              take: 200,
              limit: 200,
              skip: 0,
            }),
            timeout: 25,
          })
          if (fetchRes.json) {
            var fj = fetchRes.json
            if (Array.isArray(fj)) msgs = fj
            else if (Array.isArray(fj.messages)) msgs = fj.messages
            else if (Array.isArray(fj.data)) msgs = fj.data
            else if (fj.records && Array.isArray(fj.records)) msgs = fj.records
          }
          console.log(
            '[whatsapp_connect] Resposta findMessages:',
            fetchRes.statusCode,
            'msgs encontradas:',
            msgs.length,
          )
        } catch (fetchErr) {
          console.log('[whatsapp_connect] Erro findMessages:', fetchErr)
        }

        if (msgs.length === 0) {
          try {
            var fetchRes2 = $http.send({
              url: base + '/chat/findMessages/' + encodeURIComponent(instanceName),
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: key },
              body: JSON.stringify({
                remoteJid: targetChat.jid,
                take: 200,
                limit: 200,
                skip: 0,
              }),
              timeout: 25,
            })
            if (fetchRes2.json) {
              var f2 = fetchRes2.json
              if (Array.isArray(f2)) msgs = f2
              else if (Array.isArray(f2.messages)) msgs = f2.messages
              else if (Array.isArray(f2.data)) msgs = f2.data
              else if (f2.records && Array.isArray(f2.records)) msgs = f2.records
            }
            if (msgs.length > 0) {
              console.log('[whatsapp_connect] findMessages (forma 2) retornou:', msgs.length)
            }
          } catch (_) {}
        }

        if (msgs.length === 0) {
          try {
            var fetchRes3 = $http.send({
              url: base + '/chat/fetchMessages/' + encodeURIComponent(instanceName),
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: key },
              body: JSON.stringify({
                number: chatNum,
                take: 200,
                skip: 0,
                limit: 200,
              }),
              timeout: 25,
            })
            if (fetchRes3.json) {
              var f3 = fetchRes3.json
              if (Array.isArray(f3)) msgs = f3
              else if (Array.isArray(f3.messages)) msgs = f3.messages
              else if (Array.isArray(f3.data)) msgs = f3.data
            }
            if (msgs.length > 0) {
              console.log('[whatsapp_connect] fetchMessages retornou:', msgs.length)
            }
          } catch (_) {}
        }

        for (var mi = 0; mi < msgs.length; mi++) {
          processSingleMessage(msgs[mi], targetChat.jid, targetChat.name)
        }
      }
    } else {
      try {
        console.log(
          '[whatsapp_connect] Fallback global: buscando findMessages global para',
          instanceName,
        )
        var globalRes = $http.send({
          url: base + '/chat/findMessages/' + encodeURIComponent(instanceName) + '?take=200&skip=0',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: key },
          body: JSON.stringify({
            take: 200,
            limit: 200,
            skip: 0,
          }),
          timeout: 25,
        })
        var gmList = []
        if (globalRes.json) {
          var gj = globalRes.json
          if (Array.isArray(gj)) gmList = gj
          else if (Array.isArray(gj.messages)) gmList = gj.messages
          else if (Array.isArray(gj.data)) gmList = gj.data
          else if (gj.records && Array.isArray(gj.records)) gmList = gj.records
          rawResponseDetails.push({
            endpoint: '/chat/findMessages (global)',
            status: globalRes.statusCode,
            messages_found: gmList.length,
          })
        } else {
          rawResponseDetails.push({
            endpoint: '/chat/findMessages (global)',
            status: globalRes.statusCode,
            body: String(globalRes.raw || '').slice(0, 300),
          })
        }
        console.log(
          '[whatsapp_connect] Resposta global findMessages HTTP',
          globalRes.statusCode,
          'messages_found:',
          gmList.length,
        )

        for (var gmi = 0; gmi < gmList.length; gmi++) {
          processSingleMessage(gmList[gmi], '', '')
        }
      } catch (gErr) {
        rawResponseDetails.push({
          endpoint: '/chat/findMessages (global)',
          error: String(gErr && gErr.message ? gErr.message : gErr),
        })
      }
    }

    return {
      success: totalImported > 0,
      imported: totalImported,
      chats_count: candidateJids.length,
      raw_response: rawResponseDetails,
    }
  }

  try {
    var id = e.request.pathValue('id')
    var rec = $app.findRecordById('whatsapp_numbers', id)
    var num = rec.getString('phone_number') || ''
    var numeroLimpo = num.replace(/\D/g, '')

    var instanceName = rec.getString('evolution_instance_name')
    if (!instanceName) {
      var baseNome = rec.getString('name') || rec.getString('sector') || 'wa'
      instanceName = sanitizarInstancia('inflow_' + baseNome + '_' + id.slice(0, 6))
    }

    var check = evoCall('GET', '/instance/connectionState/' + encodeURIComponent(instanceName))

    if (!check.ok && check.status === 404) {
      var criacao = evoCall('POST', '/instance/create', {
        instanceName: instanceName,
        qrcode: true,
        integration: 'WHATSAPP-BAILEYS',
        syncFullHistory: true,
      })
      if (!criacao.ok) {
        var msgErro =
          criacao.erro ||
          (criacao.data && criacao.data.response && criacao.data.response.message) ||
          (criacao.data && criacao.data.message) ||
          'Falha ao criar instância na Evolution (HTTP ' + criacao.status + ')'
        if (criacao.status === 0) {
          msgErro =
            'Evolution API não configurada ou inacessível a partir do servidor. Verifique os segredos EVOLUTION_API_URL e EVOLUTION_API_KEY no painel do Skip Cloud e se a URL da Evolution está no ar.'
        }
        return e.json(502, { success: false, error: msgErro })
      }
    }

    var path = '/instance/connect/' + encodeURIComponent(instanceName)
    if (numeroLimpo) path += '?number=' + numeroLimpo
    var res = evoCall('GET', path)

    var qrBase64 = res.ok && res.data ? res.data.base64 || '' : ''
    var pairingCode = res.ok && res.data ? res.data.pairingCode || '' : ''

    var statusAtual = 'aguardando_credenciais'
    var st2 = evoCall('GET', '/instance/connectionState/' + encodeURIComponent(instanceName))
    if (st2.ok && st2.data && st2.data.instance) {
      statusAtual = estadoParaStatus(st2.data.instance.state)
    }

    rec.set('evolution_instance_name', instanceName)
    rec.set('evolution_server_url', evoBase())
    rec.set('evolution_api_key', evoKey())
    rec.set('evolution_status', statusAtual)
    if (statusAtual === 'conectado') {
      rec.set('status', 'conectado')
    }

    var webhookRes = null
    var webhookUrl = urlWebhookAlvo(rec, e.request)
    var importResult = null

    if (statusAtual === 'conectado') {
      var jaRegistrado =
        rec.getString('evolution_webhook_status') === 'configurado' &&
        rec.getString('evolution_webhook_url') === webhookUrl
      if (jaRegistrado) {
        // Campos locais podem dizer "configurado" enquanto a Evolution tem URL antiga,
        // eventos faltando (ex.: só MESSAGES_UPSERT) ou webhook_by_events ligado.
        // Confronta com a configuração REAL da instância (URL + eventos):
        var atual = evoCall('GET', '/webhook/find/' + encodeURIComponent(instanceName))
        if (atual.ok) {
          var whAtual = (atual.data && atual.data.webhook) || null
          if (webhookDivergente(whAtual, webhookUrl)) {
            console.log(
              '[whatsapp_connect] Webhook divergente na Evolution (URL/eventos) — alvo:',
              webhookUrl,
              '| atual:',
              whAtual ? JSON.stringify(whAtual).slice(0, 300) : 'ausente',
              '— re-registrando.',
            )
            jaRegistrado = false
          }
        }
      }
      if (!jaRegistrado) {
        var reg = registrarWebhook(instanceName, webhookUrl)
        if (reg.ok) {
          rec.set('evolution_webhook_status', 'configurado')
          rec.set('evolution_webhook_url', webhookUrl)
          rec.set('evolution_webhook_error', '')
        } else {
          rec.set('evolution_webhook_status', 'falha')
          rec.set('evolution_webhook_error', reg.error)
        }
      }
      webhookRes = {
        status: rec.getString('evolution_webhook_status') || 'configurado',
        url: webhookUrl,
        error: rec.getString('evolution_webhook_error') || '',
      }

      try {
        importResult = importarHistoricoInline(instanceName, rec)
      } catch (impErr) {
        importResult = { success: false, error: String(impErr) }
      }
    } else {
      webhookRes = {
        status: rec.getString('evolution_webhook_status') || 'pendente',
        url: webhookUrl,
        error: rec.getString('evolution_webhook_error') || '',
      }
    }

    $app.save(rec)

    return e.json(200, {
      success: true,
      instance_name: instanceName,
      status: statusAtual,
      qr: qrBase64,
      pairingCode: pairingCode,
      expiraEmSegundos: 60,
      webhook: webhookRes,
      history_import: importResult,
    })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})

routerAdd('GET', '/backend/v1/whatsapp-numbers/{id}/status', (e) => {
  // Eventos obrigatórios para a recepção ao vivo (mesma lista do /connect):
  // registrar o webhook só com MESSAGES_UPSERT faz a Evolution não disparar eventos.
  const EVENTOS_OBRIGATORIOS = [
    'MESSAGES_UPSERT',
    'MESSAGES_UPDATE',
    'MESSAGES_DELETE',
    'CONNECTION_UPDATE',
    'QRCODE_UPDATED',
  ]

  // Compara a configuração REAL da instância (GET /webhook/find) com a desejada.
  function webhookDivergente(wh, targetUrl) {
    if (!wh) return true
    var urlAtual = String(wh.url || '').replace(/\/$/, '')
    if (!urlAtual || urlAtual !== String(targetUrl || '').replace(/\/$/, '')) return true
    if (wh.enabled === false) return true
    var byEvents = typeof wh.webhookByEvents !== 'undefined' ? wh.webhookByEvents : wh.byEvents
    if (byEvents === true) return true
    var evs = Array.isArray(wh.events) ? wh.events : []
    if (evs.length < EVENTOS_OBRIGATORIOS.length) return true
    for (var di = 0; di < EVENTOS_OBRIGATORIOS.length; di++) {
      if (evs.indexOf(EVENTOS_OBRIGATORIOS[di]) === -1) return true
    }
    return false
  }

  function evoBase() {
    var base = $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    return base
  }
  function evoKey() {
    return $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
  }
  function evoCall(metodo, path, body) {
    var base = evoBase()
    var key = evoKey()
    if (!base || !key) return { ok: false, status: 0, erro: 'Evolution API não configurada.' }
    try {
      var opts = {
        url: base + path,
        method: metodo,
        headers: { 'Content-Type': 'application/json', apikey: key },
        timeout: 25,
      }
      if (body !== undefined && body !== null) opts.body = JSON.stringify(body)
      var res = $http.send(opts)
      var parsed = {}
      try {
        parsed = res.json || {}
      } catch (_) {}
      return {
        ok: res.statusCode >= 200 && res.statusCode < 300,
        status: res.statusCode,
        data: parsed,
      }
    } catch (err) {
      return { ok: false, status: 0, erro: String(err && err.message ? err.message : err) }
    }
  }
  function estadoParaStatus(estado) {
    var s = String(estado || '').toLowerCase()
    if (s === 'open') return 'conectado'
    if (s === 'connecting') return 'connecting'
    return 'aguardando_credenciais'
  }
  function getWebhookUrl(request) {
    var base = $os.getenv('PB_INSTANCE_URL') || $os.getenv('SITE_URL') || ''
    if (!base && request) {
      var origin = ''
      try {
        origin = request.header.get('Origin') || ''
      } catch (_) {}
      var host = ''
      try {
        host = request.header.get('Host') || ''
      } catch (_) {}
      if (origin) {
        base = origin
      } else if (host) {
        base = 'https://' + host
      }
    }
    if (base.endsWith('/')) base = base.slice(0, -1)
    if (!base) base = 'https://api.infolegis.net'
    return base + '/backend/v1/whatsapp/webhook'
  }
  // URL do webhook a usar no re-registro: prioriza a URL JÁ PERSISTIDA no registro
  // (corrigida pela migration 1773000017 para o host shrd03) e só cai no cálculo
  // dinâmico quando o campo está vazio. Assim o re-registro nunca "desfaz" a correção.
  function urlWebhookAlvo(rec, request) {
    var salva = String(rec.getString('evolution_webhook_url') || '')
    if (salva) return salva
    return getWebhookUrl(request)
  }

  function registrarWebhook(instanceName, webhookTargetUrl) {
    var payload = {
      webhook: {
        enabled: true,
        url: webhookTargetUrl,
        byEvents: false,
        base64: true,
        events: EVENTOS_OBRIGATORIOS,
      },
    }
    var res = evoCall('POST', '/webhook/set/' + encodeURIComponent(instanceName), payload)
    if (res.ok) {
      return { ok: true, url: webhookTargetUrl, error: '' }
    }
    var msg =
      res.erro ||
      (res.data && res.data.response && res.data.response.message) ||
      (res.data && res.data.message) ||
      'Falha na comunicação com a Evolution API (HTTP ' + res.status + ')'
    return { ok: false, url: webhookTargetUrl, error: msg }
  }

  function importarHistoricoInline(instanceName, numberRecord) {
    var base =
      numberRecord.getString('evolution_server_url') ||
      $os.getenv('EVOLUTION_API_URL') ||
      $os.getenv('EVOLUTION_SERVER_URL') ||
      ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    var key =
      numberRecord.getString('evolution_api_key') ||
      $os.getenv('EVOLUTION_APIKEY') ||
      $os.getenv('EVOLUTION_API_KEY') ||
      ''

    if (!base || !key || !instanceName) {
      return {
        success: false,
        imported: 0,
        reason: 'Evolution API não configurada ou sem instanceName',
        raw_response: null,
      }
    }

    var targetNumberId = numberRecord.id
    var targetSector = numberRecord.getString('sector') || 'Administrativo'
    var msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
    var convCol = null
    try {
      convCol = $app.findCollectionByNameOrId('whatsapp_conversations')
    } catch (_) {}

    var totalImported = 0
    var rawResponseDetails = []

    var chatsList = []
    var findChatsRes = null
    try {
      console.log('[whatsapp_status] Buscando chats na Evolution v2 para:', instanceName)
      findChatsRes = $http.send({
        url: base + '/chat/findChats/' + encodeURIComponent(instanceName) + '?take=100&skip=0',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: key },
        body: JSON.stringify({ take: 100, skip: 0 }),
        timeout: 30,
      })
      console.log(
        '[whatsapp_status] Resposta /chat/findChats HTTP',
        findChatsRes.statusCode,
        'body:',
        String(findChatsRes.raw || '').slice(0, 300),
      )
    } catch (err) {
      console.log('[whatsapp_status] Erro ao chamar /chat/findChats:', err)
      rawResponseDetails.push({
        endpoint: '/chat/findChats',
        error: String(err && err.message ? err.message : err),
      })
    }

    if (findChatsRes && findChatsRes.json) {
      var j = findChatsRes.json
      if (Array.isArray(j)) {
        chatsList = j
      } else if (Array.isArray(j.chats)) {
        chatsList = j.chats
      } else if (Array.isArray(j.data)) {
        chatsList = j.data
      } else if (Array.isArray(j.records)) {
        chatsList = j.records
      }
      rawResponseDetails.push({
        endpoint: '/chat/findChats',
        status: findChatsRes.statusCode,
        chats_found: chatsList.length,
      })
    } else if (findChatsRes) {
      rawResponseDetails.push({
        endpoint: '/chat/findChats',
        status: findChatsRes.statusCode,
        body: String(findChatsRes.raw || '').slice(0, 300),
      })
    }

    var candidateJids = []
    for (var ci = 0; ci < chatsList.length && ci < 100; ci++) {
      var c = chatsList[ci] || {}
      var jid = c.id || c.remoteJid || c.jid || ''
      if (jid && !jid.includes('@g.us') && !jid.includes('status@broadcast')) {
        candidateJids.push({
          jid: jid,
          name: c.name || c.pushName || '',
        })
      }
    }
    console.log('[whatsapp_status] Total de conversas elegíveis encontradas:', candidateJids.length)

    var isInstancePushName = function (name) {
      if (!name) return false
      var nLower = String(name).trim().toLowerCase()
      if (instanceName && nLower === instanceName.toLowerCase()) return true
      var instDisplay = String(numberRecord.getString('display_name') || '').toLowerCase()
      if (instDisplay && nLower === instDisplay) return true
      if (
        nLower.indexOf('infolegis') !== -1 ||
        nLower.indexOf('cursos') !== -1 ||
        nLower.indexOf('administrativo') !== -1 ||
        nLower.indexOf('contábil') !== -1 ||
        nLower.indexOf('contabil') !== -1
      ) {
        return true
      }
      return false
    }

    var resolveClientNameForHistory = function (contactNum, candidateName) {
      if (candidateName && candidateName !== contactNum && !isInstancePushName(candidateName)) {
        return candidateName
      }
      try {
        var convs = $app.findRecordsByFilter(
          'whatsapp_conversations',
          `whatsapp_number = "${targetNumberId}" && contact_number = "${contactNum}"`,
          '-created',
          1,
          0,
        )
        if (convs && convs.length > 0) {
          var cName = convs[0].getString('contact_name')
          if (cName && cName !== contactNum && !isInstancePushName(cName)) return cName
        }
      } catch (_) {}

      try {
        var priorInbounds = $app.findRecordsByFilter(
          'whatsapp_messages',
          `contact_number = "${contactNum}" && direction = "inbound"`,
          '-created',
          1,
          0,
        )
        if (priorInbounds && priorInbounds.length > 0) {
          var inbName = priorInbounds[0].getString('contact_name')
          if (inbName && inbName !== contactNum && !isInstancePushName(inbName)) return inbName
        }
      } catch (_) {}

      try {
        var cleanPhone = contactNum.replace(/\D/g, '')
        var phoneFilter = cleanPhone.length >= 8 ? cleanPhone.slice(-8) : cleanPhone
        var leads = $app.findRecordsByFilter(
          'leads',
          `contact ~ "${phoneFilter}" || phone_number ~ "${phoneFilter}"`,
          '-created',
          1,
          0,
        )
        if (leads && leads.length > 0) {
          var lName = leads[0].getString('name')
          if (lName && !isInstancePushName(lName)) return lName
        }
      } catch (_) {}

      if (candidateName && !isInstancePushName(candidateName)) {
        return candidateName
      }
      return contactNum
    }

    var processSingleMessage = function (m, defaultJid, defaultName) {
      try {
        var keyObj = m.key || {}
        var remoteJid = keyObj.remoteJid || m.remoteJid || defaultJid || ''
        if (!remoteJid || remoteJid.indexOf('@lid') !== -1) {
          var altJid = keyObj.participant || m.participant || defaultJid || ''
          if (altJid && altJid.indexOf('@lid') === -1) remoteJid = altJid
        }
        if (remoteJid.includes('@g.us') || remoteJid.includes('status@broadcast')) {
          return false
        }

        var fromNumber = remoteJid.replace('@s.whatsapp.net', '').replace('@lid', '').trim()
        if (!fromNumber) return false

        var wamId = keyObj.id || m.id || ''
        if (wamId) {
          var existing = $app.findRecordsByFilter(
            'whatsapp_messages',
            `wam_id = "${wamId}"`,
            '-created',
            1,
            0,
          )
          if (existing && existing.length > 0) {
            return false
          }
        }

        var isFromMe = keyObj.fromMe === true || m.fromMe === true
        var rawName = defaultName || m.pushName || m.name || ''
        var clientName = resolveClientNameForHistory(fromNumber, isFromMe ? defaultName : rawName)

        var textContent = ''
        var mediaType = ''
        var msgObj = m.message || {}

        if (msgObj.conversation) {
          textContent = msgObj.conversation
        } else if (msgObj.extendedTextMessage && msgObj.extendedTextMessage.text) {
          textContent = msgObj.extendedTextMessage.text
        } else if (m.messageBody) {
          textContent = m.messageBody
        } else if (msgObj.audioMessage) {
          mediaType = 'audio'
          textContent = isFromMe ? '[Áudio enviado pelo celular]' : '[Áudio recebido]'
        } else if (msgObj.imageMessage) {
          mediaType = 'image'
          textContent = '[Foto recebida]'
        } else if (msgObj.documentMessage || msgObj.documentWithCaptionMessage) {
          mediaType = 'document'
          textContent = '[Documento]'
        } else if (msgObj.videoMessage) {
          mediaType = 'video'
          textContent = '[Vídeo]'
        } else if (m.messageType) {
          textContent = `[Mensagem: ${m.messageType}]`
        }

        if (!textContent && !mediaType) return false

        var rec = new Record(msgCol)
        rec.set('whatsapp_number', targetNumberId)
        rec.set('sector', targetSector)
        rec.set('direction', isFromMe ? 'outbound' : 'inbound')
        rec.set('origin', 'histórico')
        rec.set('contact_number', fromNumber)
        rec.set('contact_name', clientName)
        rec.set('wam_id', wamId)
        rec.set('delivery_status', isFromMe ? 'sent' : 'received')
        rec.set('is_ai_response', false)
        rec.set('needs_human_takeover', false)

        if (isFromMe) {
          var opName = 'Atendente (Celular)'
          rec.set('operator_name', opName)
          if (!textContent.startsWith(opName + ': ')) {
            rec.set('text', opName + ': ' + textContent)
          } else {
            rec.set('text', textContent)
          }
        } else {
          rec.set('text', textContent)
        }

        if (mediaType) {
          rec.set('media_type', mediaType)
        }

        $app.save(rec)
        totalImported++

        if (convCol) {
          try {
            var convs = $app.findRecordsByFilter(
              'whatsapp_conversations',
              `whatsapp_number = "${targetNumberId}" && contact_number = "${fromNumber}"`,
              '-created',
              1,
              0,
            )
            var conv = null
            if (convs && convs.length > 0) {
              conv = convs[0]
            } else {
              conv = new Record(convCol)
              conv.set('whatsapp_number', targetNumberId)
              conv.set('contact_number', fromNumber)
              conv.set('status', isFromMe ? 'em_atendimento' : 'aberta')
            }
            if (pushName && !conv.getString('contact_name')) {
              conv.set('contact_name', pushName)
            }
            conv.set('sector', targetSector)
            conv.set('origin', 'histórico')
            if (!conv.getString('last_message_text')) {
              conv.set('last_message_text', rec.getString('text'))
              conv.set('last_message_direction', isFromMe ? 'outbound' : 'inbound')
              conv.set('last_message_at', new Date().toISOString())
            }
            $app.save(conv)
          } catch (_) {}
        }

        return true
      } catch (saveErr) {
        console.log('[whatsapp_connect] Erro ao salvar mensagem do histórico:', saveErr.message)
        return false
      }
    }

    if (candidateJids.length > 0) {
      for (var ji = 0; ji < candidateJids.length; ji++) {
        var targetChat = candidateJids[ji]
        var chatNum = targetChat.jid.replace('@s.whatsapp.net', '').replace('@lid', '').trim()

        var msgs = []
        try {
          console.log('[whatsapp_status] Buscando mensagens para jid:', targetChat.jid)
          var fetchRes = $http.send({
            url:
              base + '/chat/findMessages/' + encodeURIComponent(instanceName) + '?take=200&skip=0',
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: key },
            body: JSON.stringify({
              where: {
                key: {
                  remoteJid: targetChat.jid,
                },
              },
              take: 200,
              limit: 200,
              skip: 0,
            }),
            timeout: 25,
          })
          if (fetchRes.json) {
            var fj = fetchRes.json
            if (Array.isArray(fj)) msgs = fj
            else if (Array.isArray(fj.messages)) msgs = fj.messages
            else if (Array.isArray(fj.data)) msgs = fj.data
            else if (fj.records && Array.isArray(fj.records)) msgs = fj.records
          }
          console.log(
            '[whatsapp_status] Resposta findMessages:',
            fetchRes.statusCode,
            'msgs encontradas:',
            msgs.length,
          )
        } catch (fetchErr) {
          console.log('[whatsapp_status] Erro findMessages:', fetchErr)
        }

        if (msgs.length === 0) {
          try {
            var fetchRes2 = $http.send({
              url: base + '/chat/findMessages/' + encodeURIComponent(instanceName),
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: key },
              body: JSON.stringify({
                remoteJid: targetChat.jid,
                take: 200,
                limit: 200,
                skip: 0,
              }),
              timeout: 25,
            })
            if (fetchRes2.json) {
              var f2 = fetchRes2.json
              if (Array.isArray(f2)) msgs = f2
              else if (Array.isArray(f2.messages)) msgs = f2.messages
              else if (Array.isArray(f2.data)) msgs = f2.data
              else if (f2.records && Array.isArray(f2.records)) msgs = f2.records
            }
            if (msgs.length > 0) {
              console.log('[whatsapp_status] findMessages (forma 2) retornou:', msgs.length)
            }
          } catch (_) {}
        }

        if (msgs.length === 0) {
          try {
            var fetchRes3 = $http.send({
              url: base + '/chat/fetchMessages/' + encodeURIComponent(instanceName),
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: key },
              body: JSON.stringify({
                number: chatNum,
                take: 200,
                skip: 0,
                limit: 200,
              }),
              timeout: 25,
            })
            if (fetchRes3.json) {
              var f3 = fetchRes3.json
              if (Array.isArray(f3)) msgs = f3
              else if (Array.isArray(f3.messages)) msgs = f3.messages
              else if (Array.isArray(f3.data)) msgs = f3.data
            }
            if (msgs.length > 0) {
              console.log('[whatsapp_status] fetchMessages retornou:', msgs.length)
            }
          } catch (_) {}
        }

        for (var mi = 0; mi < msgs.length; mi++) {
          processSingleMessage(msgs[mi], targetChat.jid, targetChat.name)
        }
      }
    } else {
      try {
        console.log(
          '[whatsapp_status] Fallback global: buscando findMessages global para',
          instanceName,
        )
        var globalRes = $http.send({
          url: base + '/chat/findMessages/' + encodeURIComponent(instanceName) + '?take=200&skip=0',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: key },
          body: JSON.stringify({
            take: 200,
            limit: 200,
            skip: 0,
          }),
          timeout: 25,
        })
        var gmList = []
        if (globalRes.json) {
          var gj = globalRes.json
          if (Array.isArray(gj)) gmList = gj
          else if (Array.isArray(gj.messages)) gmList = gj.messages
          else if (Array.isArray(gj.data)) gmList = gj.data
          else if (gj.records && Array.isArray(gj.records)) gmList = gj.records
          rawResponseDetails.push({
            endpoint: '/chat/findMessages (global)',
            status: globalRes.statusCode,
            messages_found: gmList.length,
          })
        } else {
          rawResponseDetails.push({
            endpoint: '/chat/findMessages (global)',
            status: globalRes.statusCode,
            body: String(globalRes.raw || '').slice(0, 300),
          })
        }
        console.log(
          '[whatsapp_status] Resposta global findMessages HTTP',
          globalRes.statusCode,
          'messages_found:',
          gmList.length,
        )

        for (var gmi = 0; gmi < gmList.length; gmi++) {
          processSingleMessage(gmList[gmi], '', '')
        }
      } catch (gErr) {
        rawResponseDetails.push({
          endpoint: '/chat/findMessages (global)',
          error: String(gErr && gErr.message ? gErr.message : gErr),
        })
      }
    }

    return {
      success: totalImported > 0,
      imported: totalImported,
      chats_count: candidateJids.length,
      raw_response: rawResponseDetails,
    }
  }

  try {
    var id = e.request.pathValue('id')
    var rec = $app.findRecordById('whatsapp_numbers', id)
    var instanceName = rec.getString('evolution_instance_name')
    var webhookUrl = getWebhookUrl(e.request)

    if (!instanceName) {
      return e.json(200, {
        success: true,
        status: rec.getString('status'),
        aviso: 'Instância ainda não criada.',
        webhook: {
          status: 'pendente',
          url: webhookUrl,
          error: '',
        },
      })
    }

    var st = evoCall('GET', '/instance/connectionState/' + encodeURIComponent(instanceName))
    var status = rec.getString('status')
    var importResult = null

    if (st.ok && st.data && st.data.instance) {
      var novoStatus = estadoParaStatus(st.data.instance.state)
      var eraConectado = status === 'conectado'
      status = novoStatus
      rec.set('evolution_status', status)
      if (status === 'conectado') {
        rec.set('status', 'conectado')

        // Re-registro usa a URL persistida (shrd03), nunca uma calculada do request antigo.
        var webhookUrl = urlWebhookAlvo(rec, e.request)

        var jaRegistrado =
          rec.getString('evolution_webhook_status') === 'configurado' &&
          rec.getString('evolution_webhook_url') === webhookUrl

        if (jaRegistrado) {
          // Campos locais podem dizer "configurado" enquanto a Evolution tem URL antiga,
          // eventos faltando (ex.: só MESSAGES_UPSERT) ou webhook_by_events ligado.
          // Confronta com a configuração REAL da instância (URL + eventos):
          var atualSt = evoCall('GET', '/webhook/find/' + encodeURIComponent(instanceName))
          if (atualSt.ok) {
            var whSt = (atualSt.data && atualSt.data.webhook) || null
            if (webhookDivergente(whSt, webhookUrl)) {
              console.log(
                '[whatsapp_status] Webhook divergente na Evolution (URL/eventos) — re-registrando.',
              )
              jaRegistrado = false
            }
          }
        }

        if (!jaRegistrado) {
          var reg = registrarWebhook(instanceName, webhookUrl)
          if (reg.ok) {
            rec.set('evolution_webhook_status', 'configurado')
            rec.set('evolution_webhook_url', webhookUrl)
            rec.set('evolution_webhook_error', '')
          } else {
            rec.set('evolution_webhook_status', 'falha')
            rec.set('evolution_webhook_error', reg.error)
          }
        }

        if (!eraConectado) {
          try {
            importResult = importarHistoricoInline(instanceName, rec)
          } catch (iErr) {
            importResult = { success: false, error: String(iErr) }
          }
        }
      }

      $app.save(rec)

      return e.json(200, {
        success: true,
        status: status,
        instance_name: instanceName,
        webhook: {
          status:
            rec.getString('evolution_webhook_status') ||
            (status === 'conectado' ? 'configurado' : 'pendente'),
          url: webhookUrl,
          error: rec.getString('evolution_webhook_error') || '',
        },
        history_import: importResult,
      })
    }

    return e.json(200, {
      success: true,
      status: status,
      instance_name: instanceName,
      aviso: st.erro || 'Sem resposta da Evolution',
      webhook: {
        status: rec.getString('evolution_webhook_status') || 'pendente',
        url: webhookUrl,
        error: rec.getString('evolution_webhook_error') || '',
      },
    })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})

// Rota manual para forçar importação do histórico caso o usuário deseje
routerAdd('POST', '/backend/v1/whatsapp-numbers/{id}/import-history', (e) => {
  function importarHistoricoInline(instanceName, numberRecord) {
    var base =
      numberRecord.getString('evolution_server_url') ||
      $os.getenv('EVOLUTION_API_URL') ||
      $os.getenv('EVOLUTION_SERVER_URL') ||
      ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    var key =
      numberRecord.getString('evolution_api_key') ||
      $os.getenv('EVOLUTION_APIKEY') ||
      $os.getenv('EVOLUTION_API_KEY') ||
      ''

    if (!base || !key || !instanceName) {
      return {
        success: false,
        imported: 0,
        reason: 'Evolution API não configurada ou sem instanceName',
        raw_response: null,
      }
    }

    var targetNumberId = numberRecord.id
    var targetSector = numberRecord.getString('sector') || 'Administrativo'
    var msgCol = $app.findCollectionByNameOrId('whatsapp_messages')
    var convCol = null
    try {
      convCol = $app.findCollectionByNameOrId('whatsapp_conversations')
    } catch (_) {}

    var totalImported = 0
    var rawResponseDetails = []

    var chatsList = []
    var findChatsRes = null
    try {
      console.log('[whatsapp_import_history] Buscando chats na Evolution v2 para:', instanceName)
      findChatsRes = $http.send({
        url: base + '/chat/findChats/' + encodeURIComponent(instanceName) + '?take=100&skip=0',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: key },
        body: JSON.stringify({ take: 100, skip: 0 }),
        timeout: 30,
      })
      console.log(
        '[whatsapp_import_history] Resposta /chat/findChats HTTP',
        findChatsRes.statusCode,
        'body:',
        String(findChatsRes.raw || '').slice(0, 300),
      )
    } catch (err) {
      console.log('[whatsapp_import_history] Erro ao chamar /chat/findChats:', err)
      rawResponseDetails.push({
        endpoint: '/chat/findChats',
        error: String(err && err.message ? err.message : err),
      })
    }

    if (findChatsRes && findChatsRes.json) {
      var j = findChatsRes.json
      if (Array.isArray(j)) {
        chatsList = j
      } else if (Array.isArray(j.chats)) {
        chatsList = j.chats
      } else if (Array.isArray(j.data)) {
        chatsList = j.data
      } else if (Array.isArray(j.records)) {
        chatsList = j.records
      }
      rawResponseDetails.push({
        endpoint: '/chat/findChats',
        status: findChatsRes.statusCode,
        chats_found: chatsList.length,
      })
    } else if (findChatsRes) {
      rawResponseDetails.push({
        endpoint: '/chat/findChats',
        status: findChatsRes.statusCode,
        body: String(findChatsRes.raw || '').slice(0, 300),
      })
    }

    var candidateJids = []
    for (var ci = 0; ci < chatsList.length && ci < 100; ci++) {
      var c = chatsList[ci] || {}
      var jid = c.id || c.remoteJid || c.jid || ''
      if (jid && !jid.includes('@g.us') && !jid.includes('status@broadcast')) {
        candidateJids.push({
          jid: jid,
          name: c.name || c.pushName || '',
        })
      }
    }
    console.log(
      '[whatsapp_import_history] Total de conversas elegíveis encontradas:',
      candidateJids.length,
    )

    var isInstancePushName = function (name) {
      if (!name) return false
      var nLower = String(name).trim().toLowerCase()
      if (instanceName && nLower === instanceName.toLowerCase()) return true
      var instDisplay = String(numberRecord.getString('display_name') || '').toLowerCase()
      if (instDisplay && nLower === instDisplay) return true
      if (
        nLower.indexOf('infolegis') !== -1 ||
        nLower.indexOf('cursos') !== -1 ||
        nLower.indexOf('administrativo') !== -1 ||
        nLower.indexOf('contábil') !== -1 ||
        nLower.indexOf('contabil') !== -1
      ) {
        return true
      }
      return false
    }

    var resolveClientNameForHistory = function (contactNum, candidateName) {
      if (candidateName && candidateName !== contactNum && !isInstancePushName(candidateName)) {
        return candidateName
      }
      try {
        var convs = $app.findRecordsByFilter(
          'whatsapp_conversations',
          `whatsapp_number = "${targetNumberId}" && contact_number = "${contactNum}"`,
          '-created',
          1,
          0,
        )
        if (convs && convs.length > 0) {
          var cName = convs[0].getString('contact_name')
          if (cName && cName !== contactNum && !isInstancePushName(cName)) return cName
        }
      } catch (_) {}

      try {
        var priorInbounds = $app.findRecordsByFilter(
          'whatsapp_messages',
          `contact_number = "${contactNum}" && direction = "inbound"`,
          '-created',
          1,
          0,
        )
        if (priorInbounds && priorInbounds.length > 0) {
          var inbName = priorInbounds[0].getString('contact_name')
          if (inbName && inbName !== contactNum && !isInstancePushName(inbName)) return inbName
        }
      } catch (_) {}

      try {
        var cleanPhone = contactNum.replace(/\D/g, '')
        var phoneFilter = cleanPhone.length >= 8 ? cleanPhone.slice(-8) : cleanPhone
        var leads = $app.findRecordsByFilter(
          'leads',
          `contact ~ "${phoneFilter}" || phone_number ~ "${phoneFilter}"`,
          '-created',
          1,
          0,
        )
        if (leads && leads.length > 0) {
          var lName = leads[0].getString('name')
          if (lName && !isInstancePushName(lName)) return lName
        }
      } catch (_) {}

      if (candidateName && !isInstancePushName(candidateName)) {
        return candidateName
      }
      return contactNum
    }

    var processSingleMessage = function (m, defaultJid, defaultName) {
      try {
        var keyObj = m.key || {}
        var remoteJid = keyObj.remoteJid || m.remoteJid || defaultJid || ''
        if (!remoteJid || remoteJid.indexOf('@lid') !== -1) {
          var altJid = keyObj.participant || m.participant || defaultJid || ''
          if (altJid && altJid.indexOf('@lid') === -1) remoteJid = altJid
        }
        if (remoteJid.includes('@g.us') || remoteJid.includes('status@broadcast')) {
          return false
        }

        var fromNumber = remoteJid.replace('@s.whatsapp.net', '').replace('@lid', '').trim()
        if (!fromNumber) return false

        var wamId = keyObj.id || m.id || ''
        if (wamId) {
          var existing = $app.findRecordsByFilter(
            'whatsapp_messages',
            `wam_id = "${wamId}"`,
            '-created',
            1,
            0,
          )
          if (existing && existing.length > 0) {
            return false
          }
        }

        var isFromMe = keyObj.fromMe === true || m.fromMe === true
        var rawName = defaultName || m.pushName || m.name || ''
        var clientName = resolveClientNameForHistory(fromNumber, isFromMe ? defaultName : rawName)

        var textContent = ''
        var mediaType = ''
        var msgObj = m.message || {}

        if (msgObj.conversation) {
          textContent = msgObj.conversation
        } else if (msgObj.extendedTextMessage && msgObj.extendedTextMessage.text) {
          textContent = msgObj.extendedTextMessage.text
        } else if (m.messageBody) {
          textContent = m.messageBody
        } else if (msgObj.audioMessage) {
          mediaType = 'audio'
          textContent = isFromMe ? '[Áudio enviado pelo celular]' : '[Áudio recebido]'
        } else if (msgObj.imageMessage) {
          mediaType = 'image'
          textContent = '[Foto recebida]'
        } else if (msgObj.documentMessage || msgObj.documentWithCaptionMessage) {
          mediaType = 'document'
          textContent = '[Documento]'
        } else if (msgObj.videoMessage) {
          mediaType = 'video'
          textContent = '[Vídeo]'
        } else if (m.messageType) {
          textContent = `[Mensagem: ${m.messageType}]`
        }

        if (!textContent && !mediaType) return false

        var rec = new Record(msgCol)
        rec.set('whatsapp_number', targetNumberId)
        rec.set('sector', targetSector)
        rec.set('direction', isFromMe ? 'outbound' : 'inbound')
        rec.set('origin', 'histórico')
        rec.set('contact_number', fromNumber)
        rec.set('contact_name', clientName)
        rec.set('wam_id', wamId)
        rec.set('delivery_status', isFromMe ? 'sent' : 'received')
        rec.set('is_ai_response', false)
        rec.set('needs_human_takeover', false)

        if (isFromMe) {
          var opName = 'Atendente (Celular)'
          rec.set('operator_name', opName)
          if (!textContent.startsWith(opName + ': ')) {
            rec.set('text', opName + ': ' + textContent)
          } else {
            rec.set('text', textContent)
          }
        } else {
          rec.set('text', textContent)
        }

        if (mediaType) {
          rec.set('media_type', mediaType)
        }

        $app.save(rec)
        totalImported++

        if (convCol) {
          try {
            var convs = $app.findRecordsByFilter(
              'whatsapp_conversations',
              `whatsapp_number = "${targetNumberId}" && contact_number = "${fromNumber}"`,
              '-created',
              1,
              0,
            )
            var conv = null
            if (convs && convs.length > 0) {
              conv = convs[0]
            } else {
              conv = new Record(convCol)
              conv.set('whatsapp_number', targetNumberId)
              conv.set('contact_number', fromNumber)
              conv.set('status', isFromMe ? 'em_atendimento' : 'aberta')
            }
            if (pushName && !conv.getString('contact_name')) {
              conv.set('contact_name', pushName)
            }
            conv.set('sector', targetSector)
            conv.set('origin', 'histórico')
            if (!conv.getString('last_message_text')) {
              conv.set('last_message_text', rec.getString('text'))
              conv.set('last_message_direction', isFromMe ? 'outbound' : 'inbound')
              conv.set('last_message_at', new Date().toISOString())
            }
            $app.save(conv)
          } catch (_) {}
        }

        return true
      } catch (saveErr) {
        console.log('[whatsapp_connect] Erro ao salvar mensagem do histórico:', saveErr.message)
        return false
      }
    }

    if (candidateJids.length > 0) {
      for (var ji = 0; ji < candidateJids.length; ji++) {
        var targetChat = candidateJids[ji]
        var chatNum = targetChat.jid.replace('@s.whatsapp.net', '').replace('@lid', '').trim()

        var msgs = []
        try {
          console.log('[whatsapp_import_history] Buscando mensagens para jid:', targetChat.jid)
          var fetchRes = $http.send({
            url:
              base + '/chat/findMessages/' + encodeURIComponent(instanceName) + '?take=200&skip=0',
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: key },
            body: JSON.stringify({
              where: {
                key: {
                  remoteJid: targetChat.jid,
                },
              },
              take: 200,
              limit: 200,
              skip: 0,
            }),
            timeout: 25,
          })
          if (fetchRes.json) {
            var fj = fetchRes.json
            if (Array.isArray(fj)) msgs = fj
            else if (Array.isArray(fj.messages)) msgs = fj.messages
            else if (Array.isArray(fj.data)) msgs = fj.data
            else if (fj.records && Array.isArray(fj.records)) msgs = fj.records
          }
          console.log(
            '[whatsapp_import_history] Resposta findMessages:',
            fetchRes.statusCode,
            'msgs encontradas:',
            msgs.length,
          )
        } catch (fetchErr) {
          console.log('[whatsapp_import_history] Erro findMessages:', fetchErr)
        }

        if (msgs.length === 0) {
          try {
            var fetchRes2 = $http.send({
              url: base + '/chat/findMessages/' + encodeURIComponent(instanceName),
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: key },
              body: JSON.stringify({
                remoteJid: targetChat.jid,
                take: 200,
                limit: 200,
                skip: 0,
              }),
              timeout: 25,
            })
            if (fetchRes2.json) {
              var f2 = fetchRes2.json
              if (Array.isArray(f2)) msgs = f2
              else if (Array.isArray(f2.messages)) msgs = f2.messages
              else if (Array.isArray(f2.data)) msgs = f2.data
              else if (f2.records && Array.isArray(f2.records)) msgs = f2.records
            }
            if (msgs.length > 0) {
              console.log('[whatsapp_import_history] findMessages (forma 2) retornou:', msgs.length)
            }
          } catch (_) {}
        }

        if (msgs.length === 0) {
          try {
            var fetchRes3 = $http.send({
              url: base + '/chat/fetchMessages/' + encodeURIComponent(instanceName),
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: key },
              body: JSON.stringify({
                number: chatNum,
                take: 200,
                skip: 0,
                limit: 200,
              }),
              timeout: 25,
            })
            if (fetchRes3.json) {
              var f3 = fetchRes3.json
              if (Array.isArray(f3)) msgs = f3
              else if (Array.isArray(f3.messages)) msgs = f3.messages
              else if (Array.isArray(f3.data)) msgs = f3.data
            }
            if (msgs.length > 0) {
              console.log('[whatsapp_import_history] fetchMessages retornou:', msgs.length)
            }
          } catch (_) {}
        }

        for (var mi = 0; mi < msgs.length; mi++) {
          processSingleMessage(msgs[mi], targetChat.jid, targetChat.name)
        }
      }
    } else {
      try {
        console.log(
          '[whatsapp_import_history] Fallback global: buscando findMessages global para',
          instanceName,
        )
        var globalRes = $http.send({
          url: base + '/chat/findMessages/' + encodeURIComponent(instanceName) + '?take=200&skip=0',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: key },
          body: JSON.stringify({
            take: 200,
            limit: 200,
            skip: 0,
          }),
          timeout: 25,
        })
        var gmList = []
        if (globalRes.json) {
          var gj = globalRes.json
          if (Array.isArray(gj)) gmList = gj
          else if (Array.isArray(gj.messages)) gmList = gj.messages
          else if (Array.isArray(gj.data)) gmList = gj.data
          else if (gj.records && Array.isArray(gj.records)) gmList = gj.records
          rawResponseDetails.push({
            endpoint: '/chat/findMessages (global)',
            status: globalRes.statusCode,
            messages_found: gmList.length,
          })
        } else {
          rawResponseDetails.push({
            endpoint: '/chat/findMessages (global)',
            status: globalRes.statusCode,
            body: String(globalRes.raw || '').slice(0, 300),
          })
        }
        console.log(
          '[whatsapp_import_history] Resposta global findMessages HTTP',
          globalRes.statusCode,
          'messages_found:',
          gmList.length,
        )

        for (var gmi = 0; gmi < gmList.length; gmi++) {
          processSingleMessage(gmList[gmi], '', '')
        }
      } catch (gErr) {
        rawResponseDetails.push({
          endpoint: '/chat/findMessages (global)',
          error: String(gErr && gErr.message ? gErr.message : gErr),
        })
      }
    }

    return {
      success: totalImported > 0,
      imported: totalImported,
      chats_count: candidateJids.length,
      raw_response: rawResponseDetails,
    }
  }

  try {
    var id = e.request.pathValue('id')
    var rec = $app.findRecordById('whatsapp_numbers', id)
    var instanceName = rec.getString('evolution_instance_name')

    if (!instanceName) {
      return e.json(400, { success: false, error: 'Instância não configurada.' })
    }

    var result = importarHistoricoInline(instanceName, rec)
    var explanation = ''
    if (result.imported === 0) {
      explanation =
        'Nenhuma mensagem antiga foi importada. Se o histórico do WhatsApp não veio da Evolution API, verifique se a sincronização de histórico está habilitada na instância (Configurações da Instância > Sync Full History / Chats no painel da Evolution).'
    }

    return e.json(200, {
      success: true,
      imported: result.imported,
      details: result,
      explanation: explanation,
    })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})

routerAdd('DELETE', '/backend/v1/whatsapp-numbers/{id}/connect', (e) => {
  function evoBase() {
    var base = $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    return base
  }
  function evoKey() {
    return $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
  }
  function evoCall(metodo, path) {
    var base = evoBase()
    var key = evoKey()
    if (!base || !key) return { ok: false, status: 0, erro: 'Evolution API não configurada.' }
    try {
      var res = $http.send({
        url: base + path,
        method: metodo,
        headers: { 'Content-Type': 'application/json', apikey: key },
        timeout: 25,
      })
      var parsed = {}
      try {
        parsed = res.json || {}
      } catch (_) {}
      return {
        ok: res.statusCode >= 200 && res.statusCode < 300,
        status: res.statusCode,
        data: parsed,
      }
    } catch (err) {
      return { ok: false, status: 0, erro: String(err && err.message ? err.message : err) }
    }
  }

  try {
    var id = e.request.pathValue('id')
    var rec = $app.findRecordById('whatsapp_numbers', id)
    var instanceName = rec.getString('evolution_instance_name')
    if (instanceName) {
      evoCall('DELETE', '/instance/delete/' + encodeURIComponent(instanceName))
    }
    rec.set('evolution_instance_name', '')
    rec.set('evolution_status', '')
    rec.set('evolution_webhook_status', '')
    rec.set('evolution_webhook_error', '')
    rec.set('status', 'aguardando_credenciais')
    $app.save(rec)
    return e.json(200, {
      success: true,
      message: 'Instância desconectada e removida da Evolution.',
    })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})
