/// <reference path="../pb_data/types.d.ts" />

/**
 * Cron "whatsapp_backfill" (a cada 3 min) — rede de segurança da recepção de WhatsApp.
 *
 * Se um POST do webhook não chega (queda momentânea, Evolution reiniciada, host
 * temporariamente inalcançável), as mensagens do celular ainda entram no espelho aqui:
 *   1. Para cada linha de whatsapp_numbers com instância Evolution conectada;
 *   2. Consulta as últimas mensagens da sessão na Evolution (POST /chat/fetchMessages/{inst},
 *      fallback POST /chat/findMessages/{inst} — Evolution API v2);
 *   3. Grava em whatsapp_messages SOMENTE as mensagens que ainda não existem, com dedupe
 *      por wam_id (o webhook grava wam_id em toda mensagem). Nunca sobrescreve nem duplica.
 *
 * Idempotente e tolerante a falha: erro em uma linha NÃO bloqueia as outras.
 * Hook 100% let/const (strict mode — variável sem declaração vira ReferenceError silencioso).
 */

cronAdd('whatsapp_backfill', '*/3 * * * *', () => {
  const TAG = '[whatsapp_backfill]'
  try {
    const envBase = String(
      $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || '',
    )
    const envKey = String($os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || '')

    function instanciaConfigurada(rec) {
      const inst = String(rec.getString('evolution_instance_name') || '')
      const base = String(rec.getString('evolution_server_url') || envBase || '')
      const key = String(rec.getString('evolution_api_key') || envKey || '')
      return Boolean(inst && base && key)
    }

    function evoRequest(rec, method, path, payload) {
      let base = String(rec.getString('evolution_server_url') || envBase || '')
      if (base.endsWith('/')) base = base.slice(0, -1)
      const key = String(rec.getString('evolution_api_key') || envKey || '')
      if (!base || !key) {
        return { ok: false, status: 0, erro: 'Evolution API não configurada.' }
      }
      try {
        const opts = {
          url: base + path,
          method: method,
          headers: { 'Content-Type': 'application/json', apikey: key },
          timeout: 25,
        }
        if (payload) {
          opts.body = JSON.stringify(payload)
        }
        const res = $http.send(opts)
        let parsed = {}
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

    function normalizarLista(data) {
      if (!data) return []
      if (Array.isArray(data)) return data
      if (Array.isArray(data.messages)) return data.messages
      if (data.messages && Array.isArray(data.messages.records)) return data.messages.records
      if (Array.isArray(data.data)) return data.data
      if (data.response && Array.isArray(data.response.messages)) return data.response.messages
      return []
    }

    function extrairTexto(msgObj) {
      if (!msgObj) return ''
      const candidatos = [
        msgObj.conversation,
        msgObj.extendedTextMessage && msgObj.extendedTextMessage.text,
        msgObj.imageMessage && msgObj.imageMessage.caption,
        msgObj.videoMessage && msgObj.videoMessage.caption,
        msgObj.documentMessage && msgObj.documentMessage.caption,
        msgObj.documentWithCaptionMessage && msgObj.documentWithCaptionMessage.caption,
      ]
      for (let c = 0; c < candidatos.length; c++) {
        if (candidatos[c]) return String(candidatos[c])
      }
      if (msgObj.audioMessage) return '🎤 Mensagem de voz'
      if (msgObj.stickerMessage) return '🎨 Figurinha'
      if (msgObj.imageMessage) return '🖼️ Imagem'
      if (msgObj.videoMessage) return '🎥 Vídeo'
      if (msgObj.documentMessage || msgObj.documentWithCaptionMessage) return '📎 Documento'
      if (msgObj.locationMessage) return '📍 Localização'
      if (msgObj.contactMessage) return '👤 Contato compartilhado'
      if (msgObj.contactsArrayMessage) return '👥 Contatos compartilhados'
      return ''
    }

    function sincronizarConversa(numberId, contactNum, contactNm, ehGrupo, lastText, dir, iso) {
      try {
        let conv = null
        const convs = $app.findRecordsByFilter(
          'whatsapp_conversations',
          `whatsapp_number = "${numberId}" && contact_number = "${contactNum}"`,
          '-created',
          1,
          0,
        )
        if (convs && convs.length > 0) {
          conv = convs[0]
        } else {
          conv = new Record($app.findCollectionByNameOrId('whatsapp_conversations'))
          conv.set('whatsapp_number', numberId)
          conv.set('contact_number', contactNum)
          conv.set('status', 'aberta')
          conv.set('unread_count', 0)
          if (contactNm) conv.set('contact_name', contactNm)
        }
        conv.set('last_message_at', iso)
        conv.set('last_message_text', lastText)
        conv.set('last_message_direction', dir)
        conv.set('origin', 'celular')
        if (!conv.getString('contact_name') && contactNm) {
          conv.set('contact_name', contactNm)
        }
        if (ehGrupo) {
          conv.set('is_group', true)
        }
        $app.save(conv)
      } catch (convErr) {
        console.log(TAG, 'Erro ao sincronizar conversa:', convErr.message)
      }
    }

    function processarLinha(rec) {
      const instanceName = String(rec.getString('evolution_instance_name') || '')
      if (!instanceName || !instanciaConfigurada(rec)) {
        return 0
      }

      // Só puxa quando a sessão está aberta (evita chamadas pesadas com linha fora)
      const st = evoRequest(
        rec,
        'GET',
        '/instance/connectionState/' + encodeURIComponent(instanceName),
        null,
      )
      if (
        !st.ok ||
        !st.data ||
        !st.data.instance ||
        String(st.data.instance.state || '') !== 'open'
      ) {
        return 0
      }

      // Últimas mensagens da sessão (todas as conversas). fetchMessages é o endpoint
      // oficial da v2; findMessages (leitura do store) entra como fallback.
      let fetchRes = evoRequest(
        rec,
        'POST',
        '/chat/fetchMessages/' + encodeURIComponent(instanceName),
        { limit: 60 },
      )
      if (!fetchRes.ok) {
        fetchRes = evoRequest(
          rec,
          'POST',
          '/chat/findMessages/' + encodeURIComponent(instanceName),
          { limit: 60 },
        )
      }
      if (!fetchRes.ok) {
        console.log(
          TAG,
          'Sem mensagens da Evolution para',
          instanceName,
          '(HTTP ' + fetchRes.status + (fetchRes.erro ? ': ' + fetchRes.erro : '') + ')',
        )
        return 0
      }

      const brutas = normalizarLista(fetchRes.data)
      if (!brutas || brutas.length === 0) {
        return 0
      }

      // Normaliza + ordena do mais antigo para o mais novo (a sincronização de
      // conversa termina com a mensagem mais recente)
      const msgs = []
      for (let i = 0; i < brutas.length; i++) {
        const m = brutas[i] || {}
        const key = m.key || {}
        const remoteJid = String(m.remoteJid || key.remoteJid || '')
        const wamId = String(m.keyId || key.id || m.id || '')
        if (!remoteJid || !wamId) continue
        // Ignora statuses e canais que o espelho não acompanha
        if (remoteJid === 'status@broadcast' || remoteJid.indexOf('@broadcast') !== -1) continue
        if (remoteJid.indexOf('@newsletter') !== -1) continue
        const fromMe = typeof m.fromMe !== 'undefined' ? Boolean(m.fromMe) : Boolean(key.fromMe)
        const participant = String(m.participant || key.participant || '')
        const pushName = String(m.pushName || '')
        const tsSec = Number(m.messageTimestamp || 0)
        let iso = ''
        try {
          if (m.createdAt) iso = new Date(m.createdAt).toISOString()
        } catch (_) {}
        if (!iso && tsSec > 0) iso = new Date(tsSec * 1000).toISOString()
        if (!iso) iso = new Date().toISOString()
        msgs.push({
          remoteJid: remoteJid,
          wamId: wamId,
          fromMe: fromMe,
          participant: participant,
          pushName: pushName,
          iso: iso,
          texto: extrairTexto(m.message),
        })
      }
      msgs.sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0))

      const numberId = rec.getString('id')
      let importadas = 0

      for (let j = 0; j < msgs.length; j++) {
        try {
          const msg = msgs[j]
          if (!msg.texto) continue

          // DEDUPE por wam_id: o webhook grava wam_id em toda mensagem recebida/
          // enviada — se já existe, nunca regrava nem duplica.
          const existentes = $app.findRecordsByFilter(
            'whatsapp_messages',
            `whatsapp_number = "${numberId}" && wam_id = "${msg.wamId}"`,
            '-created',
            1,
            0,
          )
          if (existentes && existentes.length > 0) continue

          const ehGrupo = /@(g\.us|lid)$/i.test(msg.remoteJid)

          const novo = new Record($app.findCollectionByNameOrId('whatsapp_messages'))
          novo.set('whatsapp_number', numberId)
          novo.set('sector', rec.getString('sector'))
          novo.set('origin', 'celular')
          novo.set('contact_number', msg.remoteJid)
          novo.set('text', msg.texto)
          novo.set('wam_id', msg.wamId)
          novo.set('created', msg.iso)
          if (msg.fromMe) {
            novo.set('direction', 'outbound')
            novo.set('delivery_status', 'sent')
            novo.set('is_ai_response', false)
            // Decisão do usuário: outbound do celular sem autoria deduzível fica
            // com o rótulo genérico "Atendente" (nunca nome por pushname/sorteio)
            novo.set('operator_name', 'Atendente')
            novo.set('operator_user', '')
          } else {
            novo.set('direction', 'inbound')
            novo.set('delivery_status', 'received')
            novo.set('operator_name', '')
            novo.set('operator_user', '')
            if (msg.pushName) novo.set('contact_name', msg.pushName)
            if (ehGrupo) {
              novo.set('is_group', true)
              novo.set('group_jid', msg.remoteJid)
              novo.set(
                'sender_name',
                msg.participant ? String(msg.participant).split('@')[0] : msg.pushName,
              )
            }
          }
          $app.save(novo)
          importadas++

          sincronizarConversa(
            numberId,
            msg.remoteJid,
            msg.fromMe ? '' : msg.pushName,
            ehGrupo,
            msg.texto,
            msg.fromMe ? 'outbound' : 'inbound',
            msg.iso,
          )
        } catch (msgErr) {
          console.log(TAG, 'Erro ao importar mensagem:', msgErr.message)
        }
      }

      return importadas
    }

    const registros = $app.findRecordsByFilter(
      'whatsapp_numbers',
      'evolution_instance_name != ""',
      '-created',
      100,
      0,
    )
    if (!registros || registros.length === 0) {
      return
    }

    let linhasVerificadas = 0
    let totalImportadas = 0
    for (let i = 0; i < registros.length; i++) {
      try {
        const importadas = processarLinha(registros[i])
        if (importadas > 0) {
          linhasVerificadas++
          totalImportadas += importadas
        } else {
          linhasVerificadas++
        }
      } catch (lineErr) {
        // Erro em UMA linha nunca bloqueia as outras
        console.log(
          TAG,
          'Erro na linha',
          String(registros[i].getString('evolution_instance_name') || '?'),
          ':',
          lineErr.message,
        )
      }
    }

    console.log(
      TAG,
      'Ciclo concluído — linhas verificadas:',
      linhasVerificadas,
      '| novas mensagens importadas:',
      totalImportadas,
    )
  } catch (err) {
    console.error(TAG, 'Erro inesperado:', err && err.message ? err.message : err)
  }
})
