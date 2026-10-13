// Migração 0051: conserta o campo options de lms_quizzes (text→json)
// e semeia a trilha exemplo "Rotinas Fiscais — Fundamentos" com os 3
// vídeos JÁ transcritos (DAS, Alteração salarial, DCTFWeb) + quiz real.
// Idempotente: recria a coleção só se o campo options não for json.
migrate(
  (app) => {
    // ---- 1. lms_quizzes: garantir campo options tipo json ----
    const qCol = app.findCollectionByNameOrId('lms_quizzes')
    let f = null
    try {
      f = qCol.fields.getByName('options')
    } catch (_) {
      try {
        f = qCol.fields.GetByName('options')
      } catch (_) {}
    }
    if (f && f.type !== 'json') {
      app.delete(qCol)
      const lessonsId = app.findCollectionByNameOrId('lms_lessons').id
      const novo = new Collection({
        name: 'lms_quizzes',
        type: 'base',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule: '@request.auth.role = "gestor"',
        updateRule: '@request.auth.role = "gestor"',
        deleteRule: '@request.auth.role = "gestor"',
        fields: [
          {
            name: 'lesson',
            type: 'relation',
            collectionId: lessonsId,
            required: true,
            maxSelect: 1,
          },
          { name: 'question', type: 'text', required: true, max: 1000 },
          // json: text não aceita lista (array virava vazio = "Cannot be blank")
          { name: 'options', type: 'json', required: true, maxSize: 100000 },
          { name: 'correct_index', type: 'number', required: true },
          { name: 'explanation', type: 'text', required: false, max: 1000 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_lms_q_lesson ON lms_quizzes (lesson)'],
      })
      app.save(novo)
    }

    // ---- 2. Seed da trilha (idempotente) ----
    try {
      const ex = app.findRecordsByFilter(
        'lms_tracks',
        'title = "Rotinas Fiscais — Fundamentos"',
        '',
        1,
        0,
      )
      if (ex && ex.length > 0) return
    } catch (_) {}

    const users = app.findCollectionByNameOrId('users')
    const tracks = app.findCollectionByNameOrId('lms_tracks')
    const lessons = app.findCollectionByNameOrId('lms_lessons')
    const quizzes = app.findCollectionByNameOrId('lms_quizzes')

    let gestorId = ''
    try {
      const gs = app.findRecordsByFilter(users, 'role = "gestor"', 'created', 1, 0)
      if (gs && gs.length > 0) gestorId = gs[0].id
    } catch (_) {}

    const tr = new Record(tracks)
    tr.set('title', 'Rotinas Fiscais — Fundamentos')
    tr.set(
      'description',
      'Trilha inicial para dominar o dia a dia fiscal: DAS, alteração salarial em grupo e DCTFWeb/eSocial. Assista ao vídeo, estude o material e passe no quiz (70% pra cumprir).',
    )
    tr.set('emoji', '🧾')
    tr.set('color', 'amber')
    tr.set('status', 'ativa')
    if (gestorId) tr.set('created_by', gestorId)
    app.save(tr)
    const trackId = tr.id

    function addLesson(title, desc, videoId, order, material) {
      const l = new Record(lessons)
      l.set('track', trackId)
      l.set('title', title)
      l.set('description', desc)
      l.set('video_id', videoId)
      l.set('video_url', 'https://www.youtube.com/watch?v=' + videoId)
      l.set('order', order)
      l.set('points', 50)
      l.set('status', 'ativa')
      if (material) l.set('material', material)
      if (gestorId) l.set('created_by', gestorId)
      app.save(l)
      return l.id
    }

    function addQuiz(lessonId, question, options, correctIndex, explanation) {
      const q = new Record(quizzes)
      q.set('lesson', lessonId)
      q.set('question', question)
      q.set('options', options)
      q.set('correct_index', correctIndex)
      q.set('explanation', explanation || '')
      app.save(q)
    }

    // ---------- Lição 1: DAS ----------
    const l1 = addLesson(
      'O que é o DAS e por que ele importa',
      'Guia completo do Simples Nacional: vencimento, geração e riscos do atraso.',
      'wHqxnTln--I',
      1,
      'DAS = Documento de Arrecadação do Simples Nacional. Pontos-chave do vídeo: vencimento dia 20, geração pelo PGDAS-D, composição por faixa de faturamento, consequências do atraso (multa + juros pela SELIC), e a regularização via parcelamento. Assista com atenção aos prazos — eles caem no quiz.',
    )
    addQuiz(
      l1,
      'Qual é o dia de vencimento do DAS?',
      ['Dia 5', 'Dia 10', 'Dia 20', 'Último dia útil'],
      2,
      'O DAS vence no dia 20 do mês seguinte ao faturamento.',
    )
    addQuiz(
      l1,
      'O que acontece quando o DAS atrasa?',
      [
        'Nada, só gera novo boleto',
        'Multa + juros calculados pela taxa SELIC',
        'A empresa é excluída na hora',
        'O contador paga automaticamente',
      ],
      1,
      'Atraso gera multa e juros SELIC, além de risco de exclusão do regime em caso de inadimplência prolongada.',
    )
    addQuiz(
      l1,
      'Onde o DAS é gerado?',
      [
        'No e-CAC da Receita Federal',
        'No PGDAS-D do Simples Nacional',
        'No aplicativo Meu DAS Empresas',
        'No SPED Contribuições',
      ],
      1,
      'A apuração e geração do DAS são feitas no PGDAS-D, programa do Simples Nacional.',
    )

    // ---------- Lição 2: Alteração salarial em grupo ----------
    const l2 = addLesson(
      'Alteração salarial em grupo',
      'Como aplicar reajuste coletivo sem erro: cálculo, proporcionalidade e registro.',
      'aBG4ovzh7hY',
      2,
      'Alteração salarial em grupo: o vídeo cobre os requisitos legais (acordo coletivo ou política interna), o cálculo proporcional, o registro no sistema e o cuidado com datas retroativas.',
    )
    addQuiz(
      l2,
      'A alteração salarial em grupo deve ser registrada:',
      [
        'Só verbalmente na equipe',
        'Com documento que formalize (acordo/aviso) e registro no sistema',
        'Somente no pagamento seguinte, sem documento',
        'Apenas para quem pediu aumento',
      ],
      1,
      'Toda alteração em grupo precisa de formalização documental e registro individual.',
    )
    addQuiz(
      l2,
      'Em caso de reajuste retroativo, o correto é:',
      [
        'Desconsiderar a retroatividade',
        'Calcular as diferenças dos meses retroativos e pagar junto',
        'Aplicar só no próximo ano',
        'Deixar para o colaborador reclamar',
      ],
      1,
      'A retroatividade exige cálculo das diferenças dos meses anteriores.',
    )

    // ---------- Lição 3: DCTFWeb ----------
    const l3 = addLesson(
      'DCTFWeb: conferências e ajustes no eSocial',
      'Conferência de eventos, pendências e ajustes antes da transmissão.',
      'ub58yHMx7Lk',
      3,
      'DCTFWeb: o vídeo mostra como conferir os eventos enviados pelo eSocial, identificar pendências, fazer ajustes e transmitir sem inconsistências.',
    )
    addQuiz(
      l3,
      'A DCTFWeb é alimentada por:',
      [
        'Digitação manual de impostos',
        'Eventos enviados pelo eSocial',
        'Notas fiscais de compra',
        'Folha em papel',
      ],
      1,
      'A DCTFWeb nasce dos eventos do eSocial (folha), por isso a conferência prévia é essencial.',
    )
    addQuiz(
      l3,
      'Encontrou inconsistência antes da transmissão. O que fazer?',
      [
        'Transmitir mesmo assim e retificar depois sempre',
        'Corrigir o evento no eSocial e retransmitir',
        'Ignorar, o sistema corrige sozinho',
        'Ligar para a Receita',
      ],
      1,
      'Corrigir a origem (evento do eSocial) evita retificações e pendências na DCTFWeb.',
    )
  },
  (app) => {
    // rollback: apaga a trilha de exemplo (quizzes/lições órfãos são limpos junto)
    try {
      const ex = app.findRecordsByFilter(
        'lms_tracks',
        'title = "Rotinas Fiscais — Fundamentos"',
        '',
        1,
        0,
      )
      if (ex && ex.length > 0) app.delete(ex[0])
    } catch (_) {}
  },
)
