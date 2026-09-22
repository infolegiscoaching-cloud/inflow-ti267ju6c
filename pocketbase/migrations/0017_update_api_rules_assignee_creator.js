migrate(
  (app) => {
    // 1. Atualizar regras da coleção appointments (compromissos e lembretes)
    // Permite list e view quando:
    // - Usuário não autenticado (@request.auth.id = "")
    // - Ou perfil for gestor (@request.auth.role = "gestor")
    // - Ou setor for o mesmo (@request.auth.sector = sector)
    // - Ou o usuário logado for o responsável (assignee = @request.auth.id)
    // - Ou o usuário logado for o criador do compromisso (created_by = @request.auth.id)
    const appointments = app.findCollectionByNameOrId('appointments')
    const apptsRule =
      '@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector || assignee = @request.auth.id || created_by = @request.auth.id'

    appointments.listRule = apptsRule
    appointments.viewRule = apptsRule
    app.save(appointments)

    // 2. Atualizar regras da coleção tasks (tarefas do quadro Kanban)
    // Permite list e view quando:
    // - Usuário não autenticado (@request.auth.id = "")
    // - Ou perfil for gestor (@request.auth.role = "gestor")
    // - Ou setor for o mesmo (@request.auth.sector = sector)
    // - Ou o usuário logado for o responsável (assignee = @request.auth.id)
    const tasks = app.findCollectionByNameOrId('tasks')
    const tasksRule =
      '@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector || assignee = @request.auth.id'

    tasks.listRule = tasksRule
    tasks.viewRule = tasksRule
    app.save(tasks)
  },
  (app) => {
    try {
      const appointments = app.findCollectionByNameOrId('appointments')
      const oldRule =
        '@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector'
      appointments.listRule = oldRule
      appointments.viewRule = oldRule
      app.save(appointments)

      const tasks = app.findCollectionByNameOrId('tasks')
      tasks.listRule = oldRule
      tasks.viewRule = oldRule
      app.save(tasks)
    } catch (_) {}
  },
)
