// ============================================================
// LMS gamificado — BACKEND (contrato do LearningModule/lmsService)
// Endpoints:
//   GET  /backend/v1/lms/quiz/{lessonId}  → {items:[{index,question,options}]} (sem gabarito!)
//   POST /backend/v1/lms/submit-lesson    → corrige no servidor, progresso, pontos,
//                                          conquistas → {passed, score, acertos, total,
//                                          points_earned, total_points, conquistas[], resultado[]}
//   GET  /backend/v1/lms/ranking          → {ranking:[{user_id,name,role,points,lessons}]}
// Regra de cumprimento: quiz com >= 70% de acerto = lição CUMPRIDA.
// Pontos só creditam 1x por lição (re-take não empilha).
// JSVM: TODA a lógica inline nos callbacks (sem funções top-level).
// ============================================================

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

      // progresso (upsert por user+lesson — índice único)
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

      // conquistas — labels em string[] (frontend espera conquistas.join)
      const conquistas = []
      if (passed) {
        let a1 = null
        try {
          const ex1 = $app.findRecordsByFilter(
            'lms_achievements',
            'user = "' + auth.id + '" && type = "primeira_licao"',
            '',
            1,
            0,
          )
          if (!ex1 || ex1.length === 0) {
            const colAch = $app.findCollectionByNameOrId('lms_achievements')
            const recA = new Record(colAch)
            recA.set('user', auth.id)
            recA.set('type', 'primeira_licao')
            recA.set('label', 'Primeira lição concluída')
            recA.set('emoji', '🎯')
            recA.set('points_bonus', 50)
            $app.save(recA)
            a1 = recA
          }
        } catch (_) {}
        if (a1) conquistas.push('🎯 Primeira lição concluída (+50)')

        if (percent === 100 && total >= 3) {
          let a2 = null
          try {
            const ex2 = $app.findRecordsByFilter(
              'lms_achievements',
              'user = "' + auth.id + '" && type = "nota_maxima" && track = "' + trackId + '"',
              '',
              1,
              0,
            )
            if (!ex2 || ex2.length === 0) {
              const colAch2 = $app.findCollectionByNameOrId('lms_achievements')
              const recA2 = new Record(colAch2)
              recA2.set('user', auth.id)
              recA2.set('track', trackId)
              recA2.set('type', 'nota_maxima')
              recA2.set('label', 'Nota máxima no quiz')
              recA2.set('emoji', '💯')
              recA2.set('points_bonus', 25)
              $app.save(recA2)
              a2 = recA2
            }
          } catch (_) {}
          if (a2) conquistas.push('💯 Nota máxima no quiz (+25)')
        }

        // trilha concluída: todas as lições ativas cumpridas por este usuário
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
            let a3 = null
            try {
              const ex3 = $app.findRecordsByFilter(
                'lms_achievements',
                'user = "' +
                  auth.id +
                  '" && type = "trilha_concluida" && track = "' +
                  trackId +
                  '"',
                '',
                1,
                0,
              )
              if (!ex3 || ex3.length === 0) {
                const colAch3 = $app.findCollectionByNameOrId('lms_achievements')
                const recA3 = new Record(colAch3)
                recA3.set('user', auth.id)
                recA3.set('track', trackId)
                recA3.set('type', 'trilha_concluida')
                recA3.set('label', 'Trilha concluída')
                recA3.set('emoji', '🏆')
                recA3.set('points_bonus', 100)
                $app.save(recA3)
                a3 = recA3
              }
            } catch (_) {}
            if (a3) conquistas.push('🏆 Trilha concluída (+100)')
          }
        } catch (_) {}

        // imparavel: 7 lições concluídas no total
        try {
          const allDone = $app.findRecordsByFilter(
            'lms_progress',
            'user = "' + auth.id + '" && status = "concluida"',
            '',
            50,
            0,
          )
          if (allDone.length >= 7) {
            let a4 = null
            try {
              const ex4 = $app.findRecordsByFilter(
                'lms_achievements',
                'user = "' + auth.id + '" && type = "imparavel_7"',
                '',
                1,
                0,
              )
              if (!ex4 || ex4.length === 0) {
                const colAch4 = $app.findCollectionByNameOrId('lms_achievements')
                const recA4 = new Record(colAch4)
                recA4.set('user', auth.id)
                recA4.set('type', 'imparavel_7')
                recA4.set('label', 'Imparável — 7 lições')
                recA4.set('emoji', '🔥')
                recA4.set('points_bonus', 75)
                $app.save(recA4)
                a4 = recA4
              }
            } catch (_) {}
            if (a4) conquistas.push('🔥 Imparável — 7 lições (+75)')
          }
        } catch (_) {}
      }

      // total de pontos (progresso + bônus)
      let totalPts = 0
      try {
        const ps = $app.findRecordsByFilter('lms_progress', 'user = "' + auth.id + '"', '', 500, 0)
        for (let i = 0; i < ps.length; i++) totalPts += ps[i].getInt('points_earned') || 0
      } catch (_) {}
      try {
        const as = $app.findRecordsByFilter(
          'lms_achievements',
          'user = "' + auth.id + '"',
          '',
          200,
          0,
        )
        for (let i = 0; i < as.length; i++) totalPts += as[i].getInt('points_bonus') || 0
      } catch (_) {}

      return e.json(200, {
        ok: true,
        passed: passed,
        score: percent,
        acertos: acertos,
        total: total,
        points_earned: pontosEfetivos,
        total_points: totalPts,
        conquistas: conquistas,
        resultado: resultado,
      })
    } catch (err) {
      return e.json(500, { ok: false, error: (err && err.message) || 'Erro ao corrigir o quiz.' })
    }
  },
  $apis.requireAuth(),
)

// RANKING geral (Bronze/Prata/Ouro)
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
