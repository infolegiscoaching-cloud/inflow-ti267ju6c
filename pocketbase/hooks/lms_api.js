// ============================================================
// LMS gamificado — endpoints nativos (INFLOW 54517)
// POST /backend/v1/lms/submit-lesson  {lesson_id, answers: [0,2,...]}
//   → corrige o quiz NO BACKEND (à prova de trapaça); acerto >= 70%
//     conclui a lição, dá pontos e concede conquistas
// GET  /backend/v1/lms/quiz/{lessonId} → perguntas do quiz (SEM gabarito)
// GET  /backend/v1/lms/ranking → placar geral (top 20)
// ============================================================

const LMS_PASS_SCORE = 70

function lmsGrant(app, userId, trackId, type, label, emoji, bonus, granted) {
  let f = 'user = "' + userId + '" && type = "' + type + '"'
  if (trackId) f = f + ' && track = "' + trackId + '"'
  let exists = false
  try {
    exists = app.countRecords('lms_achievements', f) > 0
  } catch (_) {
    exists = false
  }
  if (exists) return
  const col = app.findCollectionByNameOrId('lms_achievements')
  const r = new Record(col)
  r.set('user', userId)
  if (trackId) r.set('track', trackId)
  r.set('type', type)
  r.set('label', label)
  r.set('emoji', emoji)
  r.set('points_bonus', bonus)
  app.save(r)
  granted.push(emoji + ' ' + label + ' (+' + bonus + ' pts bônus)')
}

function lmsAwardAchievements(app, userId, trackId, trackTitle, score, passed) {
  const granted = []
  try {
    lmsGrant(app, userId, '', 'primeira_licao', 'Primeira Lição Concluída', '🥇', 25, granted)
    if (passed && score === 100) {
      lmsGrant(app, userId, '', 'nota_maxima', 'Nota Máxima — 100% no Quiz', '🎯', 30, granted)
    }
    if (passed && trackId) {
      // trilha concluída: TODAS as lições ativas da trilha estão concluídas
      const lessons = app.findRecordsByFilter(
        'lms_lessons',
        'track = "' + trackId + '" && status = "ativa"',
        'order',
        100,
        0,
      )
      let allDone = lessons.length > 0
      for (let i = 0; i < lessons.length; i++) {
        const n = app.countRecords(
          'lms_progress',
          'user = "' + userId + '" && lesson = "' + lessons[i].id + '" && status = "concluida"',
        )
        if (n === 0) {
          allDone = false
          break
        }
      }
      if (allDone) {
        lmsGrant(
          app,
          userId,
          trackId,
          'trilha_concluida',
          'Trilha Concluída: ' + (trackTitle || ''),
          '🏆',
          100,
          granted,
        )
      }
    }
    if (passed) {
      const nConc = app.countRecords(
        'lms_progress',
        'user = "' + userId + '" && status = "concluida"',
      )
      if (nConc >= 7) {
        lmsGrant(
          app,
          userId,
          '',
          'imparavel_7',
          'Imparável — 7 lições concluídas',
          '🔥',
          50,
          granted,
        )
      }
    }
  } catch (_) {}
  return granted
}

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
        const opts = q.getStringSlice('options')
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
      const passed = score >= LMS_PASS_SCORE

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

      const conquistas = passed
        ? lmsAwardAchievements($app, auth.id, trackId, trackTitle, score, passed)
        : []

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
        out.push({
          index: i,
          question: qs[i].getString('question'),
          options: qs[i].getStringSlice('options'),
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
