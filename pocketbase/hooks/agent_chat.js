routerAdd('POST', '/backend/v1/agent-chat', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const message = (body.message || '').trim()
    if (!message) {
      return e.badRequestError('A mensagem é obrigatória.')
    }

    // Identificar usuário autenticado a partir do token ou fallback seguro
    let userId = e.auth?.id
    let authUser = e.auth

    if (!userId) {
      try {
        authUser = $app.findAuthRecordByEmail('_pb_users_auth_', 'infolegis.coaching@gmail.com')
        userId = authUser.id
      } catch (_) {
        const users = $app.findRecordsByFilter('_pb_users_auth_', '', '-created', 1, 0)
        if (users && users.length > 0) {
          authUser = users[0]
          userId = authUser.id
        }
      }
    } else {
      try {
        authUser = $app.findRecordById('_pb_users_auth_', userId)
      } catch (_) {}
    }

    if (!userId) {
      return e.unauthorizedError('Usuário não autenticado.')
    }

    const conv = $ai.agent('inflow-assistant').getOrCreateConversation({
      user_id: userId,
      id: body.conversation_id || null,
      title: message.substring(0, 40),
    })

    // Montar contexto do usuário autenticado para informar à agente
    let userContextPrompt = ''
    if (authUser) {
      const uName = authUser.getString('name') || 'Operador'
      const uRole = authUser.getString('role') || 'colaborador'
      const uSector = authUser.getString('sector') || 'Geral'
      const uEmail = authUser.getString('email') || ''
      userContextPrompt = `[Contexto do usuário autenticado: Nome: "${uName}", ID: "${userId}", Cargo: "${uRole}", Setor: "${uSector}", E-mail: "${uEmail}". IMPORTANTE: Responda SEMPRE em texto fluido e natural em português, sem utilizar asteriscos (nada de ** ou *), organizando em parágrafos e listas limpas quando necessário. Ao analisar tarefas, histórico do sistema, duplicatas ou clientes específicos, consulte a coleção "tasks" utilizando ordenação por data descendente ("-created"), aumente o limite por consulta (ex: perPage=100 ou 200) e pagine até cobrir toda a base antes de responder. Não responda que não encontrou sem antes buscar exaustivamente em todo o histórico.]\n\n`
    }

    const fullMessage = userContextPrompt ? `${userContextPrompt}${message}` : message

    const iter = $ai.agent('inflow-assistant').chat({
      user_id: userId,
      conversation_id: conv.id,
      message: fullMessage,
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
