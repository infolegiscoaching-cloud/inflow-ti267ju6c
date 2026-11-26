/// <reference path="../pb_data/types.d.ts" />

/**
 * Migration 1773000017 — Corrige a URL do webhook Evolution das linhas de WhatsApp.
 *
 * As 3 linhas (Contábil, Cursos, Administrativo) tiveram evolution_webhook_url
 * registrada apontando para o host antigo shrd00.internal.goskip.dev. O backend
 * atual do projeto vive em shrd03 (gestao-de-equipe-6bbb3.shrd03.internal.goskip.dev),
 * então a Evolution postava para um host que não entrega mais as mensagens.
 *
 * Idempotente: só reescreve registros cujo campo ainda contenha "shrd00." e só
 * troca o trecho do host (shrd00 → shrd03), preservando o resto da URL.
 */

migrate(
  (app) => {
    const records = app.findRecordsByFilter(
      'whatsapp_numbers',
      'evolution_webhook_url ~ "shrd00."',
      '-created',
      200,
      0,
    )

    let corrigidos = 0
    for (let i = 0; i < records.length; i++) {
      const rec = records[i]
      const urlAtual = rec.getString('evolution_webhook_url') || ''
      if (urlAtual.indexOf('shrd00.') === -1) continue

      const novaUrl = urlAtual.split('shrd00.').join('shrd03.')
      rec.set('evolution_webhook_url', novaUrl)
      // URL mudou: o webhook na Evolution precisa ser re-registrado.
      // O hook de conexão/status compara o campo com a URL atual antes de
      // re-registrar, e o cron de estado também re-registra quando difere.
      rec.set('evolution_webhook_status', 'pendente')
      app.save(rec)
      corrigidos++
      console.log(
        '[1773000017] evolution_webhook_url corrigida para ' +
          rec.getString('display_name') +
          ': ' +
          novaUrl,
      )
    }

    console.log('[1773000017] Registros corrigidos: ' + corrigidos)
  },
  (app) => {
    // down: restaura shrd00 apenas nos registros corrigidos (a URL shrd03 aponta
    // para o MESMO projeto, então a reversão é segura pelo mesmo critério).
    const records = app.findRecordsByFilter(
      'whatsapp_numbers',
      'evolution_webhook_url ~ "gestao-de-equipe-6bbb3.shrd03."',
      '-created',
      200,
      0,
    )
    for (let i = 0; i < records.length; i++) {
      const rec = records[i]
      const urlAtual = rec.getString('evolution_webhook_url') || ''
      if (urlAtual.indexOf('gestao-de-equipe-6bbb3.shrd03.') === -1) continue
      rec.set(
        'evolution_webhook_url',
        urlAtual.split('gestao-de-equipe-6bbb3.shrd03.').join('gestao-de-equipe-6bbb3.shrd00.'),
      )
      app.save(rec)
    }
  },
)
