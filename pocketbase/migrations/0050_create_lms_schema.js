// Migração 0050: LMS gamificado nativo — trilhas, lições, quizzes, progresso, conquistas
// Modelo: trilha (curso) → lições EM SEQUÊNCIA (bloqueada até completar a anterior)
// → cada lição: vídeo YouTube embedado + material (transcrição) + quiz
// → quiz: acerto >= 70% completa a lição → pontos → conquistas → ranking
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')

    const tracks = new Collection({
      name: 'lms_tracks',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.role = "gestor"',
      updateRule: '@request.auth.role = "gestor"',
      deleteRule: '@request.auth.role = "gestor"',
      fields: [
        { name: 'title', type: 'text', required: true, max: 200 },
        { name: 'description', type: 'text', required: false, max: 2000 },
        { name: 'emoji', type: 'text', required: false, max: 8 },
        {
          name: 'color',
          type: 'select',
          required: false,
          values: ['indigo', 'emerald', 'rose', 'amber', 'sky', 'violet'],
          maxSelect: 1,
        },
        // pontos totais da trilha = soma dos pontos das lições (calculado no frontend)
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['ativa', 'inativa'],
          maxSelect: 1,
        },
        { name: 'created_by', type: 'relation', collectionId: users.id, maxSelect: 1 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_lms_tracks_status ON lms_tracks (status)'],
    })
    app.save(tracks)

    const tracksId = app.findCollectionByNameOrId('lms_tracks').id

    const lessons = new Collection({
      name: 'lms_lessons',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.role = "gestor"',
      updateRule: '@request.auth.role = "gestor"',
      deleteRule: '@request.auth.role = "gestor"',
      fields: [
        { name: 'track', type: 'relation', collectionId: tracksId, required: true, maxSelect: 1 },
        { name: 'title', type: 'text', required: true, max: 200 },
        { name: 'description', type: 'text', required: false, max: 1000 },
        { name: 'video_id', type: 'text', required: false, max: 20 },
        { name: 'video_url', type: 'url', required: false },
        // material de apoio: transcrição do Whisper ou texto colado
        { name: 'material', type: 'text', required: false, maxSize: 500000 },
        { name: 'order', type: 'number', required: true },
        { name: 'points', type: 'number', required: true },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['ativa', 'inativa'],
          maxSelect: 1,
        },
        { name: 'created_by', type: 'relation', collectionId: users.id, maxSelect: 1 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_lms_lessons_track ON lms_lessons (track)'],
    })
    app.save(lessons)

    const lessonsId = app.findCollectionByNameOrId('lms_lessons').id

    const quizzes = new Collection({
      name: 'lms_quizzes',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.role = "gestor"',
      updateRule: '@request.auth.role = "gestor"',
      deleteRule: '@request.auth.role = "gestor"',
      fields: [
        { name: 'lesson', type: 'relation', collectionId: lessonsId, required: true, maxSelect: 1 },
        { name: 'question', type: 'text', required: true, max: 1000 },
        // opções do quiz (até 5) — json: text não aceita lista (maxSelect só vale
        // para select/file/relation; em text o array virava vazio = "Cannot be blank")
        { name: 'options', type: 'json', required: true, maxSize: 100000 },
        { name: 'correct_index', type: 'number', required: true },
        { name: 'explanation', type: 'text', required: false, max: 1000 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_lms_q_lesson ON lms_quizzes (lesson)'],
    })
    app.save(quizzes)

    const quizzesId = app.findCollectionByNameOrId('lms_quizzes').id

    const progress = new Collection({
      name: 'lms_progress',
      type: 'base',
      // cada usuário vê só o próprio progresso; gestor vê tudo
      listRule:
        '@request.auth.id != "" && (@request.auth.role = "gestor" || user = @request.auth.id)',
      viewRule:
        '@request.auth.id != "" && (@request.auth.role = "gestor" || user = @request.auth.id)',
      createRule: '@request.auth.id != "" && user = @request.auth.id',
      updateRule: '@request.auth.id != "" && user = @request.auth.id',
      deleteRule: '@request.auth.role = "gestor"',
      fields: [
        { name: 'user', type: 'relation', collectionId: users.id, required: true, maxSelect: 1 },
        { name: 'lesson', type: 'relation', collectionId: lessonsId, required: true, maxSelect: 1 },
        { name: 'track', type: 'relation', collectionId: tracksId, required: true, maxSelect: 1 },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['iniciada', 'concluida', 'reprovada'],
          maxSelect: 1,
        },
        { name: 'quiz_score', type: 'number', required: false },
        { name: 'quiz_total', type: 'number', required: false },
        { name: 'attempts', type: 'number', required: false },
        { name: 'points_earned', type: 'number', required: false },
        { name: 'completed_at', type: 'autodate', onCreate: true, onUpdate: true },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_lms_prog_uniq ON lms_progress (user, lesson)',
        'CREATE INDEX idx_lms_prog_user ON lms_progress (user)',
      ],
    })
    app.save(progress)

    const progressId = app.findCollectionByNameOrId('lms_progress').id

    const achievements = new Collection({
      name: 'lms_achievements',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: null,
      updateRule: null,
      deleteRule: '@request.auth.role = "gestor"',
      fields: [
        { name: 'user', type: 'relation', collectionId: users.id, required: true, maxSelect: 1 },
        { name: 'track', type: 'relation', collectionId: tracksId, required: false, maxSelect: 1 },
        {
          name: 'type',
          type: 'select',
          required: true,
          values: ['primeira_licao', 'trilha_concluida', 'nota_maxima', 'imparavel_7', 'velocista'],
          maxSelect: 1,
        },
        { name: 'label', type: 'text', required: true, max: 100 },
        { name: 'emoji', type: 'text', required: false, max: 8 },
        { name: 'points_bonus', type: 'number', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      ],
      indexes: ['CREATE INDEX idx_lms_ach_user ON lms_achievements (user)'],
    })
    app.save(achievements)
  },
  (app) => {
    for (const n of [
      'lms_achievements',
      'lms_progress',
      'lms_quizzes',
      'lms_lessons',
      'lms_tracks',
    ]) {
      try {
        app.delete(app.findCollectionByNameOrId(n))
      } catch (_) {}
    }
  },
)
