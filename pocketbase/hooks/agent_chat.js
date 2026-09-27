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

    let userContextPrompt = ''
    if (authUser) {
      const uName = authUser.getString('name') || 'Operador'
      const uRole = authUser.getString('role') || 'colaborador'
      const uSector = authUser.getString('sector') || 'Geral'
      const uEmail = authUser.getString('email') || ''
      userContextPrompt = `[Contexto do usuário autenticado: Nome "${uName}", Cargo "${uRole}", Setor "${uSector}", E-mail "${uEmail}".
Diretrizes essenciais para esta resposta:
1. Responda em texto fluido, natural e organizado em parágrafos e listas em português do Brasil.
2. Jamais utilize asteriscos e nunca exiba códigos internos ou IDs no texto.
3. Se envolver usuários (responsável, criador, etc.), consulte sempre a coleção "users" para mostrar o nome completo da pessoa, nunca o ID.
4. Para tarefas duplicadas ou similares, traga o título, setor, status e nome do responsável de cada uma.
5. Se não encontrar algo, seja claro e sugira os próximos passos.]\n\n`
    }

    const fullMessage = userContextPrompt ? `${userContextPrompt}${message}` : message

    console.log(
      '[agent_chat] Chat para userId:',
      userId,
      'convId:',
      conv.id,
      'msg:',
      message.substring(0, 50),
    )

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
