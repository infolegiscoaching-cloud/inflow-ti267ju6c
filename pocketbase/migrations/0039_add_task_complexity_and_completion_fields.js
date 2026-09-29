migrate(
  (app) => {
    const tasksCol = app.findCollectionByNameOrId('tasks')

    // 1. completion_description: o que foi feito e resultado obtido
    if (!tasksCol.fields.getByName('completion_description')) {
      tasksCol.fields.add(
        new TextField({
          name: 'completion_description',
        }),
      )
    }

    // 2. completion_history: histórico de conclusões/edições/ajustes
    if (!tasksCol.fields.getByName('completion_history')) {
      tasksCol.fields.add(
        new JSONField({
          name: 'completion_history',
        }),
      )
    }

    // 3. completed_at: data/hora da conclusão
    if (!tasksCol.fields.getByName('completed_at')) {
      tasksCol.fields.add(
        new DateField({
          name: 'completed_at',
        }),
      )
    }

    // 4. completed_by: quem concluiu
    if (!tasksCol.fields.getByName('completed_by')) {
      tasksCol.fields.add(
        new RelationField({
          name: 'completed_by',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        }),
      )
    }

    // 5. complexity_level: baixa, media, alta, muito_alta
    if (!tasksCol.fields.getByName('complexity_level')) {
      tasksCol.fields.add(
        new SelectField({
          name: 'complexity_level',
          values: ['baixa', 'media', 'alta', 'muito_alta'],
          maxSelect: 1,
        }),
      )
    }

    // 6. complexity_score: pontuação numérica
    if (!tasksCol.fields.getByName('complexity_score')) {
      tasksCol.fields.add(
        new NumberField({
          name: 'complexity_score',
        }),
      )
    }

    // 7. complexity_reason: justificativa transparente do agente de IA
    if (!tasksCol.fields.getByName('complexity_reason')) {
      tasksCol.fields.add(
        new TextField({
          name: 'complexity_reason',
        }),
      )
    }

    // 8. is_suspicious: flag booleana se a IA ou o sistema sinalizou
    if (!tasksCol.fields.getByName('is_suspicious')) {
      tasksCol.fields.add(
        new BoolField({
          name: 'is_suspicious',
        }),
      )
    }

    // 9. suspicion_flags: array/json com flags (ex: fragment_detected, unreal_time, trivial_task, title_similarity)
    if (!tasksCol.fields.getByName('suspicion_flags')) {
      tasksCol.fields.add(
        new JSONField({
          name: 'suspicion_flags',
        }),
      )
    }

    // 10. suspicion_reason: detalhamento das suspeitas
    if (!tasksCol.fields.getByName('suspicion_reason')) {
      tasksCol.fields.add(
        new TextField({
          name: 'suspicion_reason',
        }),
      )
    }

    // 11. manager_review_status: pendente, mantido, ajustado, questionado
    if (!tasksCol.fields.getByName('manager_review_status')) {
      tasksCol.fields.add(
        new SelectField({
          name: 'manager_review_status',
          values: ['pendente', 'mantido', 'ajustado', 'questionado'],
          maxSelect: 1,
        }),
      )
    }

    // 12. manager_question: pergunta ou questionamento feito pelo gestor ao colaborador
    if (!tasksCol.fields.getByName('manager_question')) {
      tasksCol.fields.add(
        new TextField({
          name: 'manager_question',
        }),
      )
    }

    // 13. manager_review_notes: anotações do gestor na auditoria
    if (!tasksCol.fields.getByName('manager_review_notes')) {
      tasksCol.fields.add(
        new TextField({
          name: 'manager_review_notes',
        }),
      )
    }

    // 14. reviewed_by: id do gestor que auditou
    if (!tasksCol.fields.getByName('reviewed_by')) {
      tasksCol.fields.add(
        new RelationField({
          name: 'reviewed_by',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        }),
      )
    }

    // 15. reviewed_at: data da revisão do gestor
    if (!tasksCol.fields.getByName('reviewed_at')) {
      tasksCol.fields.add(
        new DateField({
          name: 'reviewed_at',
        }),
      )
    }

    app.save(tasksCol)
  },
  (app) => {
    const tasksCol = app.findCollectionByNameOrId('tasks')
    const fieldsToRemove = [
      'completion_description',
      'completion_history',
      'completed_at',
      'completed_by',
      'complexity_level',
      'complexity_score',
      'complexity_reason',
      'is_suspicious',
      'suspicion_flags',
      'suspicion_reason',
      'manager_review_status',
      'manager_question',
      'manager_review_notes',
      'reviewed_by',
      'reviewed_at',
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
