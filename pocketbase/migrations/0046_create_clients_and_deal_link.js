/// <reference path="../pb_data/types.d.ts" />
// 0046 — Ciclo comercial completo: coleção clients (carteira de empresas) + vínculo na venda.
// - clients: empresas clientes (criadas manualmente ou automaticamente quando uma venda vira "Ganha")
// - comercial_deals ganha o campo client (relação) para fechar o ciclo lead → venda → cliente
migrate(
  (app) => {
    const clients = new Collection({
      name: 'clients',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""',
      updateRule: '@request.auth.id != ""',
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'contact_name', type: 'text' },
        { name: 'phone', type: 'text' },
        { name: 'email', type: 'email' },
        { name: 'document', type: 'text' },
        { name: 'sector', type: 'text' },
        {
          name: 'status',
          type: 'select',
          values: ['ativo', 'onboarding', 'prospect', 'inativo'],
          maxSelect: 1,
        },
        { name: 'monthly_value', type: 'number' },
        { name: 'notes', type: 'text' },
        {
          name: 'origin_lead',
          type: 'relation',
          collectionId: app.findCollectionByNameOrId('leads').id,
          maxSelect: 1,
        },
        {
          name: 'origin_deal',
          type: 'relation',
          collectionId: app.findCollectionByNameOrId('comercial_deals').id,
          maxSelect: 1,
        },
        { name: 'created_by', type: 'relation', collectionId: '_pb_users_auth_', maxSelect: 1 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_clients_name ON clients (name)',
        'CREATE INDEX idx_clients_status ON clients (status)',
        'CREATE INDEX idx_clients_sector ON clients (sector)',
      ],
    })
    app.save(clients)

    // Vínculo da venda com o cliente da carteira
    const deals = app.findCollectionByNameOrId('comercial_deals')
    if (!deals.fields.getByName('client')) {
      deals.fields.add(
        new RelationField({
          name: 'client',
          collectionId: clients.id,
          maxSelect: 1,
        }),
      )
      app.save(deals)
    }
  },
  (app) => {
    try {
      const deals = app.findCollectionByNameOrId('comercial_deals')
      deals.fields.removeByName('client')
      app.save(deals)
    } catch (_) {}
    try {
      const clients = app.findCollectionByNameOrId('clients')
      app.delete(clients)
    } catch (_) {}
  },
)
