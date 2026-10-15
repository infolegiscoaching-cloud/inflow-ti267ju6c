migrate(
  (app) => {
    const tasks = app.findCollectionByNameOrId('tasks')

    // updateRule:
    // Permite que:
    // 1. Gestores atualizem qualquer tarefa (@request.auth.role = "gestor")
    // 2. Colaboradores responsáveis atualizem suas tarefas (assignee = @request.auth.id)
    // 3. Colaboradores assumam tarefas disponíveis sem responsável
    //    (no PB, a updateRule valida os valores propostos; para permitir a transição de "Disponível"
    //    para "A Fazer" atribuindo para o próprio colaborador, checamos também @request.body.assignee = @request.auth.id)
    tasks.updateRule =
      '@request.auth.id != "" && (assignee = @request.auth.id || @request.auth.role = "gestor" || status = "Disponível" || assignee = null || assignee = "" || @request.body.assignee = @request.auth.id)'

    app.save(tasks)
  },
  (app) => {
    try {
      const tasks = app.findCollectionByNameOrId('tasks')
      tasks.updateRule =
        '@request.auth.id != "" && (assignee = @request.auth.id || @request.auth.role = "gestor" || status = "Disponível" || assignee = null || assignee = "")'
      app.save(tasks)
    } catch (_) {}
  },
)
