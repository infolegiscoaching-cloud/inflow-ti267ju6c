migrate(
  (app) => {
    const tasksCol = app.findCollectionByNameOrId('tasks')

    // Campo de prioridade em 4 níveis: Urgente / Alta / Média / Baixa
    if (!tasksCol.fields.getByName('priority')) {
      tasksCol.fields.add(
        new SelectField({
          name: 'priority',
          values: ['Urgente', 'Alta', 'Média', 'Baixa'],
          maxSelect: 1,
        }),
      )
    }

    // Salva primeiro para a coluna existir no banco antes do backfill
    app.save(tasksCol)

    // Backfill idempotente: tarefas existentes assumem "Média"
    app
      .db()
      .newQuery("UPDATE tasks SET priority = 'Média' WHERE priority IS NULL OR priority = ''")
      .execute()
  },
  (app) => {
    const tasksCol = app.findCollectionByNameOrId('tasks')
    const field = tasksCol.fields.getByName('priority')
    if (field) {
      tasksCol.fields.remove(field)
      app.save(tasksCol)
    }
  },
)
