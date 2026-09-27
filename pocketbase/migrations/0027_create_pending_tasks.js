migrate(
  (app) => {
    // 1. Criar coleção 'pending_tasks' para tarefas que aguardam aprovação de gestor devido a radar de similaridade/duplicidade
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    const pendingTasksCol = new Collection({
      name: 'pending_tasks',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""',
      updateRule:
        '@request.auth.id != "" && (@request.auth.role = "gestor" || created_by = @request.auth.id)',
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'description', type: 'text', required: false },
        {
          name: 'assignee',
          type: 'relation',
          collectionId: users.id,
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        },
        { name: 'deadline', type: 'date', required: false },
        {
          name: 'status',
          type: 'select',
          values: ['em_analise', 'aprovada', 'reprovada'],
          maxSelect: 1,
          required: true,
        },
        {
          name: 'target_status',
          type: 'text',
          required: false,
        },
        { name: 'sector', type: 'text', required: false },
        { name: 'order', type: 'number', required: false },
        { name: 'checklist', type: 'json', required: false },
        {
          name: 'created_by',
          type: 'relation',
          collectionId: users.id,
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        },
        { name: 'creator_name', type: 'text', required: false },
        { name: 'similar_tasks', type: 'json', required: false },
        { name: 'similarity_reason', type: 'text', required: false },
        {
          name: 'reviewed_by',
          type: 'relation',
          collectionId: users.id,
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        },
        { name: 'reviewer_name', type: 'text', required: false },
        { name: 'review_note', type: 'text', required: false },
        { name: 'reviewed_at', type: 'date', required: false },
        {
          name: 'approved_task_id',
          type: 'text',
          required: false,
        },
        {
          name: 'attachments',
          type: 'file',
          maxSelect: 20,
          maxSize: 20971520, // 20MB
          required: false,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_pending_tasks_status ON pending_tasks (status)',
        'CREATE INDEX idx_pending_tasks_creator ON pending_tasks (created_by)',
        'CREATE INDEX idx_pending_tasks_created ON pending_tasks (created DESC)',
      ],
    })
    app.save(pendingTasksCol)

    // 2. Atualizar task_radar_alerts para suportar referência a pending_task (opcional)
    const alertsCol = app.findCollectionByNameOrId('task_radar_alerts')
    if (!alertsCol.fields.getByName('pending_task')) {
      alertsCol.fields.add(
        new RelationField({
          name: 'pending_task',
          collectionId: pendingTasksCol.id,
          cascadeDelete: true,
          maxSelect: 1,
          required: false,
        }),
      )
    }
    if (!alertsCol.fields.getByName('action_type')) {
      alertsCol.fields.add(
        new TextField({
          name: 'action_type',
          required: false,
        }),
      )
    }
    app.save(alertsCol)
  },
  (app) => {
    try {
      const alertsCol = app.findCollectionByNameOrId('task_radar_alerts')
      const pField = alertsCol.fields.getByName('pending_task')
      if (pField) alertsCol.fields.remove(pField)
      const aField = alertsCol.fields.getByName('action_type')
      if (aField) alertsCol.fields.remove(aField)
      app.save(alertsCol)
    } catch (_) {}

    try {
      const col = app.findCollectionByNameOrId('pending_tasks')
      app.delete(col)
    } catch (_) {}
  },
)
