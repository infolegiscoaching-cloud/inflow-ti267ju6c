migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    const usersToSeed = [
      {
        email: 'infolegis.coaching@gmail.com',
        name: 'Ricardo Gestor',
        role: 'gestor',
        sector: 'Gestão',
        avatarSeed: 'ricardo',
      },
      {
        email: 'ana.marketing@example.com',
        name: 'Ana Silva',
        role: 'colaborador',
        sector: 'Marketing',
        avatarSeed: 'ana',
      },
      {
        email: 'bruno.marketing@example.com',
        name: 'Bruno Costa',
        role: 'colaborador',
        sector: 'Marketing',
        avatarSeed: 'bruno',
      },
      {
        email: 'carla.ti@example.com',
        name: 'Carla Souza',
        role: 'colaborador',
        sector: 'TI',
        avatarSeed: 'carla',
      },
    ]

    for (const u of usersToSeed) {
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
