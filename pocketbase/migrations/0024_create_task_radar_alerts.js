migrate(
  (app) => {
    // 1. Criar coleção 'task_radar_alerts' para persistir e propagar em tempo real os avisos de tarefas equivalentes/similares
    const collection = new Collection({
      name: 'task_radar_alerts',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""',
      updateRule: '@request.auth.id != ""',
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        {
          name: 'new_task',
          type: 'relation',
          collectionId: app.findCollectionByNameOrId('tasks').id,
          cascadeDelete: true,
          maxSelect: 1,
          required: false,
        },
        { name: 'new_task_title', type: 'text', required: true },
        { name: 'new_task_sector', type: 'text' },
        {
          name: 'created_by',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        },
        { name: 'creator_name', type: 'text' },
        {
          name: 'target_users',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 50,
          required: false,
        },
        { name: 'similar_tasks', type: 'json' },
        { name: 'message', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_task_radar_created ON task_radar_alerts (created DESC)'],
    })
    app.save(collection)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('task_radar_alerts')
      app.delete(col)
    } catch (_) {}
  },
)
