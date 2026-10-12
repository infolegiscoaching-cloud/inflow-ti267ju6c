// ============================================================
// WORKER da ponte (INFLOW) — v6:
// kick (1min): pendentes + auto-cura de erros sem ERRO_FINAL.
// collect2: re-agenda leitura para wait|/coleta| (corrige deadlock).
// collect3: trata wait/coleta ANTES do guard read:; contador de
// espera WAIT#n (15 ciclos ~30min → erro tempo excedido).
// Lê j.resultado (API da ponte). Tudo inline (regra JSVM).
// ============================================================

cronAdd('youtube_kick', '*/1 * * * *', () => {
  try {
    const TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
    const BASE = ($secrets.get('FINANCEIRO_BACKEND_URL') || '').replace(/\/$/, '')
    if (!TOKEN || !BASE) {
      console.error('[youtube_kick] secrets ausentes')
      return
    }

    let alvos = []
    try {
      alvos = $app.findRecordsByFilter(
        'youtube_transcripts',
        "status = 'pendente'",
        '-created',
        10,
        0,
      )
    } catch (fErr) {
      console.error('[youtube_kick] filtro pendente falhou: ' + fErr.message)
      alvos = []
    }
    try {
      const erros = $app.findRecordsByFilter(
        'youtube_transcripts',
        "status = 'erro' && error !~ 'ERRO_FINAL'",
        '-created',
        5,
        0,
      )
      alvos = alvos.concat(erros)
    } catch (_) {}
    // auto-cura também de "Tempo excedido" e do ERRO_FINAL antigo "Transcrição vazia"
    // (o txt pode já existir na VPS — a próxima rodada coleta via cache)
    try {
      const tempo = $app.findRecordsByFilter(
        'youtube_transcripts',
        "status = 'erro' && (error ~ 'Tempo excedido' || error ~ 'Transcrição vazia')",
        '-created',
        5,
        0,
      )
      alvos = alvos.concat(tempo)
    } catch (_) {}

    // STALE-GUARD (à prova de falha): qualquer registro não-concluido
    // parado há mais de 60 min volta pra pendente — o cache do txt na
    // VPS faz a recuperação ser rápida. Cobre QUALQUER estado travado.
    try {
      const todos = $app.findRecordsByFilter(
        'youtube_transcripts',
        "status != 'concluido'",
        '-created',
        20,
        0,
      )
      const limite = Date.now() - 60 * 60 * 1000
      for (let s = 0; s < todos.length; s++) {
        const r = todos[s]
        let up = 0
        try {
          up = new Date(String(r.getString('updated')).replace(' ', 'T')).getTime()
        } catch (_) {
          up = 0
        }
        if (up > 0 && up < limite) {
          r.set('status', 'pendente')
          r.set('error', '')
          $app.save(r)
          alvos.push(r)
          console.log('[youtube_kick] stale recuperado: ' + r.getString('video_id'))
        }
      }
    } catch (_) {}

    if (!alvos.length) return

    for (let i = 0; i < alvos.length; i++) {
      const rec = alvos[i]
      const videoId = rec.getString('video_id')
      if (!videoId) continue

      let tituloReal = rec.getString('title') || ''
      if (
        tituloReal.indexOf('cmd:') === 0 ||
        tituloReal.indexOf('read:') === 0 ||
        tituloReal.indexOf('wait|') === 0 ||
        tituloReal.indexOf('coleta|') === 0
      ) {
        tituloReal = tituloReal.split('|')[1] || ''
      }

      if (!tituloReal) {
        try {
          const oRes = $http.send({
            url:
              'https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=' +
              videoId +
              '&format=json',
            method: 'GET',
            timeout: 10,
          })
          if (oRes.statusCode === 200 && oRes.json && oRes.json.title) {
            tituloReal = String(oRes.json.title).slice(0, 190)
          }
        } catch (_) {}
      }

      const cmd =
        "nohup sh -c 'if [ -s /tmp/yt_" +
        videoId +
        '.txt ]; then echo CACHE_HIT >> /tmp/yt_' +
        videoId +
        '.log; else chattr -i /root/yt_cookies.txt 2>/dev/null; cp /root/yt_cookies_master.txt /root/yt_cookies.txt 2>/dev/null; if [ ! -f /tmp/yt_' +
        videoId +
        '.mp3 ]; then yt-dlp --proxy socks5://127.0.0.1:1080 --cookies /root/yt_cookies.txt --extractor-args "youtube:player_client=web_embedded,default" -f bestaudio -x --audio-format mp3 -o /tmp/yt_' +
        videoId +
        '.mp3 --force-overwrites "https://www.youtube.com/watch?v=' +
        videoId +
        '" > /tmp/yt_' +
        videoId +
        '.log 2>&1; if [ ! -f /tmp/yt_' +
        videoId +
        '.mp3 ]; then yt-dlp --proxy socks5://127.0.0.1:1080 --extractor-args "youtube:player_client=tv,mweb" -f bestaudio -x --audio-format mp3 -o /tmp/yt_' +
        videoId +
        '.mp3 --force-overwrites "https://www.youtube.com/watch?v=' +
        videoId +
        '" >> /tmp/yt_' +
        videoId +
        '.log 2>&1; fi; fi; fi; if [ -f /tmp/yt_' +
        videoId +
        '.mp3 ] && [ ! -s /tmp/yt_' +
        videoId +
        '.txt ]; then curl -s -m 1800 "http://127.0.0.1:9000/asr?task=transcribe&language=pt&beam_size=1&condition_on_previous_text=false" -F "audio_file=@/tmp/yt_' +
        videoId +
        '.mp3" > /tmp/yt_' +
        videoId +
        '.txt 2>/dev/null; fi; if [ -s /tmp/yt_' +
        videoId +
        '.txt ]; then echo TRANSCRIBE_OK >> /tmp/yt_' +
        videoId +
        '.log; else echo TRANSCRIBE_FAIL >> /tmp/yt_' +
        videoId +
        ".log; fi' >/dev/null 2>&1 & echo ENFILEIRADO_" +
        videoId

      let res
      try {
        res = $http.send({
          url: BASE + '/backend/v1/vps/queue',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Bridge-Token': TOKEN },
          body: JSON.stringify({ comando: cmd }),
          timeout: 25,
        })
      } catch (netErr) {
        console.error(
          '[youtube_kick] HTTP falhou p/ ' + videoId + ': ' + (netErr.message || 'rede'),
        )
        continue
      }

      let j = {}
      try {
        j = res.json || {}
      } catch (_) {}
      if (res.statusCode >= 200 && res.statusCode < 300 && j.id) {
        rec.set('status', 'transcrevendo')
        rec.set(
          'error',
          rec.getString('error').indexOf('WAIT#') === 0 ? rec.getString('error') : '',
        )
        rec.set('title', 'cmd:' + j.id + '|' + (tituloReal || ''))
        $app.save(rec)
        console.log('[youtube_kick] enfileirado ' + videoId + ' → cmd ' + j.id)
      } else {
        rec.set('status', 'erro')
        rec.set(
          'error',
          'ERRO_FINAL|Ponte recusou (' +
            res.statusCode +
            '): ' +
            String(j.erro || '').slice(0, 250),
        )
        rec.set('title', tituloReal || rec.getString('title'))
        $app.save(rec)
        console.error('[youtube_kick] ponte recusou p/ ' + videoId)
      }
    }
  } catch (err) {
    console.error('[youtube_kick] erro geral: ' + err.message)
  }
})

