routerAdd('POST', '/backend/v1/agent-chat', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const message = (body.message || '').trim()
    if (!message) {
      return e.badRequestError('A mensagem é obrigatória.')
    }

    // Identify user: from e.auth?.id or fallback to Ricardo Gestor's id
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

    const conv = $ai.agent('inflow-assistant').getOrCreateConversation({
      user_id: userId,
      id: body.conversation_id || null,
      title: message.substring(0, 40),
    })

    const iter = $ai.agent('inflow-assistant').chat({
      user_id: userId,
      conversation_id: conv.id,
      message: message,
      stream: true,
    })

    e.response.header().set('Content-Type', 'text/event-stream')
    e.response.header().set('Cache-Control', 'no-cache')
    e.response.header().set('X-Conversation-Id', conv.id)
    $response.stream(e, iter)
  } catch (err) {
    if (err instanceof SkipAiConfigError) {
      return e.json(503, { error: 'Serviço de IA temporariamente indisponível.' })
    }
    if (err instanceof SkipAiAgentsError) {
      const status = err.status || 500
      return e.json(status, {
        error: status >= 500 ? 'Falha na execução do agente de IA.' : err.message,
      })
    }
    if (err instanceof SkipAiError) {
      const status = err.status || 502
      return e.json(status, {
        error: status >= 500 ? 'Serviço de IA temporariamente indisponível.' : err.message,
      })
    }
    return e.json(500, { error: err.message || 'Erro interno no chat com o agente.' })
  }
})
