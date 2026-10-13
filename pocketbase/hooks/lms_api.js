// ============================================================
// LMS gamificado — endpoints nativos (INFLOW 54517)
// REGRA JSVM (aprendida): helpers NÃO podem ficar no topo —
// todo o código vai INLINE dentro de cada callback.
// POST /backend/v1/lms/submit-lesson  {lesson_id, answers: [0,2,...]}
//   → corrige o quiz NO BACKEND (à prova de trapaça); acerto >= 70%
//     conclui a lição, dá pontos e concede conquistas
// GET  /backend/v1/lms/quiz/{lessonId} → perguntas do quiz (SEM gabarito)
// GET  /backend/v1/lms/ranking → placar geral (top 20)
// ============================================================

routerAdd(
  'POST',
  '/backend/v1/lms/submit-lesson',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) return e.unauthorizedError('Autenticação necessária.')
      const body = e.requestInfo().body || {}
      const lessonId = String(body.lesson_id || '')
      const answers = Array.isArray(body.answers) ? body.answers : []
      if (!lessonId) return e.badRequestError('lesson_id obrigatório.')

      let lesson
      try {
        lesson = $app.findRecordById('lms_lessons', lessonId)
      } catch (_) {
        return e.notFoundError('Lição não encontrada.')
      }
      if (lesson.getString('status') !== 'ativa') return e.badRequestError('Lição inativa.')
      const trackId = lesson.getString('track')
      let trackTitle = ''
      try {
        trackTitle = $app.findRecordById('lms_tracks', trackId).getString('title')
      } catch (_) {}

      const qs = $app.findRecordsByFilter(
        'lms_quizzes',
        'lesson = "' + lessonId + '"',
        'created',
        50,
        0,
      )
      if (!qs.length) return e.badRequestError('Lição sem quiz cadastrado.')

      // correção no backend — o gabarito nunca vai pro frontend
      let acertos = 0
      const resultado = []
      for (let i = 0; i < qs.length; i++) {
        const q = qs[i]
        let opts = []
        try {
          opts = q.getStringSlice('options')
        } catch (_) {
          try {
            opts = JSON.parse(q.getString('options') || '[]')
          } catch (_2) {
            opts = []
          }
        }
        const gi = q.getInt('correct_index')
        const ua = Number(answers[i])
        const ok = ua === gi && ua >= 0
        if (ok) acertos++
        resultado.push({
          question: q.getString('question'),
          user_answer: ua >= 0 && ua < opts.length ? opts[ua] : '(sem resposta)',
          correct: ok,
          correct_answer: opts[gi] || '',
          explanation: q.getString('explanation'),
        })
      }
      const total = qs.length
      const score = Math.round((acertos / total) * 100)
      const passed = score >= 70

      // progresso (upsert por user+lesson)
      let rec = null
      try {
        const recs = $app.findRecordsByFilter(
          'lms_progress',
          'user = "' + auth.id + '" && lesson = "' + lessonId + '"',
          '-created',
          1,
          0,
        )
        if (recs.length) rec = recs[0]
      } catch (_) {}
      const col = $app.findCollectionByNameOrId('lms_progress')
      if (!rec) rec = new Record(col)
      const prevAttempts = rec.getInt('attempts') || 0
      const alreadyPassed = rec.getString('status') === 'concluida'
      const prevPoints = rec.getInt('points_earned') || 0
      rec.set('user', auth.id)
      rec.set('lesson', lessonId)
      rec.set('track', trackId)
      rec.set('status', passed ? 'concluida' : 'reprovada')
      rec.set('quiz_score', score)
      rec.set('quiz_total', total)
      rec.set('attempts', prevAttempts + 1)
      // pontos só entram na 1ª aprovação (sem farmar repetindo)
      rec.set('points_earned', passed && !alreadyPassed ? lesson.getInt('points') : prevPoints)
      $app.save(rec)

      // conquistas — inline (JSVM: sem helpers externos)
      const conquistas = []
      if (passed) {
        try {
          const achCol = $app.findCollectionByNameOrId('lms_achievements')
          // 🥇 primeira lição
          if (
            $app.countRecords(
              'lms_achievements',
              'user = "' + auth.id + '" && type = "primeira_licao"',
            ) === 0
          ) {
            const r1 = new Record(achCol)
            r1.set('user', auth.id)
            r1.set('type', 'primeira_licao')
            r1.set('label', 'Primeira Lição Concluída')
            r1.set('emoji', '🥇')
            r1.set('points_bonus', 25)
            $app.save(r1)
            conquistas.push('🥇 Primeira Lição Concluída (+25 pts bônus)')
          }
          // 🎯 nota máxima
          if (
            score === 100 &&
            $app.countRecords(
              'lms_achievements',
              'user = "' + auth.id + '" && type = "nota_maxima"',
            ) === 0
          ) {
            const r2 = new Record(achCol)
            r2.set('user', auth.id)
            r2.set('type', 'nota_maxima')
            r2.set('label', 'Nota Máxima — 100% no Quiz')
            r2.set('emoji', '🎯')
            r2.set('points_bonus', 30)
            $app.save(r2)
            conquistas.push('🎯 Nota Máxima — 100% no Quiz (+30 pts bônus)')
          }
          // 🔥 imparável (7 lições)
          const nConc = $app.countRecords(
            'lms_progress',
            'user = "' + auth.id + '" && status = "concluida"',
          )
          if (
            nConc >= 7 &&
            $app.countRecords(
              'lms_achievements',
              'user = "' + auth.id + '" && type = "imparavel_7"',
            ) === 0
          ) {
            const r3 = new Record(achCol)
            r3.set('user', auth.id)
            r3.set('type', 'imparavel_7')
            r3.set('label', 'Imparável — 7 lições concluídas')
            r3.set('emoji', '🔥')
            r3.set('points_bonus', 50)
            $app.save(r3)
            conquistas.push('🔥 Imparável — 7 lições concluídas (+50 pts bônus)')
          }
          // 🏆 trilha concluída (todas as lições ativas feitas)
          if (trackId) {
            const lessons = $app.findRecordsByFilter(
              'lms_lessons',
              'track = "' + trackId + '" && status = "ativa"',
              'order',
              100,
              0,
            )
            let allDone = lessons.length > 0
            for (let li = 0; li < lessons.length; li++) {
              const n = $app.countRecords(
                'lms_progress',
                'user = "' +
                  auth.id +
                  '" && lesson = "' +
                  lessons[li].id +
                  '" && status = "concluida"',
              )
              if (n === 0) {
                allDone = false
                break
              }
            }
            if (
              allDone &&
              $app.countRecords(
                'lms_achievements',
                'user = "' +
                  auth.id +
                  '" && type = "trilha_concluida" && track = "' +
                  trackId +
                  '"',
              ) === 0
            ) {
              const r4 = new Record(achCol)
              r4.set('user', auth.id)
              r4.set('track', trackId)
              r4.set('type', 'trilha_concluida')
              r4.set('label', 'Trilha Concluída: ' + (trackTitle || ''))
              r4.set('emoji', '🏆')
              r4.set('points_bonus', 100)
              $app.save(r4)
              conquistas.push('🏆 ' + (trackTitle || 'Trilha') + ' concluída (+100 pts bônus)')
            }
          }
        } catch (_) {}
      }

      return e.json(200, {
        ok: true,
        passed,
        score,
        acertos,
        total,
        points_earned: passed && !alreadyPassed ? lesson.getInt('points') : 0,
        conquistas,
        resultado,
      })
    } catch (err) {
      return e.json(500, { ok: false, error: err.message || 'Erro ao validar lição.' })
    }
  },
  $apis.requireAuth(),
)

