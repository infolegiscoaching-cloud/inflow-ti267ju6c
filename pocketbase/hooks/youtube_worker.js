// ============================================================
// WORKER da ponte (INFLOW) — v5:
// kick (cron 1min): pega 'pendente' + 'erro' (auto-cura 1x,
// marcada com ERRO_FINAL pra não loopar). Título via oEmbed.
// Comando VPS: WARP (socks5 127.0.0.1:1080) no yt-dlp; pula
// download se txt já existe; Whisper só se txt vazio (timeout
// 1800s p/ vídeos longos); TRANSCRIBE_OK só com txt real.
// collect3: lê j.resultado (API da ponte), não j.stdout.
// Tudo inline (regra JSVM).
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
    // auto-cura: erros sem marca ERRO_FINAL ganham 1 nova chance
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

    if (!alvos.length) return

    for (let i = 0; i < alvos.length; i++) {
      const rec = alvos[i]
      const videoId = rec.getString('video_id')
      if (!videoId) continue

      // preserva título real (pode estar no formato cmd:|titulo)
      let tituloReal = rec.getString('title') || ''
      if (tituloReal.indexOf('cmd:') === 0 || tituloReal.indexOf('read:') === 0) {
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

      // Comando VPS (WARP + cache + whisper longo):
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
        '.log 2>&1; fi; fi; if [ -f /tmp/yt_' +
        videoId +
        '.mp3 ] && [ ! -s /tmp/yt_' +
        videoId +
        '.txt ]; then curl -s -m 1800 http://127.0.0.1:9000/asr -F "audio_file=@/tmp/yt_' +
        videoId +
        '.mp3" -F task=transcribe -F language=pt > /tmp/yt_' +
        videoId +
        '.txt 2>/dev/null; fi; fi; if [ -s /tmp/yt_' +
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
        rec.set('error', '')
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

// Coletor 2: 'coletando' → enfileira leitura do txt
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
      if (title.indexOf('read:') === 0 || title.indexOf('wait|') === 0) continue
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

// Coletor 3: 'coletando' com read:<id> → finaliza (lê j.resultado!)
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
      if (title.indexOf('read:') !== 0) continue
      const cmdId = title.slice(5).split('|')[0]
      const tituloReal = title.split('|')[1] || ''
      const isWait = title.indexOf('wait|') === 0
      // 'wait|<titulo>' não tem id de leitura — re-agendar leitura
      const readId = isWait ? '' : cmdId
      // 'wait|<titulo>' = aguardando Whisper; volta pro fluxo de leitura
      if (isWait) {
        // volta pra 'coletando' sem prefixo read: → collect2 re-agenda a leitura
        rec.set('title', 'coleta|' + tituloReal)
        $app.save(rec)
        continue
      }
      let res
      try {
        res = $http.send({
          url: BASE + '/backend/v1/vps/result/' + readId,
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

      // A ponte retorna o campo 'resultado' (não stdout)
      const stdout = String(j.resultado || '')
      const endIdx = stdout.indexOf('__END__')
      const txt = endIdx >= 0 ? stdout.slice(0, endIdx).trim() : ''
      const logTail = endIdx >= 0 ? stdout.slice(endIdx + 7).trim() : ''

      if (txt && txt.length > 20) {
        rec.set('transcript', txt)
        rec.set('status', 'concluido')
        rec.set('error', '')
        rec.set('title', tituloReal || rec.getString('title'))
      } else if (logTail.indexOf('TRANSCRIBE_FAIL') >= 0) {
        rec.set('status', 'erro')
        rec.set(
          'error',
          'ERRO_FINAL|Transcrição vazia. Log: ' + (logTail || String(j.erro || '').slice(0, 200)),
        )
        if (tituloReal) rec.set('title', tituloReal)
        $app.save(rec)
      } else {
        // Whisper ainda processando na VPS (vídeos longos demoram) —
        // mantém 'coletando' e volta a ler no próximo ciclo
        rec.set('title', 'wait|' + (tituloReal || ''))
        $app.save(rec)
      }
    }
  } catch (err) {
    console.error('[youtube_collect3] erro: ' + err.message)
  }
})
