/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Criar a coleção infolegis_knowledge para armazenar a base de conhecimento da empresa
    // (o que a empresa faz, serviços oferecidos, cursos, contato, endereço, notas e FAQ de vendas)
    const knowledgeCol = new Collection({
      name: 'infolegis_knowledge',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      updateRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        {
          name: 'category',
          type: 'select',
          values: [
            'sobre_empresa',
            'servicos',
            'cursos',
            'contato_endereco',
            'script_vendas',
            'faq_geral',
          ],
          maxSelect: 1,
          required: true,
        },
        { name: 'title', type: 'text', required: true },
        { name: 'content', type: 'text', required: true },
        { name: 'notes', type: 'text' },
        { name: 'order', type: 'number' },
        { name: 'is_active', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_infolegis_knowledge_cat ON infolegis_knowledge (category)',
        'CREATE INDEX idx_infolegis_knowledge_active ON infolegis_knowledge (is_active)',
      ],
    })
    app.save(knowledgeCol)

    // 2. Popular registros iniciais na base de conhecimento com instruções claras e exemplos
    const seedItems = [
      {
        category: 'sobre_empresa',
        title: 'O que a Infolegis faz',
        content:
          'A Infolegis é uma instituição especializada em capacitação, consultoria e soluções estratégicas em gestão pública, governança corporativa e qualificação profissional. Atua no desenvolvimento contínuo de equipes, agentes públicos e líderes empresariais.',
        notes:
          '[PREENCHER PELO GESTOR] Ajuste esta apresentação com o texto institucional oficial da Infolegis.',
        order: 1,
        is_active: true,
      },
      {
        category: 'servicos',
        title: 'Serviços Oferecidos',
        content:
          '1. Consultoria especializada em governança e gestão pública.\n2. Treinamentos in-company personalizados para órgãos públicos e empresas privadas.\n3. Diagnóstico operacional e reestruturação de processos organizacionais.\n4. Mentorias e programas de coaching executivo.',
        notes:
          '[PREENCHER PELO GESTOR] Adicione ou personalize os serviços conforme o portfólio oficial.',
        order: 2,
        is_active: true,
      },
      {
        category: 'cursos',
        title: 'Cursos e Capacitações',
        content:
          '1. Curso de Gestão de Equipes e Produtividade Corporativa.\n2. Curso de Governança, Compliance e Lei de Licitações.\n3. Capacitação em Orçamento Público e Responsabilidade Fiscal.\n4. Formação para Secretárias Executivas e Atendimento ao Cidadão.',
        notes:
          '[PREENCHER PELO GESTOR] Atualize a grade dos cursos abertos, modalidades (online/presencial) e carga horária.',
        order: 3,
        is_active: true,
      },
      {
        category: 'contato_endereco',
        title: 'Endereço e Informações de Contato',
        content:
          'Endereço: Sede Infolegis em Campo Grande/MS (atendimento de segunda a sexta, das 08h às 18h).\nE-mail de Contato: infolegis.coaching@gmail.com\nTelefone Oficial: (67) 3000-0000 / WhatsApp nos setores Administrativo, Cursos e Contábil.',
        notes:
          '[PREENCHER PELO GESTOR] Insira o endereço completo, CEP, telefones e horários de atendimento da empresa.',
        order: 4,
        is_active: true,
      },
      {
        category: 'script_vendas',
        title: 'Script de Atendimento e Vendas',
        content:
          'Abordagem padrão:\n1. Cumprimentar cordialmente o cliente e apresentar a Infolegis com tom acolhedor e profissional.\n2. Perguntar o nome da pessoa e qual área ou necessidade ela deseja atender (cursos, consultoria, suporte administrativo).\n3. Apresentar os benefícios da Infolegis de forma sucinta.\n4. Identificar o momento do cliente. Se demonstrar interesse em contratar, valores ou agendar reunião, avisar que um consultor da equipe assumirá o atendimento para dar continuidade personalizada.',
        notes: '[PREENCHER PELO GESTOR] Diretriz de tom e postura comercial da empresa.',
        order: 5,
        is_active: true,
      },
    ]

    for (const item of seedItems) {
      try {
        const r = new Record(knowledgeCol)
        r.set('category', item.category)
        r.set('title', item.title)
        r.set('content', item.content)
        r.set('notes', item.notes)
        r.set('order', item.order)
        r.set('is_active', item.is_active)
        app.save(r)
      } catch (_) {}
    }

    // 3. Estender whatsapp_numbers com campos da Evolution API e flags de IA
    const waNumbers = app.findCollectionByNameOrId('whatsapp_numbers')
    if (!waNumbers.fields.getByName('evolution_instance_name')) {
      waNumbers.fields.add(new TextField({ name: 'evolution_instance_name' }))
    }
    if (!waNumbers.fields.getByName('evolution_server_url')) {
      waNumbers.fields.add(new TextField({ name: 'evolution_server_url' }))
    }
    if (!waNumbers.fields.getByName('evolution_api_key')) {
      waNumbers.fields.add(new TextField({ name: 'evolution_api_key' }))
    }
    if (!waNumbers.fields.getByName('ai_auto_reply')) {
      waNumbers.fields.add(new BoolField({ name: 'ai_auto_reply' }))
    }
    app.save(waNumbers)

    // 4. Estender whatsapp_messages com flags de IA e interesse comercial
    const waMessages = app.findCollectionByNameOrId('whatsapp_messages')
    if (!waMessages.fields.getByName('is_ai_response')) {
      waMessages.fields.add(new BoolField({ name: 'is_ai_response' }))
    }
    if (!waMessages.fields.getByName('interest_detected')) {
      waMessages.fields.add(new BoolField({ name: 'interest_detected' }))
    }
    if (!waMessages.fields.getByName('needs_human_takeover')) {
      waMessages.fields.add(new BoolField({ name: 'needs_human_takeover' }))
    }
    app.save(waMessages)

    // Atualizar os 3 números de WhatsApp existentes para ai_auto_reply = true por padrão
    try {
      const records = app.findRecordsByFilter('whatsapp_numbers', '', '-created', 10, 0)
      for (const rec of records) {
        rec.set('ai_auto_reply', true)
        app.save(rec)
      }
    } catch (_) {}
  },
  (app) => {
    try {
      const knowledgeCol = app.findCollectionByNameOrId('infolegis_knowledge')
      app.delete(knowledgeCol)
    } catch (_) {}
  },
)
