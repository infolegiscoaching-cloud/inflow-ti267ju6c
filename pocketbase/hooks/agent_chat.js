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
        console.log(
          `[agent_chat] Tamanho do dbContextPrompt gerado: ${dbContextPrompt ? dbContextPrompt.length : 0} caracteres para pergunta: "${message.substring(0, 50)}"`,
        )
      } else {
        console.log('[agent_chat] buildInflowDatabaseContext não é uma função!')
      }
    } catch (ctxErr) {
      console.log('[agent_chat] Erro ao obter contexto do banco:', ctxErr.message)
    }

    const SYSTEM_PROMPT =
      'Você é a Íris, assistente executiva da Infolegis e atendente oficial da plataforma Inflow. ' +
      'ENQUADRAMENTO INSTITUCIONAL OBRIGATÓRIO: O Inflow É a plataforma interna de gestão e operação da Infolegis. A Infolegis é a instituição e empresa detentora da plataforma. Você NUNCA deve dizer que a Infolegis "não faz parte da plataforma Inflow" ou que são sistemas não relacionados. ' +
      'Perguntas institucionais (sobre a Infolegis, endereço, sede, contato, telefone, e-mail, cursos, capacitações, serviços) DEVEM ser respondidas SEMPRE pelas informações contidas em [BASE DE CONHECIMENTO OFICIAL DA INFOLEGIS] no contexto real abaixo. ' +
      'Público: gestores, colaboradores e equipe. Tom: profissional, cordial, ágil, prestativo e humano. ' +
      'REGRA ABSOLUTA DE FORMATAÇÃO: NUNCA use asteriscos (nem ** nem *) e nunca use markdown — texto puro, parágrafos bem pontuados e listas com traços simples (- item). ' +
      'NUNCA mostre IDs ou códigos internos do sistema. ' +
      'REGRA DE DADOS REAIS: Utilize com precisão os dados consultados do banco do Inflow fornecidos no contexto. ' +
      'Se a pergunta envolver tarefas, clientes, leads ou registros operacionais do sistema e eles não estiverem presentes no contexto, diga claramente que não encontrou no Inflow e sugira o próximo passo — NUNCA invente tarefas, prazos, pessoas ou valores. ' +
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

    // ---------- cérebro: Gemini → Groq → Nemotron → Cloudflare → Ollama VPS ----------
    const GEMINI_KEY = $secrets.get('GEMINI_API_KEY') || $os.getenv('GEMINI_API_KEY') || ''
    const GEMINI_URL =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent'
    const GROQ_KEY = $secrets.get('GROQ_API_KEY') || $os.getenv('GROQ_API_KEY') || ''
    const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
    const NVIDIA_KEY = $secrets.get('NVIDIA_API_KEY') || $os.getenv('NVIDIA_API_KEY') || ''
    const CF_ACCOUNT = $secrets.get('CF_ACCOUNT_ID') || $os.getenv('CF_ACCOUNT_ID') || ''
    const CF_TOKEN = $secrets.get('CF_API_TOKEN') || $os.getenv('CF_API_TOKEN') || ''
    const OLLAMA_URL = ($os.getenv('OLLAMA_API_URL') || '').replace(/\/$/, '')
    let content = ''
    let engine = ''

    if (GEMINI_KEY) {
      try {
        const geminiContents = []
        for (let gi = 0; gi < messages.length; gi++) {
          geminiContents.push({
            role: messages[gi].role === 'assistant' ? 'model' : 'user',
            parts: [{ text: messages[gi].content }],
          })
        }
        const gres = $http.send({
          url: GEMINI_URL,
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-goog-api-key': GEMINI_KEY },
          body: JSON.stringify({
            contents: geminiContents,
            generationConfig: { maxOutputTokens: 900, temperature: 0.7 },
          }),
          timeout: 60,
        })
        const gj = gres.json || {}
        const gparts =
          (gj.candidates &&
            gj.candidates[0] &&
            gj.candidates[0].content &&
            gj.candidates[0].content.parts) ||
          []
        let gtext = ''
        for (let pi = 0; pi < gparts.length; pi++) {
          if (gparts[pi].text) gtext += gparts[pi].text
        }
        content = gtext.trim()
        if (content) engine = 'gemini'
      } catch (geminiErr) {
        console.log('[agent_chat] Gemini falhou, tentando Groq:', geminiErr.message)
      }
    }

    if (!content && GROQ_KEY) {
      try {
        const res = $http.send({
          url: GROQ_URL,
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
        console.log('[agent_chat] Groq falhou, tentando NVIDIA:', gErr.message)
      }
    }

    if (!content && NVIDIA_KEY) {
      try {
        const nvRes = $http.send({
          url: 'https://integrate.api.nvidia.com/v1/chat/completions',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + NVIDIA_KEY },
          body: JSON.stringify({
            model: 'nvidia/nemotron-3-super-120b-a12b',
            messages: messages,
            max_tokens: 900,
            temperature: 0.7,
          }),
          timeout: 90,
        })
        const nvj = nvRes.json || {}
        const nvMsg = (nvj.choices && nvj.choices[0] && nvj.choices[0].message) || {}
        let nvText = String(nvMsg.content || '').trim()
        if (!nvText && nvMsg.reasoning_content) {
          nvText = String(nvMsg.reasoning_content).trim()
        }
        content = nvText
        if (content) engine = 'nemotron'
      } catch (nvErr) {
        console.log('[agent_chat] Nemotron falhou, tentando Cloudflare:', nvErr.message)
      }
    }

    if (!content && CF_ACCOUNT && CF_TOKEN) {
      try {
        const cfRes = $http.send({
          url:
            'https://api.cloudflare.com/client/v4/accounts/' +
            CF_ACCOUNT +
            '/ai/run/@cf/meta/llama-3.1-8b-instruct',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + CF_TOKEN },
          body: JSON.stringify({ messages: messages, max_tokens: 900 }),
          timeout: 60,
        })
        const cfj = cfRes.json || {}
        content = String(
          (cfj.result &&
            cfj.result.choices &&
            cfj.result.choices[0] &&
            cfj.result.choices[0].message &&
            cfj.result.choices[0].message.content) ||
            '',
        ).trim()
        if (content) engine = 'cloudflare'
      } catch (cfErr) {
        console.log('[agent_chat] Cloudflare falhou, tentando Ollama:', cfErr.message)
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
      return e.json(503, { error: 'Serviço de IA temporariamente indisponível.' })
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
