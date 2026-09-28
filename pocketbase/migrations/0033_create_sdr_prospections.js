/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    const prospections = new Collection({
      name: 'sdr_prospections',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""',
      updateRule:
        '@request.auth.id != "" && (@request.auth.role = "gestor" || assignee = @request.auth.id || created_by = @request.auth.id)',
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'contact', type: 'text' },
        { name: 'origin', type: 'text' },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['a prospectar', 'em contato', 'agendado', 'convertido', 'descartado'],
          maxSelect: 1,
        },
        { name: 'date', type: 'date' },
        {
          name: 'assignee',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        {
          name: 'created_by',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        { name: 'sector', type: 'text' },
        { name: 'notes', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_sdr_status ON sdr_prospections (status)',
        'CREATE INDEX idx_sdr_assignee ON sdr_prospections (assignee)',
        'CREATE INDEX idx_sdr_origin ON sdr_prospections (origin)',
        'CREATE INDEX idx_sdr_created_by ON sdr_prospections (created_by)',
      ],
    })
    app.save(prospections)
  },
  (app) => {
    try {
      const prospections = app.findCollectionByNameOrId('sdr_prospections')
      app.delete(prospections)
    } catch (_) {}
  },
)
