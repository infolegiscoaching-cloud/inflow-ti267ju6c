// ============================================================
// Conexão Evolution API por número do INFLOW (QR na tela)
// Endpoints (autenticados):
//   GET    /backend/v1/whatsapp-numbers/{id}/connect — cria (se preciso) + QR/pairing + status
//   GET    /backend/v1/whatsapp-numbers/{id}/status  — sincroniza status com a Evolution
//   DELETE /backend/v1/whatsapp-numbers/{id}/connect — desconecta e apaga a instância
//
// REGRA DA PLATAFORMA: toda a lógica fica DENTRO dos callbacks (routerAdd).
// ============================================================

routerAdd('GET', '/backend/v1/whatsapp-numbers/{id}/connect', (e) => {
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
    if (!base || !key)
      return { ok: false, status: 0, erro: 'Evolution API não configurada no servidor.' }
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
  function slugSetor(sector) {
    var s = String(sector || 'setor').toLowerCase()
    s = s
      .replace(/[áàãâ]/g, 'a')
      .replace(/[éê]/g, 'e')
      .replace(/[í]/g, 'i')
    s = s
      .replace(/[óôõ]/g, 'o')
      .replace(/[ú]/g, 'u')
      .replace(/[ç]/g, 'c')
    s = s.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
    return s || 'setor'
  }

  try {
    var id = e.request.pathValue('id')
    var rec = $app.findRecordById('whatsapp_numbers', id)
    var sector = rec.getString('sector')

    // Nome da instância: inflow_<setor> (determinístico por número)
    var instanceName = rec.getString('evolution_instance_name')
    if (!instanceName) instanceName = 'inflow_' + slugSetor(sector)

    var numero = rec.getString('phone_number') || ''
    var numeroLimpo = numero.replace(/\D/g, '')

    // 1. Verifica se a instância já existe na Evolution
    var st = evoCall('GET', '/instance/connectionState/' + encodeURIComponent(instanceName))
    var existe = st.ok

    // 2. Se não existe, cria
    if (!existe) {
      var criacao = evoCall('POST', '/instance/create', {
        instanceName: instanceName,
        qrcode: true,
        integration: 'WHATSAPP-BAILEYS',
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

    // 3. Pede QR/pairing
    var path = '/instance/connect/' + encodeURIComponent(instanceName)
    if (numeroLimpo) path += '?number=' + numeroLimpo
    var res = evoCall('GET', path)

    var qrBase64 = res.ok && res.data ? res.data.base64 || '' : ''
    var pairingCode = res.ok && res.data ? res.data.pairingCode || '' : ''

    // 4. Status atual
    var statusAtual = 'aguardando_credenciais'
    var st2 = evoCall('GET', '/instance/connectionState/' + encodeURIComponent(instanceName))
    if (st2.ok && st2.data && st2.data.instance) {
      statusAtual = estadoParaStatus(st2.data.instance.state)
    }

    // 5. Persiste credenciais no número (a apikey é a global da VPS)
    rec.set('evolution_instance_name', instanceName)
    rec.set('evolution_server_url', evoBase())
    rec.set('evolution_api_key', evoKey())
    rec.set('evolution_status', statusAtual)
    if (statusAtual === 'conectado') rec.set('status', 'conectado')
    $app.save(rec)

    return e.json(200, {
      success: true,
      instance_name: instanceName,
      status: statusAtual,
      qr: qrBase64,
      pairingCode: pairingCode,
      expiraEmSegundos: 60,
    })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})

routerAdd('GET', '/backend/v1/whatsapp-numbers/{id}/status', (e) => {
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
  function estadoParaStatus(estado) {
    var s = String(estado || '').toLowerCase()
    if (s === 'open') return 'conectado'
    if (s === 'connecting') return 'connecting'
    return 'aguardando_credenciais'
  }

  try {
    var id = e.request.pathValue('id')
    var rec = $app.findRecordById('whatsapp_numbers', id)
    var instanceName = rec.getString('evolution_instance_name')
    if (!instanceName) {
      return e.json(200, {
        success: true,
        status: rec.getString('status'),
        aviso: 'Instância ainda não criada.',
      })
    }
    var st = evoCall('GET', '/instance/connectionState/' + encodeURIComponent(instanceName))
    var status = rec.getString('status')
    if (st.ok && st.data && st.data.instance) {
      status = estadoParaStatus(st.data.instance.state)
      rec.set('evolution_status', status)
      if (status === 'conectado') rec.set('status', 'conectado')
      $app.save(rec)
      return e.json(200, { success: true, status: status, instance_name: instanceName })
    }
    return e.json(200, {
      success: true,
      status: status,
      aviso: st.erro || 'Sem resposta da Evolution',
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