// Coletor 1: 'transcrevendo' → comando terminou na VPS?
cronAdd('youtube_collect', '*/1 * * * *', () => {
  try {
    const TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
    const BASE = ($secrets.get('FINANCEIRO_BACKEND_URL') || '').replace(/\/$/, '')
    if (!TOKEN || !BASE) return
    let itens = []
    try {
      itens = $app.findRecordsByFilter(
        'youtube_transcripts',
        "status = 'transcrevendo'",
        '-created',
        5,
        0,
      )
    } catch (_) {
      itens = []
    }
    for (let i = 0; i < itens.length; i++) {
      const rec = itens[i]
      const title = rec.getString('title') || ''
      if (title.indexOf('cmd:') !== 0) continue
      const cmdId = title.slice(4).split('|')[0]
      let res
      try {
        res = $http.send({
          url: BASE + '/backend/v1/vps/result/' + cmdId,
          method: 'GET',
          headers: { 'X-Bridge-Token': TOKEN },
          timeout: 20,
        })
      } catch (_) {
        continue
      }
      if (res.statusCode !== 200) continue
      let j = {}
      try {
        j = res.json || {}
      } catch (_) {}
      const st = j.status || ''
      if (st !== 'concluido' && st !== 'erro') continue
      rec.set('status', 'coletando')
      $app.save(rec)
    }
  } catch (err) {
    console.error('[youtube_collect] erro: ' + err.message)
  }
})

// Coletor 2: 'coletando' → enfileira leitura do txt (wait|/coleta| também!)
cronAdd('youtube_collect2', '*/1 * * * *', () => {
  try {
    const TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
    const BASE = ($secrets.get('FINANCEIRO_BACKEND_URL') || '').replace(/\/$/, '')
    if (!TOKEN || !BASE) return
    let itens = []
    try {
      itens = $app.findRecordsByFilter(
        'youtube_transcripts',
        "status = 'coletando'",
        '-created',
        5,
        0,
      )
    } catch (_) {
      itens = []
    }
    for (let i = 0; i < itens.length; i++) {
      const rec = itens[i]
      const title = rec.getString('title') || ''
      if (title.indexOf('read:') === 0) continue
      const videoId = rec.getString('video_id')
      let res
      try {
        res = $http.send({
          url: BASE + '/backend/v1/vps/queue',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Bridge-Token': TOKEN },
          body: JSON.stringify({
            comando:
              'cat /tmp/yt_' +
              videoId +
              '.txt 2>/dev/null | head -c 200000; echo __END__; tail -2 /tmp/yt_' +
              videoId +
              '.log 2>/dev/null | tail -1',
          }),
          timeout: 25,
        })
      } catch (netErr) {
        continue
      }
      let j = {}
      try {
        j = res.json || {}
      } catch (_) {}
      if (!(res.statusCode === 200 && j.id)) continue
      rec.set('title', 'read:' + j.id + '|' + (title.split('|')[1] || ''))
      $app.save(rec)
    }
  } catch (err) {
    console.error('[youtube_collect2] erro: ' + err.message)
  }
})

