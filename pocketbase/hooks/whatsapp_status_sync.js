/// <reference path="../pb_data/types.d.ts" />

/**
 * Cron "whatsapp_reconcile" (a cada 5 min) — Infra Evolution das linhas de WhatsApp.
 *
 * Para cada registro de whatsapp_numbers com instância configurada:
 *   1. Consulta o estado REAL da instância na Evolution (GET /instance/connectionState/{inst});
 *   2. Atualiza evolution_status (e status) para refletir o estado atual — hoje o campo
 *      fica congelado e mascara quedas de sessão;
 *   3. Se a instância está aberta (conectada) e o webhook registrado na Evolution difere
 *      da URL persistida em evolution_webhook_url (ou o re-registro está pendente/falhou),
 *      re-registra o webhook na instância usando o valor ATUALIZADO do campo — assim a
 *      Evolution volta a avisar o InFlow mesmo que a sessão seja recriada.
 *
 * Credenciais: prioridade para as do próprio registro (evolution_server_url /
 * evolution_api_key), com fallback para os segredos EVOLUTION_API_URL / EVOLUTION_API_KEY
 * (mesma estratégia usada em whatsapp_connect.js). Hook 100% let/const (strict mode).
 */

cronAdd('whatsapp_reconcile', '*/5 * * * *', () => {
  const TAG = '[whatsapp_reconcile]'
  try {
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

    const envBase = String(
      $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || '',
    )
    const envKey = String($os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || '')

    function estadoParaStatus(estado) {
      const s = String(estado || '').toLowerCase()
      if (s === 'open') return 'conectado'
      if (s === 'connecting') return 'connecting'
      return 'aguardando_credenciais'
    }

    function instanciaConfigurada(rec) {
      const inst = String(rec.getString('evolution_instance_name') || '')
      const base = String(rec.getString('evolution_server_url') || envBase || '')
      const key = String(rec.getString('evolution_api_key') || envKey || '')
      return inst && base && key
    }

    function evoCall(rec, path) {
      let base = String(rec.getString('evolution_server_url') || envBase || '')
      if (base.endsWith('/')) base = base.slice(0, -1)
      const key = String(rec.getString('evolution_api_key') || envKey || '')
      if (!base || !key) {
        return { ok: false, status: 0, erro: 'Evolution API não configurada.' }
      }
      try {
        const res = $http.send({
          url: base + path,
          method: 'GET',
          headers: { 'Content-Type': 'application/json', apikey: key },
          timeout: 20,
        })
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

    function webhookAlvo(rec) {
      let url = String(rec.getString('evolution_webhook_url') || '')
      if (!url) {
        const base = String($os.getenv('PB_INSTANCE_URL') || $os.getenv('SITE_URL') || '')
        url =
          (base ? base.replace(/\/$/, '') : 'https://api.infolegis.net') +
          '/backend/v1/whatsapp/webhook'
      }
      return url
    }

    function registrarWebhook(rec, instanceName, webhookTargetUrl) {
      const base0 = String(rec.getString('evolution_server_url') || envBase || '').replace(
        /\/$/,
        '',
      )
      const key = String(rec.getString('evolution_api_key') || envKey || '')
      if (!base0 || !key) {
        return { ok: false, error: 'Evolution API não configurada.' }
      }
      const payload = {
        webhook: {
          enabled: true,
          url: webhookTargetUrl,
          byEvents: false,
          base64: true,
          events: ['MESSAGES_UPSERT'],
        },
      }
      try {
        const res = $http.send({
          url: base0 + '/webhook/set/' + encodeURIComponent(instanceName),
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: key },
          body: JSON.stringify(payload),
          timeout: 20,
        })
        if (res.statusCode >= 200 && res.statusCode < 300) {
          return { ok: true, error: '' }
        }
        let msg = ''
        try {
          const j = res.json || {}
          msg = (j.response && j.response.message) || j.message || ''
        } catch (_) {}
        if (!msg) {
          msg = 'Falha na comunicação com a Evolution API (HTTP ' + res.statusCode + ')'
        }
        return { ok: false, error: msg }
      } catch (err) {
        return { ok: false, error: String(err && err.message ? err.message : err) }
      }
    }

    for (let i = 0; i < registros.length; i++) {
      const rec = registros[i]
      const instanceName = String(rec.getString('evolution_instance_name') || '')
      if (!instanceName || !instanciaConfigurada(rec)) {
        continue
      }

      const st = evoCall(rec, '/instance/connectionState/' + encodeURIComponent(instanceName))
      if (!st.ok || !st.data || !st.data.instance) {
        console.log(
          TAG,
          'Sem estado da Evolution para',
          instanceName,
          '(HTTP ' + st.status + (st.erro ? ': ' + st.erro : '') + ')',
        )
        continue
      }

      const novoStatus = estadoParaStatus(st.data.instance.state)
      const statusAntigo = String(rec.getString('evolution_status') || '')
      const statusAppAntigo = String(rec.getString('status') || '')

      if (statusAntigo !== novoStatus) {
        rec.set('evolution_status', novoStatus)
      }
      if (novoStatus === 'conectado' && statusAppAntigo !== 'conectado') {
        rec.set('status', 'conectado')
      } else if (novoStatus !== 'conectado' && statusAppAntigo === 'conectado') {
        // sessão caiu na Evolution — refletir no status do app (não mascara queda)
        rec.set('status', 'aguardando_credenciais')
      }

      let mudou = statusAntigo !== novoStatus || statusAppAntigo !== String(rec.getString('status'))

      if (novoStatus === 'conectado') {
        const alvo = webhookAlvo(rec)
        const statusWebhook = String(rec.getString('evolution_webhook_status') || '')
        let precisaRegistrar =
          statusWebhook === 'pendente' ||
          statusWebhook === 'falha' ||
          String(rec.getString('evolution_webhook_url') || '') !== alvo
        if (!precisaRegistrar) {
          // O registro pode dizer "configurado" e ainda apontar para uma URL antiga
          // registrada na Evolution (ex.: host shrd00 corrigido para shrd03 pela
          // migration 1773000017). Confere o webhook REAL da instância:
          const atual = evoCall(rec, '/webhook/find/' + encodeURIComponent(instanceName))
          if (atual.ok && atual.data && atual.data.webhook) {
            const urlAtual = String(atual.data.webhook.url || '').replace(/\/$/, '')
            if (urlAtual && urlAtual !== alvo.replace(/\/$/, '')) {
              precisaRegistrar = true
              console.log(
                TAG,
                'Webhook divergente em',
                instanceName,
                '(Evolution:',
                urlAtual,
                '→ alvo:',
                alvo + ')',
              )
            }
          }
          // se a consulta falhar, mantém a decisão baseada nos campos (não bloqueia)
        }
        if (precisaRegistrar) {
          const reg = registrarWebhook(rec, instanceName, alvo)
          if (reg.ok) {
            rec.set('evolution_webhook_status', 'configurado')
            rec.set('evolution_webhook_url', alvo)
            rec.set('evolution_webhook_error', '')
            mudou = true
            console.log(TAG, 'Webhook re-registrado em', instanceName, '→', alvo)
          } else {
            rec.set('evolution_webhook_status', 'falha')
            rec.set('evolution_webhook_error', reg.error)
            mudou = true
            console.log(TAG, 'Falha ao re-registrar webhook em', instanceName, ':', reg.error)
          }
        }
      }

      if (mudou) {
        try {
          $app.save(rec)
        } catch (saveErr) {
          console.log(TAG, 'Erro ao salvar', instanceName, ':', saveErr.message)
        }
      }
    }
  } catch (err) {
    console.error(TAG, 'Erro inesperado:', err && err.message ? err.message : err)
  }
})
