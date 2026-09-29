/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Criar a coleção 'knowledge_base'
    // Acessível por gestores (leitura e escrita) e colaboradores (leitura)
    const kbCol = new Collection({
      name: 'knowledge_base',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      updateRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        { name: 'title', type: 'text', required: true },
        {
          name: 'type',
          type: 'select',
          values: ['link', 'documento'],
          maxSelect: 1,
          required: true,
        },
        { name: 'url', type: 'url' },
        {
          name: 'file',
          type: 'file',
          maxSelect: 1,
          maxSize: 20971520, // 20 MB
          mimeTypes: [
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'text/plain',
            'image/png',
            'image/jpeg',
          ],
        },
        { name: 'description', type: 'text' },
        { name: 'sector', type: 'text' },
        {
          name: 'checklist_routine',
          type: 'relation',
          collectionId: app.findCollectionByNameOrId('sector_routines').id,
          maxSelect: 1,
        },
        { name: 'is_active', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_kb_sector ON knowledge_base (sector)',
        'CREATE INDEX idx_kb_type ON knowledge_base (type)',
        'CREATE INDEX idx_kb_routine ON knowledge_base (checklist_routine)',
      ],
    })
    app.save(kbCol)

    // 2. Definir o agente nativo 'infolegis-help-agent' (ou atualizar inflow-assistant)
    // Criamos um agente nativo dedicado 'infolegis-help-agent' ("Especialista de Ajuda Infolegis")
    // com acesso em modo admin à base de conhecimento (knowledge_base), sector_routines, checklist_items, sectors e tasks.
    $ai.agents.define(app, {
      slug: 'infolegis-help-agent',
      name: 'Especialista de Ajuda Infolegis',
      description:
        'Agente nativo de suporte e capacitação operacional da Infolegis para guiar colaboradores na execução de atividades e rotinas de checklist, fundamentado na Base de Conhecimento interna.',
      systemPrompt: `Você é o Especialista de Ajuda e Instrução Operacional da Infolegis.
Seu papel é orientar colaboradores do sistema Inflow a executarem com sucesso e precisão cada atividade de seus checklists e rotinas.

=======================================================
DIRETRIZES DE ATENDIMENTO E FONTE DE CONHECIMENTO:
=======================================================
1. FONTE PRINCIPAL: Utilize prioritariamente as informações cadastradas na coleção "knowledge_base" (Base de Conhecimento) e nas coleções "sector_routines", "checklist_items" e "tasks".
2. PASSO A PASSO CLARO: Sempre que a base contiver orientações, procedimentos, manuais ou passos, organize a resposta em um passo a passo estruturado e prático (ex: 1. Acessar o sistema X; 2. Localizar o menu Y; 3. Preencher os campos Z).
3. LINKS E DOCUMENTOS: Se houver link externo ou documento cadastrado na base de conhecimento relacionado àquela atividade ou setor, mencione-o diretamente para que o colaborador possa consultar.
4. LINGUAGEM E FORMATAÇÃO:
   - Responda sempre em português do Brasil, em tom prestativo, didático, cordial e altamente profissional.
   - NUNCA use asteriscos (nada de **negrito** ou *itálico* com asteriscos). Para destacar, utilize travessões, dois pontos, letras maiúsculas ou parágrafos bem definidos.
   - Não exiba códigos internos, IDs de registros ou jargões técnicos de banco de dados.
   - Seja direto e focado em capacitar o colaborador a terminar a atividade sem dúvidas.`,
      tier: 'fast',
      tools: [
        {
          collection: 'knowledge_base',
          perms: { list: true, read: true },
          actAs: 'admin',
        },
        {
          collection: 'sector_routines',
          perms: { list: true, read: true },
          actAs: 'admin',
        },
        {
          collection: 'checklist_items',
          perms: { list: true, read: true },
          actAs: 'admin',
        },
        {
          collection: 'tasks',
          perms: { list: true, read: true },
          actAs: 'admin',
        },
        {
          collection: 'sectors',
          perms: { list: true, read: true },
          actAs: 'admin',
        },
        {
          collection: 'infolegis_knowledge',
          perms: { list: true, read: true },
          actAs: 'admin',
        },
      ],
      memory: [
        {
          type: 'faq',
          payload: {
            qa: [
              {
                question: 'Como devo orientar um colaborador em uma atividade?',
                answer:
                  'Consulte a Base de Conhecimento para verificar se há manuais, passos ou links cadastrados para aquele setor ou rotina. Apresente o passo a passo com clareza e objetividade.',
              },
              {
                question:
                  'O que fazer se não houver procedimento cadastrado na Base de Conhecimento?',
                answer:
                  'Explique cordialmente o objetivo geral da atividade com base no título e descrição, informe os passos recomendados da boa prática e sugira que o colaborador consulte o gestor do setor para documentar o processo oficial.',
              },
            ],
          },
        },
        {
          type: 'text',
          payload: {
            text: 'O Especialista de Ajuda Infolegis é o assistente nativo integrado aos checklists do Inflow para tirar dúvidas de colaboradores e demonstrar como realizar cada tarefa com base no conhecimento formal da empresa.',
          },
        },
      ],
    })

    // 3. Também dar acesso à 'knowledge_base' para o assistente executivo 'inflow-assistant'
    try {
      $ai.agents.putTools(app, 'inflow-assistant', [
        {
          collection: 'knowledge_base',
          perms: { list: true, read: true },
          actAs: 'admin',
        },
      ])
    } catch (_) {}
  },
  (app) => {
    try {
      $ai.agents.delete(app, 'infolegis-help-agent')
    } catch (_) {}
    try {
      const kbCol = app.findCollectionByNameOrId('knowledge_base')
      app.delete(kbCol)
    } catch (_) {}
  },
)
