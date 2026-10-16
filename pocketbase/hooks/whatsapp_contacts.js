// Hook pb_hooks: /backend/v1/whatsapp/contacts-search
// Busca contatos unificados de todas as fontes (clients, leads, whatsapp_messages, instagram_messages e Evolution API)
// e realiza verificação de duplicidade entre instâncias conectadas.

routerAdd(
  'GET',
  '/backend/v1/whatsapp/contacts-search',
  (e) => {
    var query = (e.request.url.query().get('q') || '').trim().toLowerCase()
    var currentSector = (e.request.url.query().get('sector') || '').trim()

    var resultsMap = {} // keyed by normalized phone digits

    function addContact(phoneRaw, nameRaw, source, meta) {
      if (!phoneRaw) return
      var digits = String(phoneRaw).replace(/\D/g, '')
      if (digits.length < 8) return

      // Padroniza se vier com 10 ou 11 dígitos
      var normalized = digits
      if (digits.length === 10 || digits.length === 11) {
        normalized = '55' + digits
      }

      var name = (nameRaw || '').trim()
      var existing = resultsMap[normalized]
      if (!existing) {
        resultsMap[normalized] = {
          phone: normalized,
          rawPhone: phoneRaw,
          name: name || '',
          sources: [source],
          sectors: meta && meta.sector ? [meta.sector] : [],
          lastInteraction: meta && meta.lastInteraction ? meta.lastInteraction : null,
          instanceName: meta && meta.instanceName ? meta.instanceName : null,
        }
      } else {
        if (!existing.name && name) {
          existing.name = name
        }
        if (existing.sources.indexOf(source) === -1) {
          existing.sources.push(source)
        }
        if (meta && meta.sector && existing.sectors.indexOf(meta.sector) === -1) {
          existing.sectors.push(meta.sector)
        }
        if (meta && meta.lastInteraction) {
          if (!existing.lastInteraction || meta.lastInteraction > existing.lastInteraction) {
            existing.lastInteraction = meta.lastInteraction
          }
        }
        if (meta && meta.instanceName && !existing.instanceName) {
          existing.instanceName = meta.instanceName
        }
      }
    }

    try {
      // 1. Clientes (clients)
      try {
        var clients = $app.findRecordsByFilter('clients', '', '-created', 500, 0)
        for (var i = 0; i < clients.length; i++) {
          var c = clients[i]
          var phone = c.getString('phone')
          var name = c.getString('name') || c.getString('contact_name')
          addContact(phone, name, 'clients', {
            sector: c.getString('sector'),
            lastInteraction: c.getString('created'),
          })
        }
      } catch (cErr) {
        console.log('[contacts-search] erro ao ler clients:', cErr.message)
      }

      // 2. Leads (leads)
      try {
        var leads = $app.findRecordsByFilter('leads', '', '-created', 500, 0)
        for (var j = 0; j < leads.length; j++) {
          var l = leads[j]
          var lPhone = l.getString('contact') || l.getString('phone_number')
          var lName = l.getString('name') || l.getString('company')
          addContact(lPhone, lName, 'leads', {
            sector: l.getString('sector'),
            lastInteraction: l.getString('last_interaction_at') || l.getString('created'),
          })
        }
      } catch (lErr) {
        console.log('[contacts-search] erro ao ler leads:', lErr.message)
      }

      // 3. Conversas de WhatsApp (whatsapp_messages)
      try {
        var waMsgs = $app.findRecordsByFilter('whatsapp_messages', '', '-created', 1000, 0)
        for (var k = 0; k < waMsgs.length; k++) {
          var wm = waMsgs[k]
          var wmPhone = wm.getString('contact_number')
          var wmName = wm.getString('contact_name')
          addContact(wmPhone, wmName, 'whatsapp_messages', {
            sector: wm.getString('sector'),
            lastInteraction: wm.getString('created'),
          })
        }
      } catch (wErr) {
        console.log('[contacts-search] erro ao ler whatsapp_messages:', wErr.message)
      }

      // 4. Conversas de Instagram (instagram_messages) com número de contato ou nome
      try {
        var igMsgs = $app.findRecordsByFilter('instagram_messages', '', '-created', 500, 0)
        for (var m = 0; m < igMsgs.length; m++) {
          var im = igMsgs[m]
          var imSender = im.getString('sender_username') || im.getString('sender_name')
          var imSenderId = im.getString('sender_id')
          // Se o sender_id for numérico (ou sender_name tiver telefone)
          if (imSenderId && /^\d{8,15}$/.test(imSenderId)) {
            addContact(imSenderId, imSender, 'instagram_messages', {
              sector: im.getString('sector'),
              lastInteraction: im.getString('created'),
            })
          }
        }
      } catch (igErr) {
        console.log('[contacts-search] erro ao ler instagram_messages:', igErr.message)
      }

      // 4.5. SIAF Financeiro (clientes via Skip Cloud PocketBase /api/collections/clientes/records)
      try {
        var rawBaseUrl =
          $secrets.get('SIAF_BASE_URL') ||
          $os.getenv('SIAF_BASE_URL') ||
          $secrets.get('FINANCEIRO_BACKEND_URL') ||
          $os.getenv('FINANCEIRO_BACKEND_URL') ||
          ''
        var apiKey =
          $secrets.get('SIAF_API_KEY') ||
          $os.getenv('SIAF_API_KEY') ||
          $secrets.get('SIAF_API_TOKEN') ||
          $os.getenv('SIAF_API_TOKEN') ||
          ''
        var baseUrl = rawBaseUrl.replace(/\/$/, '')

        if (baseUrl && apiKey) {
          var siafConditions = []
          var digitsQuery = query.replace(/\D/g, '')

          if (digitsQuery && digitsQuery.length >= 4) {
            siafConditions.push('telefone ~ "' + digitsQuery + '"')
            if (digitsQuery.length > 8) {
              siafConditions.push('telefone ~ "' + digitsQuery.slice(-8) + '"')
            }
          }
          if (query && query.length >= 2 && !/^\d+$/.test(query)) {
            var safeQ = query.replace(/["\\]/g, '')
            siafConditions.push('nome ~ "' + safeQ + '"')
          }

          var siafFilter = siafConditions.length > 0 ? siafConditions.join(' || ') : ''
          var siafUrl =
            baseUrl + '/api/collections/clientes/records?page=1&perPage=40&sort=-created'
          if (siafFilter) {
            siafUrl += '&filter=' + encodeURIComponent(siafFilter)
          }

          var siafResp = $http.send({
            url: siafUrl,
            method: 'GET',
            headers: {
              'X-API-Key': apiKey,
              'X-Api-Key': apiKey,
              Authorization: 'Bearer ' + apiKey,
              Accept: 'application/json',
            },
            timeout: 5,
          })

          if (siafResp.statusCode >= 200 && siafResp.statusCode < 300) {
            var sData = siafResp.json || {}
            var sItems = Array.isArray(sData.items)
              ? sData.items
              : Array.isArray(sData)
                ? sData
                : []

            for (var sc = 0; sc < sItems.length; sc++) {
              var sItem = sItems[sc]
              var sPhone = sItem.telefone || sItem.phone || ''
              var sName = sItem.nome || sItem.name || ''
              addContact(sPhone, sName, 'siaf', {
                sector: 'Financeiro',
                instanceName: 'SIAF Financeiro',
                lastInteraction: sItem.created || sItem.updated || null,
              })
            }
          }
        }
      } catch (siafErr) {
        console.log('[contacts-search] erro ao consultar SIAF:', siafErr.message)
      }

      // 5. Instâncias conectadas da Evolution API:
      // Tenta consultar a lista de contatos em cada instância configurada
      var allNumbers = []
      try {
        allNumbers = $app.findRecordsByFilter('whatsapp_numbers', '', '-created', 50, 0)
      } catch (_) {}

      for (var n = 0; n < allNumbers.length; n++) {
        var numRec = allNumbers[n]
        var instName = numRec.getString('evolution_instance_name')
        var evoUrl =
          numRec.getString('evolution_server_url') ||
          $os.getenv('EVOLUTION_API_URL') ||
          $os.getenv('EVOLUTION_SERVER_URL') ||
          ''
        var evoKey =
          numRec.getString('evolution_api_key') ||
          $os.getenv('EVOLUTION_APIKEY') ||
          $os.getenv('EVOLUTION_API_KEY') ||
          ''

        if (instName && evoUrl && evoKey) {
          if (evoUrl.endsWith('/')) evoUrl = evoUrl.slice(0, -1)
          try {
            var evoResp = $http.send({
              url: evoUrl + '/chat/findContacts/' + encodeURIComponent(instName),
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: evoKey },
              body: JSON.stringify({ where: {} }),
              timeout: 6,
            })
            if (evoResp.statusCode >= 200 && evoResp.statusCode < 300) {
              var evoData = evoResp.json || []
              var contactsList = Array.isArray(evoData)
                ? evoData
                : Array.isArray(evoData.contacts)
                  ? evoData.contacts
                  : []
              for (var cIdx = 0; cIdx < contactsList.length; cIdx++) {
                var ec = contactsList[cIdx]
                var ecPhone = ec.id || ec.remoteJid || ec.number || ec.phone || ''
                ecPhone = String(ecPhone).replace(/@.*$/, '') // remove @s.whatsapp.net
                var ecName = ec.name || ec.pushName || ec.verifiedName || ec.notify || ''
                if (ecPhone && !ecPhone.includes('@g.us')) {
                  addContact(ecPhone, ecName, 'evolution_instance', {
                    sector: numRec.getString('sector'),
                    instanceName: instName,
                  })
                }
              }
            }
          } catch (evoCallErr) {
            // Continua silenciosamente se a instância estiver offline ou não responder
          }
        }
      }

      // Converte mapa para lista e filtra por query
      var allContacts = []
      for (var kKey in resultsMap) {
        if (Object.prototype.hasOwnProperty.call(resultsMap, kKey)) {
          var item = resultsMap[kKey]
          if (query) {
            var matchName = item.name && item.name.toLowerCase().indexOf(query) !== -1
            var matchPhone =
              item.phone.indexOf(query) !== -1 ||
              (item.rawPhone && item.rawPhone.indexOf(query) !== -1)
            if (!matchName && !matchPhone) {
              continue
            }
          }
          allContacts.push(item)
        }
      }

      // Ordena: quem tem nome primeiro, depois por última interação
      allContacts.sort(function (a, b) {
        if (a.name && !b.name) return -1
        if (!a.name && b.name) return 1
        if (a.lastInteraction && b.lastInteraction) {
          return a.lastInteraction < b.lastInteraction ? 1 : -1
        }
        return 0
      })

      return e.json(200, {
        success: true,
        total: allContacts.length,
        contacts: allContacts.slice(0, 50),
      })
    } catch (err) {
      return e.json(500, {
        success: false,
        error: String(err && err.message ? err.message : err),
      })
    }
  },
  $apis.requireAuth(),
)

// Endpoint para checagem rápida de duplicidade entre instâncias da Evolution API
routerAdd(
  'POST',
  '/backend/v1/whatsapp/check-duplicate',
  (e) => {
    var body = e.request.json || {}
    var targetPhone = String(body.phone || '').replace(/\D/g, '')
    var targetName = (body.name || '').trim().toLowerCase()
    var currentSector = (body.sector || '').trim()

    if (!targetPhone && !targetName) {
      return e.json(400, { error: 'Telefone ou nome é obrigatório.' })
    }

    var cleanPhone = targetPhone
    if (cleanPhone.length === 10 || cleanPhone.length === 11) {
      cleanPhone = '55' + cleanPhone
    }
    var phoneSuffix = cleanPhone.length >= 8 ? cleanPhone.slice(-8) : cleanPhone

    var occurrences = []

    // 1. Verificar em outras linhas/setores em whatsapp_messages
    try {
      var waFilter = 'contact_number ~ "' + phoneSuffix + '"'
      var msgs = $app.findRecordsByFilter('whatsapp_messages', waFilter, '-created', 10, 0)
      for (var i = 0; i < msgs.length; i++) {
        var msg = msgs[i]
        var s = msg.getString('sector')
        var op = msg.getString('operator_name')
        occurrences.push({
          source: 'WhatsApp (' + (s || 'Outro Setor') + ')',
          sector: s,
          operator: op,
          contactName: msg.getString('contact_name'),
          date: msg.getString('created'),
        })
      }
    } catch (_) {}

    // 2. Verificar em leads
    try {
      var leadFilter = 'contact ~ "' + phoneSuffix + '" || phone_number ~ "' + phoneSuffix + '"'
      var leads = $app.findRecordsByFilter('leads', leadFilter, '-created', 5, 0)
      for (var j = 0; j < leads.length; j++) {
        var l = leads[j]
        occurrences.push({
          source: 'CRM Leads',
          sector: l.getString('sector'),
          contactName: l.getString('name'),
          date: l.getString('created'),
        })
      }
    } catch (_) {}

    // 3. Verificar em clients
    try {
      var clientFilter = 'phone ~ "' + phoneSuffix + '"'
      if (targetName) {
        clientFilter += ' || name ~ "' + targetName + '"'
      }
      var cls = $app.findRecordsByFilter('clients', clientFilter, '-created', 5, 0)
      for (var k = 0; k < cls.length; k++) {
        var cl = cls[k]
        occurrences.push({
          source: 'Base de Clientes',
          sector: cl.getString('sector'),
          contactName: cl.getString('name'),
          date: cl.getString('created'),
        })
      }
    } catch (_) {}

    // 4. Verificar no SIAF Financeiro
    try {
      var rawBaseUrl =
        $secrets.get('SIAF_BASE_URL') ||
        $os.getenv('SIAF_BASE_URL') ||
        $secrets.get('FINANCEIRO_BACKEND_URL') ||
        $os.getenv('FINANCEIRO_BACKEND_URL') ||
        ''
      var apiKey =
        $secrets.get('SIAF_API_KEY') ||
        $os.getenv('SIAF_API_KEY') ||
        $secrets.get('SIAF_API_TOKEN') ||
        $os.getenv('SIAF_API_TOKEN') ||
        ''
      var baseUrl = rawBaseUrl.replace(/\/$/, '')

      if (baseUrl && apiKey) {
        var sConds = []
        if (phoneSuffix && phoneSuffix.length >= 8) {
          sConds.push('telefone ~ "' + phoneSuffix + '"')
        }
        if (targetName && targetName.length >= 3) {
          sConds.push('nome ~ "' + targetName.replace(/["\\]/g, '') + '"')
        }
        if (sConds.length > 0) {
          var sUrl =
            baseUrl +
            '/api/collections/clientes/records?page=1&perPage=5&filter=' +
            encodeURIComponent(sConds.join(' || '))
          var sResp = $http.send({
            url: sUrl,
            method: 'GET',
            headers: {
              'X-API-Key': apiKey,
              'X-Api-Key': apiKey,
              Authorization: 'Bearer ' + apiKey,
              Accept: 'application/json',
            },
            timeout: 5,
          })
          if (sResp.statusCode >= 200 && sResp.statusCode < 300) {
            var sData = sResp.json || {}
            var sItems = Array.isArray(sData.items) ? sData.items : []
            for (var si = 0; si < sItems.length; si++) {
              var sRec = sItems[si]
              occurrences.push({
                source: 'SIAF Financeiro',
                sector: 'Financeiro',
                contactName: sRec.nome || '',
                date: sRec.created || null,
              })
            }
          }
        }
      }
    } catch (_) {}

    var isDuplicate = occurrences.length > 0
    var duplicateMessage = ''

    if (isDuplicate) {
      var first = occurrences[0]
      duplicateMessage =
        'Este contato já possui histórico registrado no Inflow (' +
        first.source +
        (first.sector ? ' • Setor ' + first.sector : '') +
        (first.contactName ? ' • ' + first.contactName : '') +
        ').'
    }

    return e.json(200, {
      isDuplicate: isDuplicate,
      occurrences: occurrences,
      message: duplicateMessage,
    })
  },
  $apis.requireAuth(),
)
