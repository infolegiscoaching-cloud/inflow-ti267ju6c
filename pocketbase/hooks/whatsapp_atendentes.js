// ============================================================
// Painel "Atendimentos por Atendente" — INFLOW CRM
// GET /backend/v1/whatsapp/atendentes?dias=30&setor=Todos
// Agrega whatsapp_messages por operator_name: mensagens enviadas,
// conversas atendidas, primeira resposta média, IA vs humano.
// ============================================================

routerAdd('GET', '/backend/v1/whatsapp/atendentes', (e) => {
  try {
    var q = e.requestInfo().query || {}
    var dias = parseInt(q.dias || '30', 10) || 30
    var setorFiltro = String(q.setor || 'Todos')

    var desde = new Date(Date.now() - dias * 86400000).toISOString()

    // Busca mensagens outbound do período
    var filtro =
      "(direction = 'outbound' || direction = 'out') && created >= '" +
      desde.slice(0, 19) +
      '.000Z' +
      "'"
    var mensagens = $app.findRecordsByFilter('whatsapp_messages', filtro, '-created', 10000, 0)

    // Agregação por operator_name
    var mapa = {}
    var totalMensagens = 0
    var totalConversas = 0

    for (var i = 0; i < mensagens.length; i++) {
      var m = mensagens[i]
      var isAi = m.getBool('is_ai_response') || false
      var rawOpName = m.getString('operator_name') || ''
      if (
        !isAi &&
        rawOpName &&
        (rawOpName.toLowerCase() === 'natasha' ||
          rawOpName.toLowerCase() === 'íris' ||
          rawOpName.toLowerCase() === 'iris' ||
          rawOpName.toLowerCase().indexOf('secretária ia') >= 0 ||
          rawOpName.toLowerCase().indexOf('ia infolegis') >= 0)
      ) {
        isAi = true
      }
      var nome = isAi ? '🤖 Íris' : rawOpName || 'Sem registro'
      var setor = m.getString('sector') || 'Geral'

      if (setorFiltro !== 'Todos' && setor !== setorFiltro) continue

      if (!mapa[nome]) {
        mapa[nome] = {
          operator_name: nome,
          is_ai: isAi,
          setor: setor,
          mensagens_enviadas: 0,
          conversas: {},
          primeira_resposta_ms_total: 0,
          primeiras_respostas: 0,
        }
      }

      mapa[nome].mensagens_enviadas++
      totalMensagens++

      var chaveConv = m.getString('whatsapp_number') + '|' + m.getString('contact_number')
      if (!mapa[nome].conversas[chaveConv]) {
        mapa[nome].conversas[chaveConv] = true
        totalConversas++

        // Tempo de primeira resposta: diferença entre a 1ª outbound humana e a 1ª inbound da conversa
        try {
          var primeirasInbound = $app.findRecordsByFilter(
            'whatsapp_messages',
            "whatsapp_number = '" +
              m.getString('whatsapp_number') +
              "' && contact_number = '" +
              m.getString('contact_number') +
              "' && (direction = 'inbound' || direction = 'in')",
            'created',
            1,
            0,
          )
          if (primeirasInbound && primeirasInbound.length > 0) {
            var tIn = new Date(primeirasInbound[0].getString('created')).getTime()
            var tOut = new Date(m.getString('created')).getTime()
            if (tOut > tIn && tOut - tIn < 86400000 * 2) {
              mapa[nome].primeira_resposta_ms_total += tOut - tIn
              mapa[nome].primeiras_respostas++
            }
          }
        } catch (_) {}
      }
    }

    // Monta lista final
    var lista = []
    for (var nome2 in mapa) {
      var a = mapa[nome2]
      var numConversas = 0
      for (var k in a.conversas) numConversas++
      var mediaMs =
        a.primeiras_respostas > 0
          ? Math.round(a.primeira_resposta_ms_total / a.primeiras_respostas)
          : 0
      var mediaMin = Math.round(mediaMs / 60000)
      lista.push({
        operator_name: a.operator_name,
        is_ai: a.is_ai,
        setor: a.setor,
        mensagens_enviadas: a.mensagens_enviadas,
        conversas_atendidas: numConversas,
        primeira_resposta_media_min: mediaMin,
      })
    }

    // Ordena por mensagens enviadas
    lista.sort(function (a, b) {
      return b.mensagens_enviadas - a.mensagens_enviadas
    })

    return e.json(200, {
      success: true,
      periodo_dias: dias,
      setor: setorFiltro,
      total_mensagens: totalMensagens,
      total_conversas: totalConversas,
      atendentes: lista,
    })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})
