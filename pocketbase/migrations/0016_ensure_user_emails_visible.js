migrate(
  (app) => {
    // 1. Atualizar emailVisibility para true nos registros existentes de usuários
    app.db().newQuery('UPDATE users SET emailVisibility = 1 WHERE emailVisibility = 0').execute()

    // 2. Definir regra pública ou autenticada de emailVisibility se necessário no collection schema
  },
  (app) => {
    // rollback
  },
)
