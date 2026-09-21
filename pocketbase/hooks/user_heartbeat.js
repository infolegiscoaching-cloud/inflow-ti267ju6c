routerAdd(
  'POST',
  '/backend/v1/heartbeat',
  (e) => {
    try {
      const authRecord = e.auth
      if (!authRecord) {
        return e.unauthorizedError('Usuário não autenticado.')
      }

      const nowIso = new Date().toISOString().replace('T', ' ').substring(0, 19) + 'Z'
      authRecord.set('last_seen', nowIso)
      $app.save(authRecord)

      return e.json(200, {
        success: true,
        user_id: authRecord.id,
        last_seen: nowIso,
      })
    } catch (err) {
      return e.json(500, { error: err.message || 'Erro ao registrar heartbeat.' })
    }
  },
  $apis.requireAuth(),
)
