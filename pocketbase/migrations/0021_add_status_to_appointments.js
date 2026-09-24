migrate(
  (app) => {
    const appointments = app.findCollectionByNameOrId('appointments')

    // 1. Adicionar campo 'status' caso ainda não exista
    if (!appointments.fields.getByName('status')) {
      appointments.fields.add(
        new SelectField({
          name: 'status',
          required: false,
          values: ['Pendente', 'Finalizado', 'Adiado'],
          maxSelect: 1,
        }),
      )
    }

    // 2. Definir regras de acesso e atualização:
    // list/view: mantém visibilidade ampla (@request.auth.id = "" || @request.auth.role = "gestor" || sector = @request.auth.sector || assignee = @request.auth.id || created_by = @request.auth.id)
    // create: usuários autenticados (ou todos no fluxo da app)
    // update: o colaborador só altera compromissos próprios (atribuídos a ele ou criados por ele) ou se for gestor (@request.auth.id != "" && (@request.auth.role = "gestor" || assignee = @request.auth.id || created_by = @request.auth.id))
    // delete: gestor ou criador/atribuído
    appointments.updateRule =
      '@request.auth.id != "" && (@request.auth.role = "gestor" || assignee = @request.auth.id || created_by = @request.auth.id)'

    // Adicionar índice para o status para consultas performáticas
    appointments.addIndex('idx_appointments_status', false, 'status', '')

    app.save(appointments)

    // Preencher compromissos existentes sem status como 'Pendente'
    app
      .db()
      .newQuery("UPDATE appointments SET status = 'Pendente' WHERE status IS NULL OR status = ''")
      .execute()
  },
  (app) => {
    try {
      const appointments = app.findCollectionByNameOrId('appointments')
      appointments.removeIndex('idx_appointments_status')
      const statusField = appointments.fields.getByName('status')
      if (statusField) {
        appointments.fields.remove(statusField)
      }
      appointments.updateRule = ''
      app.save(appointments)
    } catch (_) {}
  },
)
