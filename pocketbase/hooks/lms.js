// ============================================================
// LMS gamificado — correção de quiz NO SERVIDOR (à prova de
// trapaça), pontos, conquistas e ranking por trilha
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

// SUBMETER QUIZ: corrige no servidor, decide cumprida/reprovada (>= 70%),
// credita pontos e concede conquistas
routerAdd(
  'POST',
  '/backend/v1/lms/quiz-submit',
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
      let score = 0
      for (let i = 0; i < qs.length; i++) {
        let given = -1
        if (typeof answers[i] === 'number') given = answers[i]
        else given = parseInt(String(answers[i] || ''), 10)
        if (!isNaN(given) && given === qs[i].getInt('correct_index')) score++
      }
      const total = qs.length
      const percent = Math.round((score / total) * 100)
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
      prog.set('quiz_score', score)
      prog.set('quiz_total', total)
      const prevAttempts = prog.getInt('attempts') || 0
      prog.set('attempts', prevAttempts + 1)
      if (passed) {
        prog.set('status', 'concluida')
        // re-take não empilha ponto
        const already = prog.getInt('points_earned') || 0
        prog.set('points_earned', already > 0 ? already : lessonPoints)
      } else {
        prog.set('status', 'reprovada')
        prog.set('points_earned', 0)
      }
      $app.save(prog)

      // conquistas
      const novos = []
      if (passed) {
        const a1 = grantAchievement(
          auth.id,
          '',
          'primeira_licao',
          'Primeira lição concluída',
          '🎯',
          50,
        )
        if (a1)
          novos.push({
            label: a1.getString('label'),
            emoji: a1.getString('emoji'),
            bonus: a1.getInt('points_bonus'),
          })
        if (percent === 100 && total >= 3) {
          const a2 = grantAchievement(
            auth.id,
            trackId,
            'nota_maxima',
            'Nota máxima no quiz',
            '💯',
            25,
          )
          if (a2)
            novos.push({
              label: a2.getString('label'),
              emoji: a2.getString('emoji'),
              bonus: a2.getInt('points_bonus'),
            })
        }
        // trilha concluída: todas as lições ativas concluídas por este usuário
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
            if (a3)
              novos.push({
                label: a3.getString('label'),
                emoji: a3.getString('emoji'),
                bonus: a3.getInt('points_bonus'),
              })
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
            const a4 = grantAchievement(
              auth.id,
              '',
              'imparavel_7',
              'Imparável — 7 lições',
              '🔥',
              75,
            )
            if (a4)
              novos.push({
                label: a4.getString('label'),
                emoji: a4.getString('emoji'),
                bonus: a4.getInt('points_bonus'),
              })
          }
        } catch (_) {}
      }

      return e.json(200, {
        ok: true,
        score: score,
        total: total,
        percent: percent,
        passed: passed,
        points: passed ? prog.getInt('points_earned') || 0 : 0,
        total_points: sumPoints(auth.id),
        new_achievements: novos,
      })
    } catch (err) {
      return e.json(500, { ok: false, error: (err && err.message) || 'Erro ao corrigir o quiz.' })
    }
  },
  $apis.requireAuth(),
)

// RANKING por trilha (ou geral, sem ?track=)
routerAdd(
  'GET',
  '/backend/v1/lms/ranking',
  (e) => {
    try {
      if (!e.auth) return e.unauthorizedError('Autenticação necessária.')
      const q = e.requestInfo().query || {}
      const trackId = String(q.track || '')
      let filter = ''
      if (trackId) filter = 'track = "' + trackId + '"'
      const ps = $app.findRecordsByFilter('lms_progress', filter, '', 1000, 0)
      const byUser = {}
      for (let i = 0; i < ps.length; i++) {
        const uid = ps[i].getString('user')
        if (!byUser[uid]) byUser[uid] = { user: uid, points: 0, lessons: 0 }
        byUser[uid].points += ps[i].getInt('points_earned') || 0
        if (ps[i].getString('status') === 'concluida') byUser[uid].lessons++
      }
      const rows = []
      for (const uid in byUser) {
        let name = 'Colaborador'
        try {
          name = $app.findRecordById('users', uid).getString('name')
        } catch (_) {}
        rows.push({
          user: uid,
          name: name,
          points: byUser[uid].points,
          lessons: byUser[uid].lessons,
        })
      }
      rows.sort(function (a, b) {
        return b.points - a.points
      })
      for (let i = 0; i < rows.length; i++) {
        const p = rows[i].points
        rows[i].level = p >= 250 ? 'Ouro' : p >= 100 ? 'Prata' : 'Bronze'
        rows[i].position = i + 1
      }
      return e.json(200, { ok: true, items: rows.slice(0, 20) })
    } catch (err) {
      return e.json(500, { ok: false, error: (err && err.message) || 'Erro no ranking.' })
    }
  },
  $apis.requireAuth(),
)
