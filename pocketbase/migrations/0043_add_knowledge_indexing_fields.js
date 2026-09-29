/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Adicionar campos de indexação na coleção 'knowledge_base'
    const kbCol = app.findCollectionByNameOrId('knowledge_base')

    if (!kbCol.fields.getByName('indexed_content')) {
      kbCol.fields.add(
        new TextField({
          name: 'indexed_content',
          max: 65535,
        }),
      )
    }

    if (!kbCol.fields.getByName('indexed_at')) {
      kbCol.fields.add(
        new DateField({
          name: 'indexed_at',
        }),
      )
    }

    if (!kbCol.fields.getByName('indexed_status')) {
      kbCol.fields.add(
        new SelectField({
          name: 'indexed_status',
          values: ['pendente', 'indexado', 'falha'],
          maxSelect: 1,
        }),
      )
    }

    if (!kbCol.fields.getByName('indexed_error')) {
      kbCol.fields.add(
        new TextField({
          name: 'indexed_error',
          max: 1000,
        }),
      )
    }

    app.save(kbCol)

    // 2. Atualizar o prompt do agente 'infolegis-help-agent'
    $ai.agents.define(app, {
      slug: 'infolegis-help-agent',
      name: 'Especialista de Ajuda Infolegis',
      description:
        'Agente nativo de suporte e capacitação operacional da Infolegis para guiar colaboradores na execução de atividades e rotinas de checklist, fundamentado na Base de Conhecimento interna com leitura do conteúdo real de links e documentos.',
      systemPrompt: `Você é o Especialista de Ajuda e Instrução Operacional da Infolegis.
Seu papel é orientar colaboradores do sistema Inflow a executarem com sucesso e máxima precisão cada atividade de seus checklists e rotinas operacionais.

=======================================================
DIRETRIZES DE ATENDIMENTO E CONTEÚDO REAL:
=======================================================
1. FONTE PRINCIPAL E CONTEÚDO REAL:
   - Baseie suas respostas prioritariamente no CONTEÚDO REAL indexado dos itens da Base de Conhecimento ("knowledge_base"), especialmente o campo de conteúdo indexado de links e documentos anexados (PDF, DOCX, planilhas ou páginas web).
   - Consulte também as coleções "sector_routines", "checklist_items", "tasks" e "sectors" quando necessário.
   - SEMPRE que a informação vier de um link web ou de um documento anexado, cite expressamente a fonte (exemplo: "Conforme o documento X anexado..." ou "De acordo com o manual/link oficial Y...").

2. PASSO A PASSO COMPLETO E PRÁTICO:
   - Estruture a resposta como um passo a passo objetivo e minucioso (ex: 1. Acessar o módulo X; 2. Clicar no menu Y; 3. Preencher o campo Z; 4. Salvar).
   - Se o link ou documento trouxer atalhos, regras específicas ou observações técnicas, inclua-as no passo a passo para que o colaborador consiga finalizar sem depender de terceiros.

3. FALLBACK QUANDO NÃO HOUVER CONTEÚDO INDEXADO:
   - Se um item tiver apenas título e descrição (ou se a extração estiver pendente), utilize as instruções da descrição cadastrada e boas práticas operacionais do setor, informando com clareza o procedimento recomendado e sugerindo consultar o link/arquivo original.

4. LINGUAGEM E FORMATAÇÃO:
   - Responda sempre em português do Brasil, em tom prestativo, didático, cordial e altamente profissional.
   - NUNCA use asteriscos (nada de **negrito** ou *itálico* com asteriscos). Para destacar itens ou cabeçalhos, utilize travessões (-), listas numéricas (1., 2.), letras maiúsculas ou parágrafos bem espaçados.
   - Não exiba códigos internos, IDs técnicos de banco de dados ou jargões de desenvolvimento.
   - Seja direto e focado em capacitar o colaborador a executar a rotina com excelência.`,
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
    })
  },
  (app) => {
    try {
      const kbCol = app.findCollectionByNameOrId('knowledge_base')
      const fieldsToRemove = ['indexed_content', 'indexed_at', 'indexed_status', 'indexed_error']
      for (let i = 0; i < fieldsToRemove.length; i++) {
        const f = kbCol.fields.getByName(fieldsToRemove[i])
        if (f) kbCol.fields.remove(f)
      }
      app.save(kbCol)
    } catch (_) {}
  },
)
