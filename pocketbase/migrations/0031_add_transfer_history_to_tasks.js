migrate(
  (app) => {
    // Campo transfer_history (JSON): histórico de transferências de tarefa entre colaboradores.
    // Grava QUEM transferiu, PARA QUEM e QUANDO — a transferência atualiza o registro existente,
    // nunca cria uma nova tarefa (checklist, prioridade e histórico permanecem intactos).
    const tasks = app.findCollectionByNameOrId('tasks')
    if (!tasks.fields.getByName('transfer_history')) {
      tasks.fields.add(
        new JSONField({
          name: 'transfer_history',
          required: false,
        }),
      )
    }
    app.save(tasks)
  },
  (app) => {
    const tasks = app.findCollectionByNameOrId('tasks')
    if (tasks.fields.getByName('transfer_history')) {
      tasks.fields.removeByName('transfer_history')
    }
    app.save(tasks)
  },
)
