// Hook pb_hooks: /backend/v1/whatsapp/contacts-search
// Busca contatos unificados com ranqueamento prioritário:
// 1. Clientes (clients), SIAF Financeiro, conversas reais (whatsapp_messages, whatsapp_conversations, instagram) e Leads
// 2. Contatos da Evolution API: apenas com interação real comprovada em whatsapp_messages / whatsapp_conversations.
//    Apenas contatos da agenda sem interação como fallback se query >= 3 caracteres e nenhuma sugestão prioritária existir.
// 3. Normalização internacional rigorosa (+55 com DDD inferido) e deduplicação unificada com melhor badge.
// 4. Match rígido: início de palavras (\\b) para nomes e 4+ dígitos contíguos para números.

routerAdd(
  'GET',
  '/backend/v1/whatsapp/contacts-search',
  (e) => {
    var rawQuery = (e.request.url.query().get('q') || '').trim()
    var currentSector = (e.request.url.query().get('sector') || '').trim()
    var queryLower = rawQuery.toLowerCase()
    var digitsQuery = rawQuery.replace(/\D/g, '')

    // Coleta DDD padrão dos números cadastrados no sistema (ex.: DDD 67, 61, etc.)
    var fallbackDDD = '67' // Padrão da base Inflow caso não dê para inferir
    var allNumbers = []
    try {
      allNumbers = $app.findRecordsByFilter('whatsapp_numbers', '', '-created', 50, 0)
      for (var nIdx = 0; nIdx < allNumbers.length; nIdx++) {
        var numRecItem = allNumbers[nIdx]
        var pNum = (
          numRecItem.getString('phone_number') ||
          numRecItem.getString('evolution_number') ||
          ''
        ).replace(/\D/g, '')
        if (pNum.startsWith('55') && pNum.length >= 12) {
          fallbackDDD = pNum.slice(2, 4)
          break
        } else if (pNum.length === 10 || pNum.length === 11) {
          fallbackDDD = pNum.slice(0, 2)
          break
        }
      }
    } catch (_) {}

    // Função de normalização para padrão internacional DDI+DDD (+55...)
    function normalizePhoneToInternational(rawPhone) {
      if (!rawPhone) return ''
      var digits = String(rawPhone).replace(/\D/g, '')
      if (digits.length < 8) return ''

      // Se começa com 55 e tem 12 ou 13 dígitos -> já é DDI + DDD + número
      if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
        return digits
      }

      // Se tem 10 ou 11 dígitos -> DDD + número (Brasil), adiciona 55
      if (digits.length === 10 || digits.length === 11) {
        return '55' + digits
      }

      // Se tem 8 ou 9 dígitos -> número sem DDD (comum na agenda do celular da Evolution, ex: 7379-9255 ou 99915-4640)
      if (digits.length === 8 || digits.length === 9) {
        return '55' + fallbackDDD + digits
      }

      // Outros números internacionais
      return digits
    }

    // Conjunto de telefones que tiveram interação real comprovada no Inflow (whatsapp_messages ou whatsapp_conversations)
    var interactionPhones = {} // normalized -> true
    var interactionLastDates = {} // normalized -> ISO date

    // 1. Carrega todas as conversas reais e mensagens para indexar interações
    try {
      var waConversations = $app.findRecordsByFilter(
        'whatsapp_conversations',
        '',
        '-last_message_at',
        500,
        0,
      )
      for (var cIdx = 0; cIdx < waConversations.length; cIdx++) {
        var wc = waConversations[cIdx]
        var wcNum = normalizePhoneToInternational(wc.getString('contact_number'))
        if (wcNum) {
          interactionPhones[wcNum] = true
          var wcDate =
            wc.getString('last_message_at') || wc.getString('updated') || wc.getString('created')
          if (wcDate) {
            if (!interactionLastDates[wcNum] || wcDate > interactionLastDates[wcNum]) {
              interactionLastDates[wcNum] = wcDate
            }
          }
        }
      }
    } catch (wcErr) {
      console.log('[contacts-search] erro ao ler whatsapp_conversations:', wcErr.message)
    }

    try {
      var waMsgs = $app.findRecordsByFilter('whatsapp_messages', '', '-created', 1000, 0)
      for (var k = 0; k < waMsgs.length; k++) {
        var wm = waMsgs[k]
        // Grupos (@g.us / @lid) não passam pelo normalizador de telefone — jid não é telefone
        if (wm.getBool('is_group')) continue
        var wmPhoneNorm = normalizePhoneToInternational(wm.getString('contact_number'))
        if (wmPhoneNorm) {
          interactionPhones[wmPhoneNorm] = true
          var wmDate = wm.getString('created')
          if (wmDate) {
            if (!interactionLastDates[wmPhoneNorm] || wmDate > interactionLastDates[wmPhoneNorm]) {
              interactionLastDates[wmPhoneNorm] = wmDate
            }
          }
        }
      }
    } catch (wErr) {
      console.log('[contacts-search] erro ao ler whatsapp_messages:', wErr.message)
    }

    // Mapa unificado de contatos indexado pelo telefone normalizado
    var priorityMap = {} // contatos prioritários (clients, siaf, conversas reais, leads)
    var evolutionRawMap = {} // contatos brutos da agenda Evolution
    // Mapa de GRUPOS do WhatsApp, chaveado pelo JID completo (@g.us / @lid) — sem normalização de país
    var groupMap = {}

    function addGroupRecord(jidRaw, nameRaw, sector, lastInteraction) {
      if (!jidRaw) return
      var jid = String(jidRaw).trim()
      if (jid.indexOf('@g.us') === -1 && jid.indexOf('@lid') === -1) return
      var existing = groupMap[jid]
      if (!existing) {
        groupMap[jid] = {
          phone: jid,
          rawPhone: jid,
          name: (nameRaw || '').trim(),
          sources: ['whatsapp_group'],
          primarySource: 'whatsapp_group',
          sectors: sector ? [sector] : [],
          lastInteraction: lastInteraction || null,
          instanceName: null,
          hasInteraction: true,
          isGroup: true,
          groupJid: jid,
        }
      } else {
        if (sector && existing.sectors.indexOf(sector) === -1) existing.sectors.push(sector)
        if (lastInteraction) {
          if (!existing.lastInteraction || lastInteraction > existing.lastInteraction) {
            existing.lastInteraction = lastInteraction
          }
        }
      }
    }

    // Helper de hierarquia de fontes para unificação e badge principal
    var SOURCE_RANK = {
      clients: 100,
      siaf: 90,
      whatsapp_conversations: 80,
      whatsapp_messages: 75,
      instagram_messages: 70,
      leads: 60,
      evolution_instance: 20,
    }

    function addUnifiedRecord(targetMap, phoneRaw, nameRaw, source, meta) {
      if (!phoneRaw) return
      var normalized = normalizePhoneToInternational(phoneRaw)
      if (!normalized || normalized.length < 10) return

      var name = (nameRaw || '').trim()
      var existing = targetMap[normalized]
      var hasInteraction = Boolean(interactionPhones[normalized])
      var interactionDate =
        interactionLastDates[normalized] ||
        (meta && meta.lastInteraction ? meta.lastInteraction : null)

      if (!existing) {
        targetMap[normalized] = {
          phone: normalized,
          rawPhone: phoneRaw,
          name: name || '',
          sources: [source],
          primarySource: source,
          sectors: meta && meta.sector ? [meta.sector] : [],
          lastInteraction: interactionDate,
          instanceName: meta && meta.instanceName ? meta.instanceName : null,
          hasInteraction: hasInteraction,
        }
      } else {
        // Unificação com melhor badge/fonte
        var currentRank = SOURCE_RANK[existing.primarySource] || 0
        var incomingRank = SOURCE_RANK[source] || 0
        if (incomingRank > currentRank) {
          existing.primarySource = source
        }

        // Se o registro novo tem nome melhor ou anterior não tinha nome
        if (name && (!existing.name || source === 'clients' || source === 'siaf')) {
          existing.name = name
        }

        if (existing.sources.indexOf(source) === -1) {
          if (incomingRank > currentRank) {
            existing.sources.unshift(source)
          } else {
            existing.sources.push(source)
          }
        }

        if (meta && meta.sector && existing.sectors.indexOf(meta.sector) === -1) {
          existing.sectors.push(meta.sector)
        }

        if (interactionDate) {
          if (!existing.lastInteraction || interactionDate > existing.lastInteraction) {
            existing.lastInteraction = interactionDate
          }
        }

        if (meta && meta.instanceName && !existing.instanceName) {
          existing.instanceName = meta.instanceName
        }

        if (hasInteraction) {
          existing.hasInteraction = true
        }
      }
    }

    try {
      // 1. Clientes do Inflow (clients) - Prioridade Máxima
      try {
        var clients = $app.findRecordsByFilter('clients', '', '-created', 500, 0)
        for (var i = 0; i < clients.length; i++) {
          var c = clients[i]
          var phone = c.getString('phone')
          var name = c.getString('name') || c.getString('contact_name')
          addUnifiedRecord(priorityMap, phone, name, 'clients', {
            sector: c.getString('sector'),
            lastInteraction: c.getString('created'),
          })
        }
      } catch (cErr) {
        console.log('[contacts-search] erro ao ler clients:', cErr.message)
      }

      // 2. SIAF Financeiro (clientes via PocketBase remoto) - Prioridade Altíssima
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
          if (digitsQuery && digitsQuery.length >= 4) {
            siafConditions.push('telefone ~ "' + digitsQuery + '"')
            if (digitsQuery.length > 8) {
              siafConditions.push('telefone ~ "' + digitsQuery.slice(-8) + '"')
            }
          }
          if (queryLower && queryLower.length >= 2 && !/^\d+$/.test(queryLower)) {
            var safeQ = queryLower.replace(/["\\]/g, '')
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
              addUnifiedRecord(priorityMap, sPhone, sName, 'siaf', {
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

      // 3. Conversas de WhatsApp (whatsapp_conversations e whatsapp_messages)
      try {
        var waConvs = $app.findRecordsByFilter(
          'whatsapp_conversations',
          '',
          '-last_message_at',
          500,
          0,
        )
        for (var cv = 0; cv < waConvs.length; cv++) {
          var wConv = waConvs[cv]
          addUnifiedRecord(
            priorityMap,
            wConv.getString('contact_number'),
            wConv.getString('contact_name'),
            'whatsapp_conversations',
            {
              sector: wConv.getString('sector'),
              lastInteraction: wConv.getString('last_message_at') || wConv.getString('created'),
            },
          )
        }
      } catch (_) {}

      try {
        var waMsgsList = $app.findRecordsByFilter('whatsapp_messages', '', '-created', 1000, 0)
        for (var wIdx = 0; wIdx < waMsgsList.length; wIdx++) {
          var wMsg = waMsgsList[wIdx]
          // (a) Grupos: alimentam o mapa próprio de grupos (jid completo como chave)
          if (wMsg.getBool('is_group')) {
            addGroupRecord(
              wMsg.getString('group_jid') || wMsg.getString('contact_number'),
              wMsg.getString('group_name'),
              wMsg.getString('sector'),
              wMsg.getString('created'),
            )
            continue
          }
          addUnifiedRecord(
            priorityMap,
            wMsg.getString('contact_number'),
            wMsg.getString('contact_name'),
            'whatsapp_messages',
            {
              sector: wMsg.getString('sector'),
              lastInteraction: wMsg.getString('created'),
            },
          )
        }
      } catch (_) {}

      // 4. Conversas de Instagram (instagram_messages)
      try {
        var igMsgs = $app.findRecordsByFilter('instagram_messages', '', '-created', 500, 0)
        for (var m = 0; m < igMsgs.length; m++) {
          var im = igMsgs[m]
          var imSender = im.getString('sender_username') || im.getString('sender_name')
          var imSenderId = im.getString('sender_id')
          if (imSenderId && /^\d{8,15}$/.test(imSenderId)) {
            addUnifiedRecord(priorityMap, imSenderId, imSender, 'instagram_messages', {
              sector: im.getString('sector'),
              lastInteraction: im.getString('created'),
            })
          }
        }
      } catch (_) {}

      // 5. CRM Leads (leads)
      try {
        var leads = $app.findRecordsByFilter('leads', '', '-created', 500, 0)
        for (var j = 0; j < leads.length; j++) {
          var l = leads[j]
          var lPhone = l.getString('contact') || l.getString('phone_number')
          var lName = l.getString('name') || l.getString('company')
          addUnifiedRecord(priorityMap, lPhone, lName, 'leads', {
            sector: l.getString('sector'),
            lastInteraction: l.getString('last_interaction_at') || l.getString('created'),
          })
        }
      } catch (_) {}

      // 6. Agenda de contatos das instâncias Evolution API
      // 6a. Grupos da agenda Evolution (findGroups) — reforço do mapa de grupos
      try {
        for (var ng = 0; ng < allNumbers.length; ng++) {
          var numRecGroups = allNumbers[ng]
          var instNameGroups = numRecGroups.getString('evolution_instance_name')
          var gUrl =
            numRecGroups.getString('evolution_server_url') ||
            $os.getenv('EVOLUTION_API_URL') ||
            $os.getenv('EVOLUTION_SERVER_URL') ||
            ''
          var gKey =
            numRecGroups.getString('evolution_api_key') ||
            $os.getenv('EVOLUTION_APIKEY') ||
            $os.getenv('EVOLUTION_API_KEY') ||
            ''
          if (instNameGroups && gUrl && gKey) {
            if (gUrl.endsWith('/')) gUrl = gUrl.slice(0, -1)
            var gResp = $http.send({
              url: gUrl + '/group/findGroups/' + encodeURIComponent(instNameGroups),
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: gKey },
              body: JSON.stringify({ getParticipants: false }),
              timeout: 6,
            })
            if (gResp.statusCode >= 200 && gResp.statusCode < 300) {
              var gData = gResp.json || []
              var gList = Array.isArray(gData)
                ? gData
                : Array.isArray(gData.groups)
                  ? gData.groups
                  : []
              for (var gi = 0; gi < gList.length; gi++) {
                var gItem = gList[gi]
                var gJid = gItem.id || gItem.jid || gItem.remoteJid || ''
                var gName = gItem.subject || gItem.name || gItem.pushName || ''
                addGroupRecord(gJid, gName, numRecGroups.getString('sector'), gItem.updated || null)
              }
            }
          }
        }
      } catch (evoGroupErr) {
        console.log('[contacts-search] erro ao buscar grupos da Evolution:', evoGroupErr.message)
      }

      // 6. Agenda de contatos das instâncias Evolution API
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
                if (ecPhone && !ecPhone.includes('@g.us') && !ecPhone.includes('@lid')) {
                  var normEvoPhone = normalizePhoneToInternational(ecPhone)
                  // Se esse contato já existe no mapa prioritário (ex: é cliente, lead ou teve conversa real)
                  if (priorityMap[normEvoPhone]) {
                    // Enriquece dados do contato prioritário (nome se faltava)
                    if (!priorityMap[normEvoPhone].name && ecName) {
                      priorityMap[normEvoPhone].name = ecName
                    }
                    if (priorityMap[normEvoPhone].sources.indexOf('evolution_instance') === -1) {
                      priorityMap[normEvoPhone].sources.push('evolution_instance')
                    }
                  } else {
                    // Contato puramente da agenda externa da Evolution
                    // Guarda no evolutionRawMap
                    addUnifiedRecord(evolutionRawMap, ecPhone, ecName, 'evolution_instance', {
                      sector: numRec.getString('sector'),
                      instanceName: instName,
                    })
                  }
                }
              }
            }
          } catch (evoCallErr) {
            // Continua se a instância estiver offline
          }
        }
      }

      // Função de Match Rígido:
      // - Busca por nome: APENAS em início de palavras (\\btermo), não substring solta no meio da palavra
      // - Busca por número: APENAS se a query tiver 4+ dígitos contíguos
      function matchesRigid(item) {
        if (!rawQuery) return true

        // Match por dígitos (sequência de 4+ dígitos contíguos)
        if (digitsQuery && digitsQuery.length >= 4) {
          var itemDigits = item.phone.replace(/\D/g, '')
          if (itemDigits.indexOf(digitsQuery) !== -1) {
            return true
          }
          if (item.rawPhone) {
            var rawItemDigits = String(item.rawPhone).replace(/\D/g, '')
            if (rawItemDigits.indexOf(digitsQuery) !== -1) {
              return true
            }
          }
        }

        // Match por nome: início de palavra
        if (queryLower && item.name) {
          var nameWords = item.name.toLowerCase().split(/\s+/)
          for (var w = 0; w < nameWords.length; w++) {
            if (nameWords[w].indexOf(queryLower) === 0) {
              return true
            }
          }
        }

        return false
      }

      // Grupos: aplica regra de setores do operador (colaborador vê só os seus; gestor vê tudo)
      // e o match rígido da query. Ordena por última interação.
      var filteredGroups = []
      for (var gk in groupMap) {
        if (Object.prototype.hasOwnProperty.call(groupMap, gk)) {
          var gEntry = groupMap[gk]
          if (currentSector) {
            var gSectors = gEntry.sectors || []
            if (gSectors.length > 0 && gSectors.indexOf(currentSector) === -1) continue
          }
          if (!gEntry.name) {
            var gDigits = gk.replace(/\D/g, '')
            gEntry.name = 'Grupo ' + (gDigits.slice(-4) || 'WhatsApp')
          }
          if (matchesRigid(gEntry)) {
            filteredGroups.push(gEntry)
          }
        }
      }
      filteredGroups.sort(function (a, b) {
        if (a.lastInteraction && b.lastInteraction) {
          return a.lastInteraction < b.lastInteraction ? 1 : -1
        }
        if (a.lastInteraction && !b.lastInteraction) return -1
        if (!a.lastInteraction && b.lastInteraction) return 1
        return (a.name || '').localeCompare(b.name || '')
      })

      // Filtra e classifica contatos prioritários
      var filteredPriority = []
      for (var pKey in priorityMap) {
        if (Object.prototype.hasOwnProperty.call(priorityMap, pKey)) {
          var pItem = priorityMap[pKey]
          if (matchesRigid(pItem)) {
            filteredPriority.push(pItem)
          }
        }
      }

      // Ordena os contatos prioritários:
      // 1. Clientes / SIAF no topo
      // 2. Quem tem conversas reais recentes
      // 3. Quem tem nome vs sem nome
      filteredPriority.sort(function (a, b) {
        var aRank = SOURCE_RANK[a.primarySource] || 0
        var bRank = SOURCE_RANK[b.primarySource] || 0
        if (aRank !== bRank) return bRank - aRank

        if (a.hasInteraction && !b.hasInteraction) return -1
        if (!a.hasInteraction && b.hasInteraction) return 1

        if (a.name && !b.name) return -1
        if (!a.name && b.name) return 1

        if (a.lastInteraction && b.lastInteraction) {
          return a.lastInteraction < b.lastInteraction ? 1 : -1
        }
        return 0
      })

      // Regra 2: Contatos da Evolution
      // - Contatos da Evolution que tiveram interação real (mensagens/conversas)
      //   são promovidos a grupo prioritário/relevante.
      // - Contatos da agenda SEM interação:
      //   Só exibir como fallback/secundário quando a busca tiver 3+ caracteres.
      var filteredEvolutionRelevant = []
      var filteredEvolutionAgenda = []

      for (var eKey in evolutionRawMap) {
        if (Object.prototype.hasOwnProperty.call(evolutionRawMap, eKey)) {
          var eItem = evolutionRawMap[eKey]
          if (matchesRigid(eItem)) {
            if (eItem.hasInteraction) {
              filteredEvolutionRelevant.push(eItem)
            } else if (rawQuery.length >= 3) {
              filteredEvolutionAgenda.push(eItem)
            }
          }
        }
      }

      // Ordena grupo de agenda da Evolution por nome alfabético
      filteredEvolutionAgenda.sort(function (a, b) {
        return (a.name || '').localeCompare(b.name || '')
      })

      // Decide o resultado unificado:
      // Contatos prioritários primeiro (clientes, siaf, conversas reais, leads e evolution com interação)
      var finalPriority = filteredPriority.concat(filteredEvolutionRelevant)

      // Se não há nenhuma sugestão prioritária (ou como fallback complementar quando busca tem 3+ chars),
      // disponibiliza a agenda da Evolution como grupo secundário distinguível.
      // Limitamos agenda da Evolution a no máximo 15 contatos para não poluir.
      var evolutionFallback = filteredEvolutionAgenda.slice(0, 15)

      // Monta resposta unificada com listas categorizadas para o frontend renderizar
      // e também 'contacts' mesclada em ordem estrita de prioridade
      // Grupos entram no topo da lista unificada (máx. 15)
      var combinedContacts = filteredGroups.slice(0, 15).concat(finalPriority.slice(0, 35))

      // Se não há contatos prioritários suficientes ou sobrou espaço, inclui a agenda
      if (rawQuery.length >= 3 && evolutionFallback.length > 0) {
        combinedContacts = combinedContacts.concat(evolutionFallback)
      }

      return e.json(200, {
        success: true,
        total: combinedContacts.length,
        contacts: combinedContacts,
        priorityContacts: finalPriority.slice(0, 35),
        evolutionFallbackContacts: evolutionFallback,
        meta: {
          query: rawQuery,
          hasPriorityResults: finalPriority.length > 0,
        },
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
