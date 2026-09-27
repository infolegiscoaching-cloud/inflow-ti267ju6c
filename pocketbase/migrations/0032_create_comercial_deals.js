/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Criar coleção comercial_deals para gestão de vendas e oportunidades
    const deals = new Collection({
      name: 'comercial_deals',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""',
      updateRule: '@request.auth.id != ""',
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'customer_name', type: 'text', required: true },
        { name: 'customer_contact', type: 'text' },
        {
          name: 'lead',
          type: 'relation',
          collectionId: app.findCollectionByNameOrId('leads').id,
          maxSelect: 1,
        },
        {
          name: 'stage',
          type: 'select',
          required: true,
          values: [
            'Prospecção',
            'Qualificação',
            'Apresentação',
            'Proposta',
            'Negociação',
            'Ganha',
            'Perdida',
          ],
          maxSelect: 1,
        },
        { name: 'value', type: 'number' },
        {
          name: 'channel',
          type: 'select',
          values: ['WhatsApp', 'Instagram', 'Telefone', 'Presencial', 'Indicação', 'Site / Outro'],
          maxSelect: 1,
        },
        { name: 'sector', type: 'text' },
        { name: 'expected_close_date', type: 'date' },
        { name: 'assignee', type: 'relation', collectionId: '_pb_users_auth_', maxSelect: 1 },
        { name: 'notes', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_deals_stage ON comercial_deals (stage)',
        'CREATE INDEX idx_deals_sector ON comercial_deals (sector)',
        'CREATE INDEX idx_deals_assignee ON comercial_deals (assignee)',
      ],
    })
    app.save(deals)

    // 2. Expandir coleção leads com campos opcionais se ainda não existirem:
    // channel (origem: WhatsApp, Instagram, Telefone, Presencial, Outro)
    // status (ativo, convertido, arquivado)
    try {
      const leadsCol = app.findCollectionByNameOrId('leads')
      let modified = false
      if (!leadsCol.fields.getByName('channel')) {
        leadsCol.fields.add(
          new SelectField({
            name: 'channel',
            values: [
              'WhatsApp',
              'Instagram',
              'Telefone',
              'Presencial',
              'Indicação',
              'Site / Outro',
            ],
            maxSelect: 1,
          }),
        )
        modified = true
      }
      if (!leadsCol.fields.getByName('status')) {
        leadsCol.fields.add(
          new SelectField({
            name: 'status',
            values: [
              'Novo',
              'Em Atendimento',
              'Qualificado',
              'Convertido em Venda',
              'Perdido',
              'Inativo',
            ],
            maxSelect: 1,
          }),
        )
        modified = true
      }
      if (modified) {
        app.save(leadsCol)
      }
    } catch (leadsErr) {
      console.warn('Erro ao atualizar campos na coleção leads:', leadsErr)
    }
  },
  (app) => {
    try {
      const deals = app.findCollectionByNameOrId('comercial_deals')
      app.delete(deals)
    } catch (_) {}
  },
)
