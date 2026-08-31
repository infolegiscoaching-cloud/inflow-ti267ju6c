migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    const newUsers = [
      // Fiscal
      {
        email: 'mariana.fiscal@example.com',
        name: 'Mariana Fiscal',
        role: 'colaborador',
        sector: 'Fiscal',
      },
      {
        email: 'gabriel.fiscal@example.com',
        name: 'Gabriel Santos',
        role: 'colaborador',
        sector: 'Fiscal',
      },
      // Contábil
      {
        email: 'fernando.contabil@example.com',
        name: 'Fernando Contábil',
        role: 'colaborador',
        sector: 'Contábil',
      },
      {
        email: 'juliana.contabil@example.com',
        name: 'Juliana Lima',
        role: 'colaborador',
        sector: 'Contábil',
      },
      // RH
      {
        email: 'patricia.rh@example.com',
        name: 'Patrícia RH',
        role: 'colaborador',
        sector: 'RH',
      },
      {
        email: 'lucas.rh@example.com',
        name: 'Lucas Mendes',
        role: 'colaborador',
        sector: 'RH',
      },
    ]

    for (const u of newUsers) {
      try {
        const existing = app.findAuthRecordByEmail('_pb_users_auth_', u.email)
        existing.set('name', u.name)
        existing.set('role', u.role)
        existing.set('sector', u.sector)
        app.save(existing)
      } catch (_) {
        const record = new Record(users)
        record.setEmail(u.email)
        record.setPassword('Skip@Pass')
        record.setVerified(true)
        record.set('name', u.name)
        record.set('role', u.role)
        record.set('sector', u.sector)
        app.save(record)
      }
    }
  },
  (app) => {
    // down logic
  },
)
