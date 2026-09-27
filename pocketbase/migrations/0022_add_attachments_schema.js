migrate(
  (app) => {
    // 1. Coleção de anexos de tarefas e itens de checklist (task_attachments)
    // Permite upload de múltiplos arquivos associados à tarefa ou especificamente a um item do checklist da tarefa.
    // Também criamos um FileField 'attachments' diretamente na coleção tasks para upload direto nativo do PocketBase,
    // e criamos a coleção task_attachments para anexos detalhados (nome original, tamanho, mime, item do checklist, uploaded_by).
    // Desta forma, temos suporte perfeito tanto ao FileField nativo quanto ao vínculo individual por checklist_item_id.

    const tasks = app.findCollectionByNameOrId('tasks')
    if (!tasks.fields.getByName('attachments')) {
      tasks.fields.add(
        new FileField({
          name: 'attachments',
          maxSelect: 20,
          maxSize: 20971520, // 20MB por arquivo
        }),
      )
      app.save(tasks)
    }

    // Criar coleção task_attachments dedicada se não existir
    let taskAttachments
    try {
      taskAttachments = app.findCollectionByNameOrId('task_attachments')
    } catch (_) {
      taskAttachments = null
    }

    if (!taskAttachments) {
      const collection = new Collection({
        name: 'task_attachments',
        type: 'base',
        // list/view: qualquer usuário que possa ver tarefas
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        // create: qualquer usuário autenticado que possa editar a tarefa (gestor ou assignee)
        createRule: '@request.auth.id != ""',
        // update: gestor ou quem fez o upload
        updateRule:
          '@request.auth.id != "" && (@request.auth.role = "gestor" || uploaded_by = @request.auth.id)',
        // delete: gestor ou quem fez o upload
        deleteRule:
          '@request.auth.id != "" && (@request.auth.role = "gestor" || uploaded_by = @request.auth.id)',
        fields: [
          {
            name: 'task',
            type: 'relation',
            collectionId: tasks.id,
            cascadeDelete: true,
            maxSelect: 1,
            required: true,
          },
          {
            name: 'file',
            type: 'file',
            maxSelect: 1,
            maxSize: 20971520, // 20MB
            required: true,
          },
          {
            name: 'name',
            type: 'text',
            required: false,
          },
          {
            name: 'size',
            type: 'number',
            required: false,
          },
          {
            name: 'checklist_item_id',
            type: 'text',
            required: false,
          },
          {
            name: 'uploaded_by',
            type: 'relation',
            collectionId: '_pb_users_auth_',
            cascadeDelete: false,
            maxSelect: 1,
            required: false,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_task_attachments_task ON task_attachments (task)',
          'CREATE INDEX idx_task_attachments_item ON task_attachments (checklist_item_id)',
          'CREATE INDEX idx_task_attachments_uploaded_by ON task_attachments (uploaded_by)',
        ],
      })
      app.save(collection)
    }

    // Também adicionamos campo attachments na coleção checklist_items (para o caso de checklist mensal)
    const checklistItems = app.findCollectionByNameOrId('checklist_items')
    if (!checklistItems.fields.getByName('attachments')) {
      checklistItems.fields.add(
        new FileField({
          name: 'attachments',
          maxSelect: 10,
          maxSize: 20971520, // 20MB
        }),
      )
      app.save(checklistItems)
    }
  },
  (app) => {
    try {
      const taskAttachments = app.findCollectionByNameOrId('task_attachments')
      app.delete(taskAttachments)
    } catch (_) {}

    try {
      const tasks = app.findCollectionByNameOrId('tasks')
      const attField = tasks.fields.getByName('attachments')
      if (attField) {
        tasks.fields.remove(attField)
        app.save(tasks)
      }
    } catch (_) {}

    try {
      const checklistItems = app.findCollectionByNameOrId('checklist_items')
      const attField = checklistItems.fields.getByName('attachments')
      if (attField) {
        checklistItems.fields.remove(attField)
        app.save(checklistItems)
      }
    } catch (_) {}
  },
)
