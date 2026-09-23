migrate(
  (app) => {
    // 1. Atualizar regras da coleção tasks
    // O colaborador pode editar somente suas próprias tarefas (as atribuídas a ele)
    // O gestor mantém controle total (criar, editar qualquer tarefa, excluir)
    // Exclusão: APENAS gestor
    const tasks = app.findCollectionByNameOrId('tasks')

    // updateRule: usuário autenticado que seja o assignee da tarefa OU gestor
    tasks.updateRule =
      '@request.auth.id != "" && (assignee = @request.auth.id || @request.auth.role = "gestor")'

    // deleteRule: APENAS gestor
    tasks.deleteRule = '@request.auth.id != "" && @request.auth.role = "gestor"'

    app.save(tasks)

    // 2. Atualizar regras da coleção checklist_items
    // Apenas gestores criam ou deletam itens estruturais do checklist.
    // Update: permitido para gestor OU quando o usuário autenticado for o colaborador responsável pela conclusão/setor
    const checklistItems = app.findCollectionByNameOrId('checklist_items')

    checklistItems.createRule = '@request.auth.id != "" && @request.auth.role = "gestor"'
    checklistItems.deleteRule = '@request.auth.id != "" && @request.auth.role = "gestor"'
    checklistItems.updateRule =
      '@request.auth.id != "" && (@request.auth.role = "gestor" || @request.auth.sector = sector || completed_by = @request.auth.id)'

    app.save(checklistItems)
  },
  (app) => {
    try {
      const tasks = app.findCollectionByNameOrId('tasks')
      tasks.updateRule = '@request.auth.id != ""'
      tasks.deleteRule = '@request.auth.id != "" && @request.auth.role = "gestor"'
      app.save(tasks)
    } catch (_) {}

    try {
      const checklistItems = app.findCollectionByNameOrId('checklist_items')
      checklistItems.createRule = '@request.auth.id != "" && @request.auth.role = "gestor"'
      checklistItems.deleteRule = '@request.auth.id != "" && @request.auth.role = "gestor"'
      checklistItems.updateRule = '@request.auth.id != ""'
      app.save(checklistItems)
    } catch (_) {}
  },
)
