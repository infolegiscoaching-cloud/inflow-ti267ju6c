// ============================================================
// AGENT CHAT (INFLOW) — cérebro Groq (grátis) + fallback Ollama VPS
// POST /backend/v1/agent-chat {message, conversation_id?}
// Mantém o CONTRATO com o frontend: SSE com eventos chunk/citations/done
// + header X-Conversation-Id. Histórico persistido em agent_messages.
// ============================================================

routerAdd('POST', '/backend/v1/agent-chat', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const message = String(body.message || '').trim()
    if (!message) return e.badRequestError('A mensagem é obrigatória.')

    // usuário autenticado (fallback seguro pro admin)
    let authUser = e.auth
    let userId = e.auth && e.auth.id
    if (!userId) {
      try {
        authUser = $app.findAuthRecordByEmail('_pb_users_auth_', 'infolegis.coaching@gmail.com')
        userId = authUser.id
      } catch (_) {
        const users = $app.findRecordsByFilter('_pb_users_auth_', '', '-created', 1, 0)
        if (users && users.length > 0) {
          authUser = users[0]
          userId = users[0].id
        }
      }
    }
    if (!userId) return e.unauthorizedError('Usuário não autenticado.')

    // contexto do usuário logado (igual antes)
    let userContextPrompt = ''
    if (authUser) {
      const uName = authUser.getString('name') || 'Operador'
      const uRole = authUser.getString('role') || 'colaborador'
      const uSector = authUser.getString('sector') || 'Geral'
      userContextPrompt =
        '[Contexto do usuário autenticado: Nome "' +
        uName +
        '", Cargo "' +
        uRole +
        '", Setor "' +
        uSector +
        '". ' +
        'Responda em português do Brasil, fluido, sem asteriscos, sem IDs internos.]\n\n'
    }

    const msgCol = $app.findCollectionByNameOrId('agent_messages')
    let conversationId = String(body.conversation_id || '')
    if (!conversationId) {
      const conv = new Record(msgCol)
      conv.set('user', userId)
      conv.set('role', 'system')
      conv.set(
        'conversation_id',
        'conv_' + new Date().getTime() + '_' + Math.floor(Math.random() * 100000),
      )
      conv.set('content', 'Nova conversa: ' + message.substring(0, 60))
      $app.save(conv)
      conversationId = conv.getString('conversation_id')
    }

    const history = $app.findRecordsByFilter(
      'agent_messages',
      'conversation_id = "' + conversationId + '" && role != "system"',
      'created',
      30,
      0,
    )

    // Contexto enriquecido com consultas reais ao banco do Inflow (agente secretaria / iris)
    let dbContextPrompt = ''
    try {
      if (typeof buildInflowDatabaseContext === 'function') {
        dbContextPrompt = buildInflowDatabaseContext(message, {
          currentUser: authUser,
          sector: authUser ? authUser.getString('sector') : '',
          agent: 'secretaria',
        })
      }
    } catch (ctxErr) {
      console.log('[agent_chat] Erro ao obter contexto do banco:', ctxErr.message)
    }

    const SYSTEM_PROMPT =
      'Você é a Íris, assistente executiva e atendente oficial do sistema Inflow (gestão de equipe, tarefas, compromissos, checklists, chat interno). ' +
      'Público: gestores e colaboradores. Tom: profissional, cordial, ágil, prestativo e humano. ' +
      'REGRA ABSOLUTA DE FORMATAÇÃO: NUNCA use asteriscos (nem ** nem *) e nunca use markdown — texto puro, parágrafos bem pontuados e listas com traços simples (- item). ' +
      'NUNCA mostre IDs ou códigos internos do sistema. ' +
      'REGRA DE DADOS REAIS: Utilize com precisão os dados consultados do banco do Inflow fornecidos no contexto. ' +
      'Se a pergunta envolver dados do sistema e eles não estiverem presentes no contexto, diga claramente que não encontrou no Inflow e sugira o próximo passo — NUNCA invente tarefas, prazos, pessoas ou valores. ' +
      'Se a pergunta for sobre dados financeiros (devedores, contas a pagar/receber, cobranças), informe com clareza que esses dados pertencem ao sistema Financeiro e não ao Inflow. ' +
      'Se pedirem para criar ou agendar algo, registre a solicitação e oriente o passo a passo no sistema.'

    const messages = [{ role: 'system', content: SYSTEM_PROMPT }]
    if (userContextPrompt) messages.push({ role: 'system', content: userContextPrompt })
    if (dbContextPrompt) messages.push({ role: 'system', content: dbContextPrompt })
    for (let i = 0; i < history.length; i++) {
      messages.push({
        role: history[i].getString('role'),
        content: history[i].getString('content'),
      })
    }
    messages.push({ role: 'user', content: message })

    // ---------- cérebro ----------
    const GROQ_KEY = $secrets.get('GROQ_API_KEY') || $os.getenv('GROQ_API_KEY') || ''
    const OLLAMA_URL = ($os.getenv('OLLAMA_API_URL') || '').replace(/\/$/, '')
    let content = ''
    let engine = ''

    if (GROQ_KEY) {
      try {
        const res = $http.send({
          url: 'https://api.groq.com/openai/v1/chat/completions',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + GROQ_KEY },
          body: JSON.stringify({
            model: 'openai/gpt-oss-20b',
            messages: messages,
            max_tokens: 900,
            reasoning_effort: 'low',
            temperature: 0.7,
          }),
          timeout: 60,
        })
        const rj = res.json || {}
        content = String(
          (rj.choices && rj.choices[0] && rj.choices[0].message && rj.choices[0].message.content) ||
            '',
        ).trim()
        if (content) engine = 'groq'
      } catch (gErr) {
        console.log('[agent_chat] Groq falhou:', gErr.message)
      }
    }
    if (!content && OLLAMA_URL) {
      try {
        const res2 = $http.send({
          url: OLLAMA_URL + '/api/chat',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'qwen2.5:14b', messages: messages, stream: false }),
          timeout: 120,
        })
        const rj2 = res2.json || {}
        content = String((rj2.message && rj2.message.content) || '').trim()
        if (content) engine = 'ollama'
      } catch (oErr) {
        console.log('[agent_chat] Ollama falhou:', oErr.message)
      }
    }

    if (!content) {
      return e.json(503, { error: 'Serviço de IA temporariamente indisponível (Groq e Ollama).' })
    }

    // sanitização: sem asteriscos/markdown (regra da casa)
    content = content
      .replace(/\*\*/g, '')
      .replace(/\*(?!\s)/g, '')
      .replace(/^#{1,6}\s*/gm, '')

    // ---------- persistir ----------
    const um = new Record(msgCol)
    um.set('user', userId)
    um.set('conversation_id', conversationId)
    um.set('role', 'user')
    um.set('content', message)
    $app.save(um)

    const am = new Record(msgCol)
    am.set('user', userId)
    am.set('conversation_id', conversationId)
    am.set('role', 'assistant')
    am.set('content', content)
    am.set('engine', engine)
    $app.save(am)

    // ---------- SSE compatível com o frontend ----------
    const streamBlocks = []
    streamBlocks.push('event: chunk\ndata: ' + JSON.stringify({ content: content }) + '\n\n')
    streamBlocks.push(
      'event: done\ndata: ' +
        JSON.stringify({
          conversation_id: conversationId,
          message_id: 'groq_' + new Date().getTime(),
        }) +
        '\n\n',
    )
    let blockIdx = 0
    const customIter = {
      next: () => {
        if (blockIdx < streamBlocks.length) {
          const val = streamBlocks[blockIdx++]
          return { value: val, done: false }
        }
        return { done: true }
      },
    }
    e.response.header().set('Content-Type', 'text/event-stream')
    e.response.header().set('Cache-Control', 'no-cache')
    e.response.header().set('X-Conversation-Id', conversationId)
    $response.stream(e, customIter)
  } catch (err) {
    return e.json(500, { error: (err && err.message) || 'Erro interno no chat com o agente.' })
  }
})

