migrate(
  (app) => {
    // 1. Update users collection with role and sector fields
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    if (!users.fields.getByName('role')) {
      users.fields.add(
        new SelectField({
          name: 'role',
          required: false,
          values: ['gestor', 'colaborador'],
          maxSelect: 1,
        }),
      )
    }

    if (!users.fields.getByName('sector')) {
      users.fields.add(
        new TextField({
          name: 'sector',
          required: false,
        }),
      )
    }

    // Allow list/view/update for demo simulation
    users.listRule = ''
    users.viewRule = ''
    users.updateRule = ''
    app.save(users)

    // 2. Create tasks collection
    const tasks = new Collection({
      name: 'tasks',
      type: 'base',
      listRule:
        '@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector',
      viewRule:
        '@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector',
      createRule: '',
      updateRule: '',
      deleteRule: '',
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'description', type: 'text' },
        {
          name: 'assignee',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
          required: false,
        },
        { name: 'deadline', type: 'date' },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['A Fazer', 'Em Andamento', 'Concluído'],
          maxSelect: 1,
        },
        { name: 'sector', type: 'text', required: true },
        { name: 'order', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_tasks_status ON tasks (status)',
        'CREATE INDEX idx_tasks_sector ON tasks (sector)',
        'CREATE INDEX idx_tasks_assignee ON tasks (assignee)',
      ],
    })
    app.save(tasks)

    // 3. Create appointments collection
    const appointments = new Collection({
      name: 'appointments',
      type: 'base',
      listRule:
        '@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector',
      viewRule:
        '@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector',
      createRule: '',
      updateRule: '',
      deleteRule: '',
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'description', type: 'text' },
        {
          name: 'assignee',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
          required: false,
        },
        { name: 'date', type: 'date', required: true },
        { name: 'time', type: 'text', required: true },
        {
          name: 'urgency',
          type: 'select',
          required: true,
          values: ['Pouco Urgente', 'Urgente', 'Extremamente Urgente'],
          maxSelect: 1,
        },
        { name: 'sector', type: 'text', required: true },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_appointments_urgency ON appointments (urgency)',
        'CREATE INDEX idx_appointments_sector ON appointments (sector)',
        'CREATE INDEX idx_appointments_assignee ON appointments (assignee)',
      ],
    })
    app.save(appointments)
  },
  (app) => {
    try {
      const tasks = app.findCollectionByNameOrId('tasks')
      app.delete(tasks)
    } catch (_) {}

    try {
      const appointments = app.findCollectionByNameOrId('appointments')
      app.delete(appointments)
    } catch (_) {}
  },
)
