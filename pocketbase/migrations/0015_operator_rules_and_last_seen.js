migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    // 1. Ajustar deleteRule para permitir que gestores excluam qualquer usuário (exceto ele próprio)
    // Gestor autenticado pode deletar qualquer usuário desde que id != @request.auth.id
    users.deleteRule =
      '@request.auth.id != "" && @request.auth.role = "gestor" && id != @request.auth.id'

    // 2. Adicionar campo date 'last_seen' para rastreamento de status online real (heartbeat)
    if (!users.fields.getByName('last_seen')) {
      users.fields.add(
        new DateField({
          name: 'last_seen',
          required: false,
        }),
      )
    }

    app.save(users)
  },
  (app) => {
    try {
      const users = app.findCollectionByNameOrId('_pb_users_auth_')
      users.deleteRule = 'id = @request.auth.id'
      const field = users.fields.getByName('last_seen')
      if (field) {
        users.fields.remove(field)
      }
      app.save(users)
    } catch (_) {}
  },
)
