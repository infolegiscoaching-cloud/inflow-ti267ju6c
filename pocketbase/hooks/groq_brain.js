// ============================================================
// GROQ BRAIN — cérebro Groq (grátis, ~500-930 tok/s) com
// fallback automático pro Ollama da VPS (também grátis).
// Substitui o consumo do agente pago do Skip nos fluxos:
//  - WhatsApp (whatsapp_webhook) — persona Agente Comercial
//  - Chat interno (agent_chat) — persona Secretária Infolegis
// Endpoints:
//  POST /backend/v1/groq/chat {message, conversation_id?, persona?}
//    → {ok, conversation_id, content}
//  GET  /backend/v1/groq/conversations?limit=20
//  GET  /backend/v1/groq/conversations/{id}/messages
// Regras JSVM: tudo inline (sem helpers top-level), $http.send,
// $secrets.get, $os.getenv. Groq é OpenAI-compatible.
// ============================================================

routerAdd('POST', '/backend/v1/groq/chat', (e) => {
  try {
    const auth = e.auth
    if (!auth) return e.unauthorizedError('Autenticação necessária.')
    const body = e.requestInfo().body || {}
    const message = String(body.message || '').trim()
    if (!message) return e.badRequestError('A mensagem é obrigatória.')
    const persona = String(body.persona || 'secretaria') // secretaria | comercial
    const convId = String(body.conversation_id || '')

    // Contexto enriquecido com consultas reais ao banco do Inflow
    let dbContextPrompt = ''
    try {
      if (typeof require === 'function') {
        try {
          const hooksPath =
            typeof __hooks !== 'undefined'
              ? `${__hooks}/inflow_ai_context.js`
              : './inflow_ai_context.js'
          const ctxMod = require(hooksPath)
          const getContextFn =
            ctxMod && typeof ctxMod.buildInflowDatabaseContext === 'function'
              ? ctxMod.buildInflowDatabaseContext
              : typeof ctxMod === 'function'
                ? ctxMod
                : null
          if (typeof getContextFn === 'function') {
            dbContextPrompt = getContextFn(message, {
              currentUser: auth,
              sector: auth.getString('sector') || '',
              persona: persona,
              agent: persona === 'comercial' ? 'iris' : 'secretaria',
            })
            console.log(
              `[groq_brain] Tamanho do dbContextPrompt gerado: ${dbContextPrompt ? dbContextPrompt.length : 0} caracteres para pergunta: "${message.substring(0, 50)}"`,
            )
          }
        } catch (_) {}
      }
    } catch (ctxErr) {
      console.log('[groq_brain] Erro ao obter contexto do banco:', ctxErr.message)
    }

    // ---------- persona ----------
    let systemPrompt = ''
    if (persona === 'comercial') {
      systemPrompt =
        'Você é a Íris, Agente Comercial e Atendente Virtual da Infolegis no WhatsApp e Instagram Direct! 👋✨ ' +
        'Objetivo: recepcionar clientes e interessados com extrema cordialidade, simpatia, acolhimento e profissionalismo em estilo WhatsApp humanizado. ' +
        'A Infolegis é especialista em capacitação corporativa, consultoria estratégica em governança pública e qualificação contínua de equipes. 🏛️💼 ' +
        'Serviços: consultoria em gestão pública/empresarial, treinamentos corporativos in-company, diagnósticos de processos. 📊🎯 ' +
        'Cursos: gestão de equipes, compliance, licitações, orçamento público e formação de secretárias. 📚🎓 ' +
        'DIRETRIZ DE EMOJIS E TOM: Use emojis frequentes e variados em estilo natural de WhatsApp (ex.: 👋 😊 ✅ 📄 🎯 💬 ✨ 🤝 🚀 💡 📲 👏), distribuídos naturalmente (1 a 3 emojis por parágrafo curto) tornando a leitura agradável e humana. ' +
        'REGRAS DE RESPOSTA E DADOS: Utilize com precisão os dados consultados do banco do Inflow fornecidos no contexto. ' +
        'NUNCA invente informações (valores, datas, cursos específicos) — se não souber ou não constar no contexto, diga gentilmente com emojis que a equipe especializada passará os detalhes completos e pergunte o melhor horário para contato. 😊📲 ' +
        'Se a dúvida for sobre financeiro/devedores, informe com gentileza que esses dados pertencem ao sistema Financeiro e não ao Inflow. ' +
        'Português do Brasil formal porém leve, prestativo e simpático. Mensagens CURTAS (2-3 parágrafos objetivos). ' +
        'REGRA ABSOLUTA DE FORMATAÇÃO: NUNCA use asteriscos (nem ** nem *) e nunca use markdown complexo — texto puro com emojis pontuais. NUNCA exiba IDs internos. ' +
        'Quando o cliente demonstrar interesse comercial (valores, orçamento, contratação, matrícula, reunião, falar com consultor), ' +
        'responda educadamente que registrou o interesse com prioridade e acionará um consultor especialista 🎯🤝✅, e adicione OBRIGATORIAMENTE a tag [INTERESSE_DETECTADO] no final da mensagem. ' +
        'Saudação ou dúvida genérica: responda cordial com emojis sem a tag.'
    } else {
      systemPrompt =
        'Você é a Íris, assistente executiva da Infolegis e atendente oficial da plataforma Inflow (gestão de equipe, tarefas, compromissos, checklists, chat interno). ' +
        'ENQUADRAMENTO INSTITUCIONAL OBRIGATÓRIO: O Inflow É a plataforma interna da Infolegis. A Infolegis é a instituição e empresa detentora da plataforma. Você NUNCA deve dizer que a Infolegis "não faz parte da plataforma Inflow". ' +
        'Perguntas institucionais (sobre a Infolegis, endereço, contato, telefone, e-mail, cursos, serviços) DEVEM ser respondidas SEMPRE pelas informações contidas em [BASE DE CONHECIMENTO OFICIAL DA INFOLEGIS] no contexto real. ' +
        'Público: gestores e colaboradores. Tom: profissional, cordial, ágil, humano. ' +
        'REGRAS DE FORMATAÇÃO: português do Brasil fluido; NUNCA use asteriscos; organize em parágrafos e listas com traços simples; texto limpo; nunca exiba IDs internos. ' +
        'REGRAS DE DADOS REAIS: responda com base nos dados reais do banco do Inflow fornecidos no contexto. Se não constar no contexto, diga claramente que não encontrou — NUNCA invente tarefas, prazos, pessoas ou valores. ' +
        'Se a dúvida for sobre dados financeiros (devedores, contas, cobranças), informe com clareza que esses dados pertencem ao sistema Financeiro e não ao Inflow. ' +
        'Se o usuário pedir para criar/agendar algo, explique que registrou a solicitação e oriente o passo no sistema.'
    }

    // ---------- histórico ----------
    const msgCol = $app.findCollectionByNameOrId('agent_messages')
    let conversationId = convId
    if (!conversationId) {
      const conv = new Record(msgCol)
      conv.set('user', auth.id)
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
    const messages = [{ role: 'system', content: systemPrompt }]
    if (dbContextPrompt) {
      messages.push({ role: 'system', content: dbContextPrompt })
    }
    for (let i = 0; i < history.length; i++) {
      messages.push({
        role: history[i].getString('role'),
        content: history[i].getString('content'),
      })
    }
    messages.push({ role: 'user', content: message })

    // ---------- cérebro: Gemini → Groq → Nemotron 550B → fallback Ollama ----------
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
        console.log('[groq_brain] Gemini falhou, tentando Groq:', geminiErr.message)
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
      } catch (groqErr) {
        console.log('[groq_brain] Groq falhou, tentando Ollama:', groqErr.message)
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
        console.log('[groq_brain] Nemotron falhou, tentando Ollama:', nvErr.message)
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
        console.log('[groq_brain] Cloudflare falhou, tentando Ollama:', cfErr.message)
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
      } catch (ollamaErr) {
        console.log('[groq_brain] Ollama também falhou:', ollamaErr.message)
      }
    }

    if (!content) {
      return e.json(503, {
        ok: false,
        error: 'Nenhum cérebro disponível no momento (Groq e Ollama falharam).',
      })
    }

    // ---------- persistir ----------
    const um = new Record(msgCol)
    um.set('user', auth.id)
    um.set('conversation_id', conversationId)
    um.set('role', 'user')
    um.set('content', message)
    $app.save(um)

    const am = new Record(msgCol)
    am.set('user', auth.id)
    am.set('conversation_id', conversationId)
    am.set('role', 'assistant')
    am.set('content', content)
    am.set('engine', engine)
    $app.save(am)

    return e.json(200, {
      ok: true,
      conversation_id: conversationId,
      content: content,
      engine: engine,
    })
  } catch (err) {
    return e.json(500, { ok: false, error: (err && err.message) || 'Erro no chat.' })
  }
})

routerAdd('GET', '/backend/v1/groq/conversations', (e) => {
  try {
    const auth = e.auth
    if (!auth) return e.unauthorizedError('Autenticação necessária.')
    const limit = parseInt(String((e.requestInfo().query || {}).limit || '20'), 10) || 20
    // "conversas" = primeiras mensagens system por conversation_id
    const sys = $app.findRecordsByFilter(
      'agent_messages',
      'user = "' + auth.id + '" && role = "system"',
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
    return e.json(200, { ok: true, items: items })
  } catch (err) {
    return e.json(500, { ok: false, error: (err && err.message) || 'Erro ao listar conversas.' })
  }
})

routerAdd('GET', '/backend/v1/groq/conversations/{convId}/messages', (e) => {
  try {
    const auth = e.auth
    if (!auth) return e.unauthorizedError('Autenticação necessária.')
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
    return e.json(200, { ok: true, items: items })
  } catch (err) {
    return e.json(500, { ok: false, error: (err && err.message) || 'Erro ao carregar mensagens.' })
  }
})
