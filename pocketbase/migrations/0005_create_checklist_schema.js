migrate(
  (app) => {
    // 1. Create sector_routines (template routines for each sector)
    const sectorRoutines = new Collection({
      name: 'sector_routines',
      type: 'base',
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'description', type: 'text' },
        { name: 'sector', type: 'text', required: true },
        { name: 'order', type: 'number' },
        { name: 'is_active', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_sector_routines_sector ON sector_routines (sector)',
        'CREATE INDEX idx_sector_routines_order ON sector_routines (order)',
      ],
    })
    app.save(sectorRoutines)

    // 2. Create monthly_checklists (header for sector + month, e.g. year_month='2025-03', sector='Fiscal')
    const monthlyChecklists = new Collection({
      name: 'monthly_checklists',
      type: 'base',
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
      fields: [
        { name: 'sector', type: 'text', required: true },
        { name: 'year_month', type: 'text', required: true }, // e.g. "2025-03"
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['Em andamento', 'Concluído'],
          maxSelect: 1,
        },
        { name: 'completed_at', type: 'date' },
        { name: 'total_items', type: 'number' },
        { name: 'completed_items', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_monthly_checklists_sector_month ON monthly_checklists (sector, year_month)',
        'CREATE INDEX idx_monthly_checklists_status ON monthly_checklists (status)',
      ],
    })
    app.save(monthlyChecklists)

    const checklistsColId = monthlyChecklists.id
    const routinesColId = sectorRoutines.id

    // 3. Create checklist_items (individual routine tasks in a month)
    const checklistItems = new Collection({
      name: 'checklist_items',
      type: 'base',
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
      fields: [
        {
          name: 'checklist',
          type: 'relation',
          collectionId: checklistsColId,
          cascadeDelete: true,
          maxSelect: 1,
          required: true,
        },
        {
          name: 'routine',
          type: 'relation',
          collectionId: routinesColId,
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        },
        { name: 'title', type: 'text', required: true },
        { name: 'description', type: 'text' },
        { name: 'sector', type: 'text', required: true },
        { name: 'year_month', type: 'text', required: true },
        { name: 'completed', type: 'bool' },
        {
          name: 'completed_by',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        },
        { name: 'completed_at', type: 'date' },
        { name: 'order', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_checklist_items_checklist ON checklist_items (checklist)',
        'CREATE INDEX idx_checklist_items_sector_month ON checklist_items (sector, year_month)',
        'CREATE INDEX idx_checklist_items_completed ON checklist_items (completed)',
        'CREATE INDEX idx_checklist_items_completed_by ON checklist_items (completed_by)',
      ],
    })
    app.save(checklistItems)
  },
  (app) => {
    try {
      const items = app.findCollectionByNameOrId('checklist_items')
      app.delete(items)
    } catch (_) {}

    try {
      const checklists = app.findCollectionByNameOrId('monthly_checklists')
      app.delete(checklists)
    } catch (_) {}

    try {
      const routines = app.findCollectionByNameOrId('sector_routines')
      app.delete(routines)
    } catch (_) {}
  },
)
