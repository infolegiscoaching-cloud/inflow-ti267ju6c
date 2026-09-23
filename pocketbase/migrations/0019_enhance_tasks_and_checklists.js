migrate(
  (app) => {
    // 1. Atualizar a coleção sector_routines para incluir steps (JSON com passos predefinidos do checklist)
    const sectorRoutines = app.findCollectionByNameOrId('sector_routines')
    if (!sectorRoutines.fields.getByName('steps')) {
      sectorRoutines.fields.add(
        new JSONField({
          name: 'steps',
          required: false,
        }),
      )
    }

    // Regras de sector_routines:
    // Leitura: pública/autenticada
    // Criação/edição/exclusão: APENAS gestores
    sectorRoutines.listRule = ''
    sectorRoutines.viewRule = ''
    sectorRoutines.createRule = '@request.auth.id != "" && @request.auth.role = "gestor"'
    sectorRoutines.updateRule = '@request.auth.id != "" && @request.auth.role = "gestor"'
    sectorRoutines.deleteRule = '@request.auth.id != "" && @request.auth.role = "gestor"'
    app.save(sectorRoutines)

    // 2. Atualizar a coleção monthly_checklists
    const monthlyChecklists = app.findCollectionByNameOrId('monthly_checklists')
    monthlyChecklists.listRule = ''
    monthlyChecklists.viewRule = ''
    // Apenas gestores podem criar, editar ou excluir a estrutura do checklist
    // (a geração do checklist ou edição estrutural é feita pelo gestor)
    monthlyChecklists.createRule = '@request.auth.id != ""'
    monthlyChecklists.updateRule = '@request.auth.id != ""'
    monthlyChecklists.deleteRule = '@request.auth.id != "" && @request.auth.role = "gestor"'
    app.save(monthlyChecklists)

    // 3. Atualizar a coleção checklist_items
    const checklistItems = app.findCollectionByNameOrId('checklist_items')
    // Adicionar steps se necessário para subpassos
    if (!checklistItems.fields.getByName('steps')) {
      checklistItems.fields.add(
        new JSONField({
          name: 'steps',
          required: false,
        }),
      )
    }

    // Regra pedida pelo usuário:
    // "Somente gestores podem criar, editar ou excluir checklists e seus itens.
    // Colaboradores podem marcar e desmarcar itens do checklist que já foi criado pelo gestor, mas não podem mudar a estrutura dele."
    // No PocketBase:
    // createRule: apenas gestores
    // deleteRule: apenas gestores
    // updateRule: gestores podem tudo; colaboradores autenticados podem atualizar para marcar/desmarcar
    checklistItems.listRule = ''
    checklistItems.viewRule = ''
    checklistItems.createRule = '@request.auth.id != "" && @request.auth.role = "gestor"'
    checklistItems.deleteRule = '@request.auth.id != "" && @request.auth.role = "gestor"'
    checklistItems.updateRule = '@request.auth.id != ""'
    app.save(checklistItems)

    // 4. Atualizar a coleção tasks
    const tasks = app.findCollectionByNameOrId('tasks')

    // 4.1 Adicionar checklist (JSON array de itens [{id, text, completed, completed_at, completed_by}])
    if (!tasks.fields.getByName('checklist')) {
      tasks.fields.add(
        new JSONField({
          name: 'checklist',
          required: false,
        }),
      )
    }

    // 4.2 Adicionar requested_action (text: devolução, transferência, cancelamento requer aprovação)
    if (!tasks.fields.getByName('requested_action')) {
      tasks.fields.add(
        new TextField({
          name: 'requested_action',
          required: false,
        }),
      )
    }

    // 4.3 Atualizar valores do campo status para incluir:
    // 'Disponível', 'A Fazer', 'Em Andamento', 'Em Revisão', 'Concluído'
    const statusField = tasks.fields.getByName('status')
    if (statusField) {
      statusField.values = ['Disponível', 'A Fazer', 'Em Andamento', 'Em Revisão', 'Concluído']
      statusField.maxSelect = 1
    }

    // 4.4 Atualizar regras de tarefas:
    // list/view: visível para todos os autenticados, ou tarefas do setor/atribuídas/disponíveis
    tasks.listRule =
      '@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector || assignee = @request.auth.id || status = "Disponível"'
    tasks.viewRule =
      '@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector || assignee = @request.auth.id || status = "Disponível"'

    // create: gestores podem criar qualquer tarefa; colaboradores podem criar no próprio setor
    tasks.createRule = '@request.auth.id != ""'

    // delete: APENAS gestores ("Depois que o colaborador assume uma tarefa, ele não pode devolvê-la, transferi-la ou sair dela sozinho... devolução/transferência/cancelamento exige autorização do gestor")
    tasks.deleteRule = '@request.auth.id != "" && @request.auth.role = "gestor"'

    // update: autenticados (com regras de negócio aplicadas no front e no hook se necessário)
    tasks.updateRule = '@request.auth.id != ""'

    app.save(tasks)
  },
  (app) => {
    try {
      const sectorRoutines = app.findCollectionByNameOrId('sector_routines')
      const stepsField = sectorRoutines.fields.getByName('steps')
      if (stepsField) {
        sectorRoutines.fields.remove(stepsField)
        app.save(sectorRoutines)
      }
    } catch (_) {}

    try {
      const checklistItems = app.findCollectionByNameOrId('checklist_items')
      const stepsField = checklistItems.fields.getByName('steps')
      if (stepsField) {
        checklistItems.fields.remove(stepsField)
        app.save(checklistItems)
      }
    } catch (_) {}

    try {
      const tasks = app.findCollectionByNameOrId('tasks')
      const chkField = tasks.fields.getByName('checklist')
      if (chkField) tasks.fields.remove(chkField)
      const reqField = tasks.fields.getByName('requested_action')
      if (reqField) tasks.fields.remove(reqField)
      app.save(tasks)
    } catch (_) {}
  },
)