// Coletor 3: 'coletando' → finaliza (lê j.resultado; trata wait/coleta)
cronAdd('youtube_collect3', '*/1 * * * *', () => {
  try {
    const TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
    const BASE = ($secrets.get('FINANCEIRO_BACKEND_URL') || '').replace(/\/$/, '')
    if (!TOKEN || !BASE) return
    let itens = []
    try {
      itens = $app.findRecordsByFilter(
        'youtube_transcripts',
        "status = 'coletando'",
        '-created',
        10,
        0,
      )
    } catch (_) {
      itens = []
    }
    for (let i = 0; i < itens.length; i++) {
      const rec = itens[i]
      const title = rec.getString('title') || ''
      const tituloReal = title.split('|')[1] || ''
      const isRead = title.indexOf('read:') === 0
      const isWait = title.indexOf('wait|') === 0
      const isRequeue = title.indexOf('coleta|') === 0

      if (isWait || isRequeue) {
        // devolve pro collect2 re-agendar a leitura (Whisper pode ter terminado)
        rec.set('title', 'coleta|' + tituloReal)
        $app.save(rec)
        continue
      }
      if (!isRead) continue

      const cmdId = title.slice(5).split('|')[0]
      let res
      try {
        res = $http.send({
          url: BASE + '/backend/v1/vps/result/' + cmdId,
          method: 'GET',
          headers: { 'X-Bridge-Token': TOKEN },
          timeout: 20,
        })
      } catch (_) {
        continue
      }
      if (res.statusCode !== 200) continue
      let j = {}
      try {
        j = res.json || {}
      } catch (_) {}
      const st = j.status || ''
      if (st !== 'concluido' && st !== 'erro') continue

      const stdout = String(j.resultado || '')
      const endIdx = stdout.indexOf('__END__')
      const txt = endIdx >= 0 ? stdout.slice(0, endIdx).trim() : ''
      const logTail = endIdx >= 0 ? stdout.slice(endIdx + 7).trim() : ''

      if (txt && txt.length > 20) {
        rec.set('transcript', txt)
        rec.set('status', 'concluido')
        rec.set('error', '')
        rec.set('title', tituloReal || rec.getString('title'))
        try {
          $app.save(rec)
        } catch (svErr) {
          // campo menor que o texto (migração ainda não aplicada): salva truncado
          rec.set('transcript', txt.slice(0, 4500) + '\n\n[... texto truncado ...]')
          $app.save(rec)
        }
      } else if (logTail.indexOf('TRANSCRIBE_OK') >= 0) {
        // txt vazio mas log diz OK: execução concorrente sobrescreveu o
        // arquivo. Reexecuta o pipeline (mp3 em cache → só re-transcreve)
        rec.set('status', 'pendente')
        rec.set('error', '')
        rec.set('title', tituloReal || rec.getString('title'))
        $app.save(rec)
        console.log('[youtube_collect3] txt clobbered, reexecutando ' + rec.getString('video_id'))
      } else if (logTail.indexOf('TRANSCRIBE_FAIL') >= 0) {
        // erro RETRY#n (auto-curável pelo kick até 3 tentativas); só vira ERRO_FINAL depois
        const prevRetry = parseInt(String(rec.getString('error') || '').split('RETRY#')[1], 10) || 0
        rec.set('status', 'erro')
        if (prevRetry >= 3) {
          rec.set(
            'error',
            'ERRO_FINAL|Transcrição vazia após 3 tentativas. Log: ' +
              (logTail || String(j.erro || '').slice(0, 200)),
          )
        } else {
          rec.set(
            'error',
            'RETRY#' +
              (prevRetry + 1) +
              '|Transcrição vazia. Log: ' +
              (logTail || String(j.erro || '').slice(0, 200)),
          )
        }
        if (tituloReal) rec.set('title', tituloReal)
        $app.save(rec)
      } else {
        // Whisper ainda processando — contador de espera (15 ciclos ~30min)
        const prevWait = parseInt(String(rec.getString('error') || '').split('WAIT#')[1], 10) || 0
        if (prevWait >= 40) {
          rec.set('status', 'erro')
          rec.set(
            'error',
            'ERRO_FINAL|Tempo excedido: o Whisper demorou mais de ~30 min. Clique em Tentar de novo.',
          )
          if (tituloReal) rec.set('title', tituloReal)
        } else {
          rec.set('error', 'WAIT#' + (prevWait + 1))
          rec.set('title', 'wait|' + tituloReal)
        }
        $app.save(rec)
      }
    }
  } catch (err) {
    console.error('[youtube_collect3] erro: ' + err.message)
  }
})
