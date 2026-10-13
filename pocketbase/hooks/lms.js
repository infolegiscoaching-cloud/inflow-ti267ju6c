// ============================================================
// LMS gamificado — BACKEND (contrato do LearningModule/lmsService)
// Endpoints:
//   GET  /backend/v1/lms/quiz/{lessonId}  → {items:[{index,question,options}]} (sem gabarito!)
//   POST /backend/v1/lms/submit-lesson    → corrige no servidor, progresso, pontos,
//                                          conquistas → QuizResult {passed, score, acertos,
//                                          total, points_earned, conquistas[], resultado[]}
//   GET  /backend/v1/lms/ranking          → {ranking:[{user_id,name,role,points,lessons}]}
// Regra de cumprimento: quiz com >= 70% de acerto = lição CUMPRIDA.
// Pontos só creditam 1x por lição (re-take não empilha).
// ============================================================

function sumPoints(userId) {
  let total = 0
  try {
    const ps = $app.findRecordsByFilter('lms_progress', 'user = "' + userId + '"', '', 500, 0)
    for (let i = 0; i < ps.length; i++) total += ps[i].getInt('points_earned') || 0
  } catch (_) {}
  try {
    const as = $app.findRecordsByFilter('lms_achievements', 'user = "' + userId + '"', '', 200, 0)
    for (let i = 0; i < as.length; i++) total += as[i].getInt('points_bonus') || 0
  } catch (_) {}
  return total
}

function grantAchievement(userId, trackId, type, label, emoji, bonus) {
  try {
    let f = 'user = "' + userId + '" && type = "' + type + '"'
    if (trackId) f += ' && track = "' + trackId + '"'
    const ex = $app.findRecordsByFilter('lms_achievements', f, '', 1, 0)
    if (ex && ex.length > 0) return null
    const col = $app.findCollectionByNameOrId('lms_achievements')
    const rec = new Record(col)
    rec.set('user', userId)
    if (trackId) rec.set('track', trackId)
    rec.set('type', type)
    rec.set('label', label)
    rec.set('emoji', emoji)
    rec.set('points_bonus', bonus)
    $app.save(rec)
    return rec
  } catch (_) {
    return null
  }
}

// GET quiz sem gabarito (anti-trapaça)
routerAdd(
  'GET',
  '/backend/v1/lms/quiz/{lessonId}',
  (e) => {
    try {
      if (!e.auth) return e.unauthorizedError('Autenticação necessária.')
      const lessonId = e.request.pathValue('lessonId')
      const qs = $app.findRecordsByFilter(
        'lms_quizzes',
        'lesson = "' + lessonId + '"',
        'created',
        50,
        0,
      )
      const items = []
      for (let i = 0; i < qs.length; i++) {
        items.push({
          index: i,
          question: qs[i].getString('question'),
          options: qs[i].getStringSlice('options'),
        })
      }
      return e.json(200, { ok: true, items: items })
    } catch (err) {
      return e.json(500, { ok: false, error: (err && err.message) || 'Erro no quiz.' })
    }
  },
  $apis.requireAuth(),
)

