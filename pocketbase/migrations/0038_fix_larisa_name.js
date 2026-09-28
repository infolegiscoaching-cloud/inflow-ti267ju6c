migrate(
  (app) => {
    try {
      const user = app.findFirstRecordByData('users', 'email', 'infolegis.larisa@gmail.com')
      if (user && user.getString('name') === 'LArisa Lorrayne') {
        user.set('name', 'Larisa Lorrayne')
        app.save(user)
      }
    } catch (_) {
      // Caso o e-mail não seja encontrado, tenta por nome
      try {
        const user = app.findFirstRecordByData('users', 'name', 'LArisa Lorrayne')
        if (user) {
          user.set('name', 'Larisa Lorrayne')
          app.save(user)
        }
      } catch (_) {}
    }
  },
  (app) => {
    try {
      const user = app.findFirstRecordByData('users', 'email', 'infolegis.larisa@gmail.com')
      if (user && user.getString('name') === 'Larisa Lorrayne') {
        user.set('name', 'LArisa Lorrayne')
        app.save(user)
      }
    } catch (_) {}
  },
)
