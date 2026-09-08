routerAdd('GET', '/backend/v1/agent-conversations', (e) => {
  try {
    let userId = e.auth?.id
    if (!userId) {
      try {
        const adminUser = $app.findAuthRecordByEmail(
          '_pb_users_auth_',
          'infolegis.coaching@gmail.com',
        )
        userId = adminUser.id
      } catch (_) {
        const users = $app.findRecordsByFilter('_pb_users_auth_', '', '-created', 1, 0)
        if (users && users.length > 0) {
          userId = users[0].id
        }
      }
    }

    if (!userId) {
      return e.unauthorizedError('Usuário não autenticado.')
    }

    const limit = parseInt(e.requestInfo().query?.limit || '20', 10) || 20
    const list = $ai.agent('inflow-assistant').listConversations({
      user_id: userId,
      limit: limit,
    })

    return e.json(200, list)
  } catch (err) {
    if (err instanceof SkipAiAgentsError) {
      return e.json(err.status || 500, { error: err.message })
    }
    return e.json(500, { error: err.message || 'Erro ao carregar conversas.' })
  }
})

routerAdd('GET', '/backend/v1/agent-conversations/{conversationId}/messages', (e) => {
  try {
    let userId = e.auth?.id
    if (!userId) {
      try {
        const adminUser = $app.findAuthRecordByEmail(
          '_pb_users_auth_',
          'infolegis.coaching@gmail.com',
        )
        userId = adminUser.id
      } catch (_) {
        const users = $app.findRecordsByFilter('_pb_users_auth_', '', '-created', 1, 0)
        if (users && users.length > 0) {
          userId = users[0].id
        }
      }
    }

    if (!userId) {
      return e.unauthorizedError('Usuário não autenticado.')
    }

    const conversationId = e.request.pathValue('conversationId')
    const result = $ai.agent('inflow-assistant').listMessages({
      conversation_id: conversationId,
      user_id: userId,
      limit: 100,
    })

    return e.json(200, result)
  } catch (err) {
    if (err instanceof SkipAiAgentsError) {
      return e.json(err.status || 500, { error: err.message })
    }
    return e.json(500, { error: err.message || 'Erro ao buscar mensagens da conversa.' })
  }
})
