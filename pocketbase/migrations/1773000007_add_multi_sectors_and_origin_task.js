migrate(
  (app) => {
    // 1. Atualizar coleção users: adicionar campo JSON 'setores' para suportar múltiplos setores
    const users = app.findCollectionByNameOrId('users')
    if (!users.fields.getByName('setores')) {
      users.fields.add(new JSONField({ name: 'setores' }))
      app.save(users)
    }

    // Backfill idempotente: migrar o setor atual de cada usuário para a lista 'setores'
    const allUsers = app.findRecordsByFilter('users', '1=1', '', 0, 0)
    for (const u of allUsers) {
      const currentSector = (u.getString('sector') || '').trim()
      let currentSetores = []
      try {
        const raw = u.getString('setores')
        if (raw) currentSetores = JSON.parse(raw)
      } catch (_) {}

      if (!Array.isArray(currentSetores) || currentSetores.length === 0) {
        if (currentSector) {
          u.set('setores', [currentSector])
          app.save(u)
        }
      }
    }

    // 2. Atualizar coleção tasks: adicionar campos de referência ao modelo de origem
    const tasks = app.findCollectionByNameOrId('tasks')
    if (!tasks.fields.getByName('origin_task_id')) {
      tasks.fields.add(new TextField({ name: 'origin_task_id' }))
    }
    if (!tasks.fields.getByName('origin_task')) {
      tasks.fields.add(
        new RelationField({
          name: 'origin_task',
          collectionId: tasks.id,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      )
    }

    // Atualizar regras de list e view de tasks para cobrir setor primário e múltiplos setores
    tasks.listRule =
      '@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector || @request.auth.setores ~ sector || assignee = @request.auth.id || status = "Disponível"'
    tasks.viewRule =
      '@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector || @request.auth.setores ~ sector || assignee = @request.auth.id || status = "Disponível"'

    app.save(tasks)

    // 3. Atualizar coleção pending_tasks: adicionar origin_task_id para tarefas que passam por radar
    const pendingTasks = app.findCollectionByNameOrId('pending_tasks')
    if (!pendingTasks.fields.getByName('origin_task_id')) {
      pendingTasks.fields.add(new TextField({ name: 'origin_task_id' }))
      app.save(pendingTasks)
    }

    // 4. Atualizar regras de appointments para cobrir múltiplos setores
    try {
      const appointments = app.findCollectionByNameOrId('appointments')
      appointments.listRule =
        '@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector || @request.auth.setores ~ sector || assignee = @request.auth.id || created_by = @request.auth.id'
      appointments.viewRule =
        '@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector || @request.auth.setores ~ sector || assignee = @request.auth.id || created_by = @request.auth.id'
      app.save(appointments)
    } catch (_) {}

    // 5. Atualizar regras de checklist_items para cobrir múltiplos setores
    try {
      const checklistItems = app.findCollectionByNameOrId('checklist_items')
      checklistItems.updateRule =
        '@request.auth.id != "" && (@request.auth.role = "gestor" || @request.auth.sector = sector || @request.auth.setores ~ sector || completed_by = @request.auth.id)'
      app.save(checklistItems)
    } catch (_) {}
  },
  (app) => {
    try {
      const tasks = app.findCollectionByNameOrId('tasks')
      const originTaskIdField = tasks.fields.getByName('origin_task_id')
      if (originTaskIdField) tasks.fields.remove(originTaskIdField)
      const originTaskField = tasks.fields.getByName('origin_task')
      if (originTaskField) tasks.fields.remove(originTaskField)
      app.save(tasks)
    } catch (_) {}

    try {
      const pendingTasks = app.findCollectionByNameOrId('pending_tasks')
      const originTaskIdField = pendingTasks.fields.getByName('origin_task_id')
      if (originTaskIdField) pendingTasks.fields.remove(originTaskIdField)
      app.save(pendingTasks)
    } catch (_) {}

    try {
      const users = app.findCollectionByNameOrId('users')
      const setoresField = users.fields.getByName('setores')
      if (setoresField) users.fields.remove(setoresField)
      app.save(users)
    } catch (_) {}
  },
)
