// Migração 0051: trilha de exemplo "Rotinas Fiscais — Fundamentos"
// Usa os 3 vídeos JÁ transcritos no INFLOW (Whisper): DAS, Alteração salarial, DCTFWeb.
// Quiz real por lição (correção no servidor, >= 70% pra cumprir).
// JSVM: sem helpers/funções top-level — tudo inline no callback.
migrate(
  (app) => {
    // idempotente: se a trilha já existe, sai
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

    // ---------- Lição 1: DAS ----------
    var l1 = new Record(lessons)
    l1.set('track', trackId)
    l1.set('title', 'O que é o DAS e por que ele importa')
    l1.set(
      'description',
      'Guia completo do Simples Nacional: vencimento, geração e riscos do atraso.',
    )
    l1.set('video_id', 'wHqxnTln--I')
    l1.set('video_url', 'https://www.youtube.com/watch?v=wHqxnTln--I')
    l1.set('order', 1)
    l1.set('points', 50)
    l1.set('status', 'ativa')
    l1.set(
      'material',
      'DAS = Documento de Arrecadação do Simples Nacional. Pontos-chave do vídeo: vencimento dia 20, geração pelo PGDAS-D, composição por faixa de faturamento, consequências do atraso (multa + juros pela SELIC), e a regularização via parcelamento. Assista com atenção aos prazos — eles caem no quiz.',
    )
    if (gestorId) l1.set('created_by', gestorId)
    app.save(l1)

    var q1 = new Record(quizzes)
    q1.set('lesson', l1.id)
    q1.set('question', 'Qual é o dia de vencimento do DAS?')
    q1.set('options', ['Dia 5', 'Dia 10', 'Dia 20', 'Último dia útil'])
    q1.set('correct_index', 2)
    q1.set('explanation', 'O DAS vence no dia 20 do mês seguinte ao faturamento.')
    app.save(q1)

    var q2 = new Record(quizzes)
    q2.set('lesson', l1.id)
    q2.set('question', 'O que acontece quando o DAS atrasa?')
    q2.set('options', [
      'Nada, só gera novo boleto',
      'Multa + juros calculados pela taxa SELIC',
      'A empresa é excluída na hora',
      'O contador paga automaticamente',
    ])
    q2.set('correct_index', 1)
    q2.set(
      'explanation',
      'Atraso gera multa e juros SELIC, além de risco de exclusão do regime em caso de inadimplência prolongada.',
    )
    app.save(q2)

    var q3 = new Record(quizzes)
    q3.set('lesson', l1.id)
    q3.set('question', 'Onde o DAS é gerado?')
    q3.set('options', [
      'No e-CAC da Receita Federal',
      'No PGDAS-D do Simples Nacional',
      'No aplicativo Meu DAS Empresas',
      'No SPED Contribuições',
    ])
    q3.set('correct_index', 1)
    q3.set(
      'explanation',
      'A apuração e geração do DAS são feitas no PGDAS-D, programa do Simples Nacional.',
    )
    app.save(q3)

    // ---------- Lição 2: Alteração salarial em grupo ----------
    var l2 = new Record(lessons)
    l2.set('track', trackId)
    l2.set('title', 'Alteração salarial em grupo')
    l2.set(
      'description',
      'Como aplicar reajuste coletivo sem erro: cálculo, proporcionalidade e registro.',
    )
    l2.set('video_id', 'aBG4ovzh7hY')
    l2.set('video_url', 'https://www.youtube.com/watch?v=aBG4ovzh7hY')
    l2.set('order', 2)
    l2.set('points', 50)
    l2.set('status', 'ativa')
    l2.set(
      'material',
      'Alteração salarial em grupo: o vídeo cobre os requisitos legais (acordo coletivo ou política interna), o cálculo proporcional, o registro no sistema e o cuidado com datas retroativas.',
    )
    if (gestorId) l2.set('created_by', gestorId)
    app.save(l2)

    var q4 = new Record(quizzes)
    q4.set('lesson', l2.id)
    q4.set('question', 'A alteração salarial em grupo deve ser registrada:')
    q4.set('options', [
      'Só verbalmente na equipe',
      'Com documento que formalize (acordo/aviso) e registro no sistema',
      'Somente no pagamento seguinte, sem documento',
      'Apenas para quem pediu aumento',
    ])
    q4.set('correct_index', 1)
    q4.set(
      'explanation',
      'Toda alteração em grupo precisa de formalização documental e registro individual.',
    )
    app.save(q4)

    var q5 = new Record(quizzes)
    q5.set('lesson', l2.id)
    q5.set('question', 'Em caso de reajuste retroativo, o correto é:')
    q5.set('options', [
      'Desconsiderar a retroatividade',
      'Calcular as diferenças dos meses retroativos e pagar junto',
      'Aplicar só no próximo ano',
      'Deixar para o colaborador reclamar',
    ])
    q5.set('correct_index', 1)
    q5.set('explanation', 'A retroatividade exige cálculo das diferenças dos meses anteriores.')
    app.save(q5)

    // ---------- Lição 3: DCTFWeb ----------
    var l3 = new Record(lessons)
    l3.set('track', trackId)
    l3.set('title', 'DCTFWeb: conferências e ajustes no eSocial')
    l3.set('description', 'Conferência de eventos, pendências e ajustes antes da transmissão.')
    l3.set('video_id', 'ub58yHMx7Lk')
    l3.set('video_url', 'https://www.youtube.com/watch?v=ub58yHMx7Lk')
    l3.set('order', 3)
    l3.set('points', 50)
    l3.set('status', 'ativa')
    l3.set(
      'material',
      'DCTFWeb: o vídeo mostra como conferir os eventos enviados pelo eSocial, identificar pendências, fazer ajustes e transmitir sem inconsistências.',
    )
    if (gestorId) l3.set('created_by', gestorId)
    app.save(l3)

    var q6 = new Record(quizzes)
    q6.set('lesson', l3.id)
    q6.set('question', 'A DCTFWeb é alimentada por:')
    q6.set('options', [
      'Digitação manual de impostos',
      'Eventos enviados pelo eSocial',
      'Notas fiscais de compra',
      'Folha em papel',
    ])
    q6.set('correct_index', 1)
    q6.set(
      'explanation',
      'A DCTFWeb nasce dos eventos do eSocial (folha), por isso a conferência prévia é essencial.',
    )
    app.save(q6)

    var q7 = new Record(quizzes)
    q7.set('lesson', l3.id)
    q7.set('question', 'Encontrou inconsistência antes da transmissão. O que fazer?')
    q7.set('options', [
      'Transmitir mesmo assim e retificar depois sempre',
      'Corrigir o evento no eSocial e retransmitir',
      'Ignorar, o sistema corrige sozinho',
      'Ligar para a Receita',
    ])
    q7.set('correct_index', 1)
    q7.set(
      'explanation',
      'Corrigir a origem (evento do eSocial) evita retificações e pendências na DCTFWeb.',
    )
    app.save(q7)
  },
  (app) => {
    // rollback: apaga a trilha de exemplo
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
