// ============================================================
// WORKER da ponte (INFLOW): quando youtube_transcripts ganha
// registro novo 'pendente', enfileira comando na VPS (ponte do
// Skip 56661) com yt-dlp (cookies+deno) + Whisper, e guarda o
// id do comando para o coletor buscar o resultado depois.
// Coletor: cron a cada 20s procura registros 'transcrevendo'
// cujo comando já terminou, lê o resultado na fila do 56661 e
// atualiza o registro (transcript / erro).
// Tudo inline (regra JSVM). Sem $ai — só HTTP.
// ============================================================

onRecordAfterCreateSuccess('youtube_transcripts', (e) => {
  try {
    const rec = e.record
    if (rec.getString('status') !== 'pendente') return
    const videoId = rec.getString('video_id')
    if (!videoId) return

    const TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
    const BASE = ($secrets.get('FINANCEIRO_BACKEND_URL') || '').replace(/\/$/, '')
    if (!TOKEN || !BASE) {
      rec.set('status', 'erro')
      rec.set('error', 'Ponte não configurada (BRIDGE_TOKEN/FINANCEIRO_BACKEND_URL).')
      $app.save(rec)
      return
    }

    const cmd =
      'nohup sh -c \'yt-dlp --cookies /root/yt_cookies.txt --extractor-args "youtube:player_client=web_embedded,default" -f bestaudio -x --audio-format mp3 -o /tmp/yt_' +
      videoId +
      '.mp3 --force-overwrites "https://www.youtube.com/watch?v=' +
      videoId +
      '" > /tmp/yt_' +
      videoId +
      '.log 2>&1; if [ -f /tmp/yt_' +
      videoId +
      '.mp3 ]; then curl -s -m 300 http://127.0.0.1:9000/asr -F "audio_file=@/tmp/yt_' +
      videoId +
      '.mp3" -F task=transcribe -F language=pt > /tmp/yt_' +
      videoId +
      '.txt 2>/dev/null; echo TRANSCRIBE_OK >> /tmp/yt_' +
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
      rec.set('status', 'erro')
      rec.set('error', 'Falha ao falar com a ponte: ' + (netErr.message || 'rede'))
      $app.save(rec)
      return
    }

    let j = {}
    try {
      j = res.json || {}
    } catch (_) {}
    if (res.statusCode >= 200 && res.statusCode < 300 && j.id) {
      rec.set('status', 'transcrevendo')
      rec.set('error', '')
      rec.set('title', 'cmd:' + j.id)
      $app.save(rec)
    } else {
      rec.set('status', 'erro')
      rec.set(
        'error',
        'Ponte recusou o comando (' + res.statusCode + '): ' + String(j.erro || '').slice(0, 300),
      )
      $app.save(rec)
    }
  } catch (err) {
    console.log('[youtube_worker] erro:', err.message)
  }
})

cronAdd('youtube_collect', '*/20 * * * * *', () => {
  try {
    const TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
    const BASE = ($secrets.get('FINANCEIRO_BACKEND_URL') || '').replace(/\/$/, '')
    if (!TOKEN || !BASE) return

    let pendentes = []
    try {
      pendentes = $app.findRecordsByFilter(
        'youtube_transcripts',
        "status = 'transcrevendo'",
        '-created',
        5,
        0,
      )
    } catch (_) {
      pendentes = []
    }
    if (!pendentes.length) return

    for (let i = 0; i < pendentes.length; i++) {
      const rec = pendentes[i]
      const title = rec.getString('title') || ''
      if (title.indexOf('cmd:') !== 0) continue
      const cmdId = title.slice(4)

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

      // comando terminou na VPS — buscar o texto transcrito
      let txt = ''
      let errOut = String(j.stderr || '').slice(0, 500)

      // o comando de transcrição salva o texto em /tmp/yt_<id>.txt na VPS.
      // Coletar via comando de leitura enfileirado é assíncrono; para simplificar,
      // usamos um segundo comando síncrono curto? A ponte é assíncrona. Então:
      // marcamos como 'coletando' e um próximo ciclo lê o arquivo via fila.
      rec.set('status', 'coletando')
      rec.set('error', errOut)
      $app.save(rec)
    }
  } catch (err) {
    console.log('[youtube_collect] erro:', err.message)
  }
})

cronAdd('youtube_collect2', '*/20 * * * * *', () => {
  try {
    const TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
    const BASE = ($secrets.get('FINANCEIRO_BACKEND_URL') || '').replace(/\/$/, '')
    if (!TOKEN || !BASE) return

    let coletando = []
    try {
      coletando = $app.findRecordsByFilter(
        'youtube_transcripts',
        "status = 'coletando'",
        '-created',
        5,
        0,
      )
    } catch (_) {
      coletando = []
    }
    if (!coletando.length) return

    for (let i = 0; i < coletando.length; i++) {
      const rec = coletando[i]
      const videoId = rec.getString('video_id')

      // enfileira leitura do arquivo transcrito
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

      rec.set('title', 'read:' + j.id)
      $app.save(rec)
    }
  } catch (err) {
    console.log('[youtube_collect2] erro:', err.message)
  }
})

cronAdd('youtube_collect3', '*/20 * * * * *', () => {
  try {
    const TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
    const BASE = ($secrets.get('FINANCEIRO_BACKEND_URL') || '').replace(/\/$/, '')
    if (!TOKEN || !BASE) return

    let lendo = []
    try {
      lendo = $app.findRecordsByFilter(
        'youtube_transcripts',
        "status = 'coletando'",
        '-created',
        10,
        0,
      )
    } catch (_) {
      lendo = []
    }
    if (!lendo.length) return

    for (let i = 0; i < lendo.length; i++) {
      const rec = lendo[i]
      const title = rec.getString('title') || ''
      if (title.indexOf('read:') !== 0) continue
      const cmdId = title.slice(5)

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

      const stdout = String(j.stdout || '')
      const endIdx = stdout.indexOf('__END__')
      const txt = endIdx >= 0 ? stdout.slice(0, endIdx).trim() : ''
      const logTail = endIdx >= 0 ? stdout.slice(endIdx + 7).trim() : ''

      if (txt && txt.length > 20) {
        rec.set('transcript', txt)
        rec.set('status', 'concluido')
        rec.set('error', '')
      } else {
        rec.set('status', 'erro')
        rec.set(
          'error',
          'Transcrição vazia. Log: ' + (logTail || String(j.stderr || '').slice(0, 300)),
        )
      }
      $app.save(rec)
    }
  } catch (err) {
    console.log('[youtube_collect3] erro:', err.message)
  }
})