// perguntas do quiz SEM gabarito (o frontend só vê opções)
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
      const out = []
      for (let i = 0; i < qs.length; i++) {
        let opts = []
        try {
          opts = qs[i].getStringSlice('options')
        } catch (_) {
          try {
            opts = JSON.parse(qs[i].getString('options') || '[]')
          } catch (_2) {
            opts = []
          }
        }
        out.push({
          index: i,
          question: qs[i].getString('question'),
          options: opts,
        })
      }
      return e.json(200, { ok: true, items: out })
    } catch (err) {
      return e.json(500, { ok: false, error: err.message || 'Erro ao carregar quiz.' })
    }
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/lms/ranking',
  (e) => {
    try {
      if (!e.auth) return e.unauthorizedError('Autenticação necessária.')
      const progs = $app.findRecordsByFilter('lms_progress', 'status = "concluida"', '', 500, 0)
      const pts = {}
      const concluidas = {}
      for (let i = 0; i < progs.length; i++) {
        const u = progs[i].getString('user')
        pts[u] = (pts[u] || 0) + (progs[i].getInt('points_earned') || 0)
        concluidas[u] = (concluidas[u] || 0) + 1
      }
      const achs = $app.findRecordsByFilter('lms_achievements', '', '', 500, 0)
      for (let i = 0; i < achs.length; i++) {
        const u = achs[i].getString('user')
        pts[u] = (pts[u] || 0) + (achs[i].getInt('points_bonus') || 0)
      }
      const users = $app.findRecordsByFilter('users', '', '', 200, 0)
      const names = {}
      const roles = {}
      for (let i = 0; i < users.length; i++) {
        names[users[i].id] = users[i].getString('name')
        roles[users[i].id] = users[i].getString('role')
      }
      const rows = []
      for (const uid in pts) {
        rows.push({
          user_id: uid,
          name: names[uid] || uid,
          role: roles[uid] || '',
          points: pts[uid],
          lessons: concluidas[uid] || 0,
        })
      }
      rows.sort(function (a, b) {
        return b.points - a.points
      })
      return e.json(200, { ok: true, ranking: rows.slice(0, 20) })
    } catch (err) {
      return e.json(500, { ok: false, error: err.message || 'Erro no ranking.' })
    }
  },
  $apis.requireAuth(),
)