// SUBMETER: correção no servidor
routerAdd(
  'POST',
  '/backend/v1/lms/submit-lesson',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) return e.unauthorizedError('Autenticação necessária.')
      const body = e.requestInfo().body || {}
      const lessonId = String(body.lesson_id || '')
      const answers = body.answers || []
      if (!lessonId) return e.badRequestError('lesson_id obrigatório.')
      let lesson
      try {
        lesson = $app.findRecordById('lms_lessons', lessonId)
      } catch (_) {
        return e.notFoundError('Lição não encontrada.')
      }
      const trackId = lesson.getString('track')
      const qs = $app.findRecordsByFilter(
        'lms_quizzes',
        'lesson = "' + lessonId + '"',
        'created',
        50,
        0,
      )
      if (!qs.length) return e.badRequestError('Esta lição não tem quiz cadastrado.')

      let acertos = 0
      const resultado = []
      for (let i = 0; i < qs.length; i++) {
        let given = -1
        if (typeof answers[i] === 'number') given = answers[i]
        else given = parseInt(String(answers[i] || ''), 10)
        const correctIdx = qs[i].getInt('correct_index')
        const opts = qs[i].getStringSlice('options')
        const correctAnswer = correctIdx >= 0 && correctIdx < opts.length ? opts[correctIdx] : ''
        const userAnswer = given >= 0 && given < opts.length ? opts[given] : ''
        const ok = given === correctIdx
        if (ok) acertos++
        resultado.push({
          question: qs[i].getString('question'),
          user_answer: userAnswer,
          correct: ok,
          correct_answer: correctAnswer,
          explanation: qs[i].getString('explanation'),
        })
      }
      const total = qs.length
      const percent = Math.round((acertos / total) * 100)
      const passed = percent >= 70
      const lessonPoints = lesson.getInt('points') || 0

      // progresso (upsert por user+lesson)
      const col = $app.findCollectionByNameOrId('lms_progress')
      let prog = null
      try {
        const ex = $app.findRecordsByFilter(
          'lms_progress',
          'user = "' + auth.id + '" && lesson = "' + lessonId + '"',
          '',
          1,
          0,
        )
        if (ex && ex.length > 0) prog = ex[0]
      } catch (_) {}
      if (!prog) prog = new Record(col)
      prog.set('user', auth.id)
      prog.set('lesson', lessonId)
      prog.set('track', trackId)
      prog.set('quiz_score', acertos)
      prog.set('quiz_total', total)
      const prevAttempts = prog.getInt('attempts') || 0
      prog.set('attempts', prevAttempts + 1)
      let pontosEfetivos = 0
      if (passed) {
        prog.set('status', 'concluida')
        const already = prog.getInt('points_earned') || 0
        pontosEfetivos = already > 0 ? already : lessonPoints
        prog.set('points_earned', pontosEfetivos)
      } else {
        prog.set('status', 'reprovada')
        prog.set('points_earned', 0)
      }
      $app.save(prog)

      // conquistas (labels em string[], como o frontend espera)
      const conquistas = []
      if (passed) {
        const a1 = grantAchievement(
          auth.id,
          '',
          'primeira_licao',
          'Primeira lição concluída',
          '🎯',
          50,
        )
        if (a1) conquistas.push('🎯 Primeira lição concluída (+50)')
        if (percent === 100 && total >= 3) {
          const a2 = grantAchievement(
            auth.id,
            trackId,
            'nota_maxima',
            'Nota máxima no quiz',
            '💯',
            25,
          )
          if (a2) conquistas.push('💯 Nota máxima no quiz (+25)')
        }
        try {
          const ls = $app.findRecordsByFilter(
            'lms_lessons',
            'track = "' + trackId + '" && status = "ativa"',
            '',
            100,
            0,
          )
          let done = 0
          for (let k = 0; k < ls.length; k++) {
            const pr = $app.findRecordsByFilter(
              'lms_progress',
              'user = "' + auth.id + '" && lesson = "' + ls[k].id + '" && status = "concluida"',
              '',
              1,
              0,
            )
            if (pr && pr.length > 0) done++
          }
          if (ls.length > 0 && done >= ls.length) {
            const a3 = grantAchievement(
              auth.id,
              trackId,
              'trilha_concluida',
              'Trilha concluída',
              '🏆',
              100,
            )
            if (a3) conquistas.push('🏆 Trilha concluída (+100)')
          }
        } catch (_) {}
        try {
          const allDone = $app.findRecordsByFilter(
            'lms_progress',
            'user = "' + auth.id + '" && status = "concluida"',
            '',
            50,
            0,
          )
          if (allDone.length >= 7) {
            const a4 = grantAchievement(
              auth.id,
              '',
              'imparavel_7',
              'Imparável — 7 lições',
              '🔥',
              75,
            )
            if (a4) conquistas.push('🔥 Imparável — 7 lições (+75)')
          }
        } catch (_) {}
      }

      return e.json(200, {
        ok: true,
        passed: passed,
        score: percent,
        acertos: acertos,
        total: total,
        points_earned: pontosEfetivos,
        total_points: sumPoints(auth.id),
        conquistas: conquistas,
        resultado: resultado,
      })
    } catch (err) {
      return e.json(500, { ok: false, error: (err && err.message) || 'Erro ao corrigir o quiz.' })
    }
  },
  $apis.requireAuth(),
)

// RANKING geral ( Bronze/Prata/Ouro calculado aqui também — extra )
routerAdd(
  'GET',
  '/backend/v1/lms/ranking',
  (e) => {
    try {
      if (!e.auth) return e.unauthorizedError('Autenticação necessária.')
      const ps = $app.findRecordsByFilter('lms_progress', '', '', 2000, 0)
      const byUser = {}
      for (let i = 0; i < ps.length; i++) {
        const uid = ps[i].getString('user')
        if (!byUser[uid]) byUser[uid] = { points: 0, lessons: 0 }
        byUser[uid].points += ps[i].getInt('points_earned') || 0
        if (ps[i].getString('status') === 'concluida') byUser[uid].lessons++
      }
      // bônus de conquistas entram no placar
      try {
        const as = $app.findRecordsByFilter('lms_achievements', '', '', 2000, 0)
        for (let i = 0; i < as.length; i++) {
          const uid = as[i].getString('user')
          if (!byUser[uid]) byUser[uid] = { points: 0, lessons: 0 }
          byUser[uid].points += as[i].getInt('points_bonus') || 0
        }
      } catch (_) {}
      const rows = []
      for (const uid in byUser) {
        let name = 'Colaborador'
        let role = 'operador'
        try {
          const u = $app.findRecordById('users', uid)
          name = u.getString('name')
          role = u.getString('role')
        } catch (_) {}
        rows.push({
          user_id: uid,
          name: name,
          role: role,
          points: byUser[uid].points,
          lessons: byUser[uid].lessons,
        })
      }
      rows.sort(function (a, b) {
        return b.points - a.points
      })
      for (let i = 0; i < rows.length; i++) {
        rows[i].position = i + 1
        const p = rows[i].points
        rows[i].level = p >= 250 ? 'Ouro' : p >= 100 ? 'Prata' : 'Bronze'
      }
      return e.json(200, { ok: true, ranking: rows.slice(0, 20) })
    } catch (err) {
      return e.json(500, { ok: false, error: (err && err.message) || 'Erro no ranking.' })
    }
  },
  $apis.requireAuth(),
)
