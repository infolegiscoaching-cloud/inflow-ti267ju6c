migrate(
  (app) => {
    const tasksCol = app.findCollectionByNameOrId('tasks')

    // 1. is_postponed: flag se a tarefa já foi adiada
    if (!tasksCol.fields.getByName('is_postponed')) {
      tasksCol.fields.add(
        new BoolField({
          name: 'is_postponed',
        }),
      )
    }

    // 2. postpone_count: contador de quantas vezes a tarefa foi adiada
    if (!tasksCol.fields.getByName('postpone_count')) {
      tasksCol.fields.add(
        new NumberField({
          name: 'postpone_count',
          onlyInt: true,
        }),
      )
    }

    // 3. postpone_reason: motivo do adiamento mais recente
    if (!tasksCol.fields.getByName('postpone_reason')) {
      tasksCol.fields.add(
        new TextField({
          name: 'postpone_reason',
        }),
      )
    }

    // 4. original_deadline: prazo original antes de adiamentos
    if (!tasksCol.fields.getByName('original_deadline')) {
      tasksCol.fields.add(
        new DateField({
          name: 'original_deadline',
        }),
      )
    }

    // 5. postponed_at: data/hora em que ocorreu o último adiamento
    if (!tasksCol.fields.getByName('postponed_at')) {
      tasksCol.fields.add(
        new DateField({
          name: 'postponed_at',
        }),
      )
    }

    // 6. postponed_by: quem adiou a tarefa
    if (!tasksCol.fields.getByName('postponed_by')) {
      tasksCol.fields.add(
        new RelationField({
          name: 'postponed_by',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        }),
      )
    }

    // 7. has_dependency: flag se a tarefa depende de terceiro
    if (!tasksCol.fields.getByName('has_dependency')) {
      tasksCol.fields.add(
        new BoolField({
          name: 'has_dependency',
        }),
      )
    }

    // 8. dependency_user: colaborador responsável pela dependência
    if (!tasksCol.fields.getByName('dependency_user')) {
      tasksCol.fields.add(
        new RelationField({
          name: 'dependency_user',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        }),
      )
    }

    // 9. dependency_message: o que ele precisa liberar/fazer
    if (!tasksCol.fields.getByName('dependency_message')) {
      tasksCol.fields.add(
        new TextField({
          name: 'dependency_message',
        }),
      )
    }

    // 10. dependency_status: 'pendente' ou 'resolvido'
    if (!tasksCol.fields.getByName('dependency_status')) {
      tasksCol.fields.add(
        new SelectField({
          name: 'dependency_status',
          values: ['pendente', 'resolvido'],
          maxSelect: 1,
        }),
      )
    }

    // 11. dependency_history: histórico de dependências comunicadas e resolvidas
    if (!tasksCol.fields.getByName('dependency_history')) {
      tasksCol.fields.add(
        new JSONField({
          name: 'dependency_history',
        }),
      )
    }

    // 12. dependency_communicated_at: quando a dependência foi registrada/comunicada
    if (!tasksCol.fields.getByName('dependency_communicated_at')) {
      tasksCol.fields.add(
        new DateField({
          name: 'dependency_communicated_at',
        }),
      )
    }

    app.save(tasksCol)
  },
  (app) => {
    const tasksCol = app.findCollectionByNameOrId('tasks')
    const fieldsToRemove = [
      'is_postponed',
      'postpone_count',
      'postpone_reason',
      'original_deadline',
      'postponed_at',
      'postponed_by',
      'has_dependency',
      'dependency_user',
      'dependency_message',
      'dependency_status',
      'dependency_history',
      'dependency_communicated_at',
    ]

    for (let i = 0; i < fieldsToRemove.length; i++) {
      const field = tasksCol.fields.getByName(fieldsToRemove[i])
      if (field) {
        tasksCol.fields.remove(field)
      }
    }

    app.save(tasksCol)
  },
)
