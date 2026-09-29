migrate(
  (app) => {
    // Normalizar registros na coleção 'tasks':
    // Se completion_history for null, undefined, vazio ou string corrompida,
    // ajustar para '[]' (array JSON válido serializado).
    // Fazer o mesmo para suspicion_flags e dependency_history.
    try {
      app
        .db()
        .newQuery(`
        UPDATE tasks
        SET completion_history = '[]'
        WHERE completion_history IS NULL
           OR completion_history = ''
           OR json_valid(completion_history) = 0
      `)
        .execute()
    } catch (err) {
      console.warn('Aviso ao normalizar completion_history via json_valid:', err)
      // Fallback sem json_valid caso a função SQLite não esteja disponível
      try {
        app
          .db()
          .newQuery(`
          UPDATE tasks
          SET completion_history = '[]'
          WHERE completion_history IS NULL
             OR completion_history = ''
        `)
          .execute()
      } catch (_) {}
    }

    try {
      app
        .db()
        .newQuery(`
        UPDATE tasks
        SET suspicion_flags = '[]'
        WHERE suspicion_flags IS NULL
           OR suspicion_flags = ''
           OR json_valid(suspicion_flags) = 0
      `)
        .execute()
    } catch (_) {
      try {
        app
          .db()
          .newQuery(`
          UPDATE tasks
          SET suspicion_flags = '[]'
          WHERE suspicion_flags IS NULL
             OR suspicion_flags = ''
        `)
          .execute()
      } catch (_) {}
    }

    try {
      app
        .db()
        .newQuery(`
        UPDATE tasks
        SET dependency_history = '[]'
        WHERE dependency_history IS NULL
           OR dependency_history = ''
           OR json_valid(dependency_history) = 0
      `)
        .execute()
    } catch (_) {
      try {
        app
          .db()
          .newQuery(`
          UPDATE tasks
          SET dependency_history = '[]'
          WHERE dependency_history IS NULL
             OR dependency_history = ''
        `)
          .execute()
      } catch (_) {}
    }
  },
  (app) => {
    // Reversão não é necessária pois '[]' é compatível e neutro
  },
)