// conversas do usuário (histórico)
routerAdd('GET', '/backend/v1/agent-conversations', (e) => {
  try {
    let userId = e.auth && e.auth.id
    if (!userId) {
      try {
        const adminUser = $app.findAuthRecordByEmail(
          '_pb_users_auth_',
          'infolegis.coaching@gmail.com',
        )
        userId = adminUser.id
      } catch (_) {
        const users = $app.findRecordsByFilter('_pb_users_auth_', '', '-created', 1, 0)
        if (users && users.length > 0) userId = users[0].id
      }
    }
    if (!userId) return e.unauthorizedError('Usuário não autenticado.')
    const limit = parseInt(String((e.requestInfo().query || {}).limit || '20'), 10) || 20
    const sys = $app.findRecordsByFilter(
      'agent_messages',
      'user = "' + userId + '" && role = "system"',
      '-created',
      limit,
      0,
    )
    const items = []
    for (let i = 0; i < sys.length; i++) {
      items.push({
        id: sys[i].getString('conversation_id'),
        title: sys[i].getString('content').replace('Nova conversa: ', ''),
        created: sys[i].getString('created'),
      })
    }
    return e.json(200, items)
  } catch (err) {
    return e.json(500, { error: (err && err.message) || 'Erro ao carregar conversas.' })
  }
})

// mensagens de uma conversa
routerAdd('GET', '/backend/v1/agent-conversations/{convId}/messages', (e) => {
  try {
    let userId = e.auth && e.auth.id
    if (!userId) {
      try {
        const adminUser = $app.findAuthRecordByEmail(
          '_pb_users_auth_',
          'infolegis.coaching@gmail.com',
        )
        userId = adminUser.id
      } catch (_) {}
    }
    if (!userId) return e.unauthorizedError('Usuário não autenticado.')
    const convId = e.request.pathValue('convId')
    const recs = $app.findRecordsByFilter(
      'agent_messages',
      'conversation_id = "' + convId + '" && role != "system"',
      'created',
      200,
      0,
    )
    const items = []
    for (let i = 0; i < recs.length; i++) {
      items.push({
        role: recs[i].getString('role'),
        content: recs[i].getString('content'),
        created: recs[i].getString('created'),
      })
    }
    return e.json(200, items)
  } catch (err) {
    return e.json(500, { error: (err && err.message) || 'Erro ao buscar mensagens.' })
  }
})
