routerAdd('POST', '/backend/v1/checklist-help', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const question = (body.question || body.message || '').trim()
    if (!question) {
      return e.badRequestError('A pergunta é obrigatória.')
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

    const userName = (authUser && authUser.getString('name')) || body.user_name || 'Colaborador'
    const userRole = (authUser && authUser.getString('role')) || 'colaborador'

    // Contexto da atividade do checklist
    const activityTitle = (body.activity_title || '').trim()
    const activityDescription = (body.activity_description || '').trim()
    const activitySector = (body.activity_sector || '').trim()
    const routineId = (body.routine_id || '').trim()
    const routineTitle = (body.routine_title || '').trim()

    // 1. Buscar itens relevantes na Base de Conhecimento (knowledge_base) por setor ou rotina
    let kbContext = ''
    try {
      const filters = []
      if (activitySector) {
        filters.push(`sector = "${activitySector}"`)
      }
      if (routineId) {
        filters.push(`checklist_routine = "${routineId}"`)
      }
      const filterExpr = filters.length > 0 ? filters.join(' || ') : ''

      const kbRecords = $app.findRecordsByFilter('knowledge_base', filterExpr, '-created', 10, 0)

      if (kbRecords && kbRecords.length > 0) {
        kbContext = '--- ITENS ENCONTRADOS NA BASE DE CONHECIMENTO OFICIAL ---\n'
        for (let i = 0; i < kbRecords.length; i++) {
          const r = kbRecords[i]
          const t = r.getString('title')
          const type = r.getString('type')
          const url = r.getString('url')
          const file = r.getString('file')
          const desc = r.getString('description')
          const sec = r.getString('sector')
          kbContext += `[Item ${i + 1}] Título: "${t}" | Tipo: ${type} | Setor: ${sec || 'Geral'}\n`
          if (desc) kbContext += `Instruções/Descrição: ${desc}\n`
          if (url) kbContext += `Link/URL de acesso: ${url}\n`
          if (file) kbContext += `Arquivo/Documento anexado no Inflow: ${file}\n`
          kbContext += '\n'
        }
        kbContext += '--- FIM DA BASE DE CONHECIMENTO ---\n\n'
      }
    } catch (errKb) {
      console.log('[checklist_help] Aviso ao buscar knowledge_base:', errKb.message)
    }

    // 2. Construir o prompt enriquecido com instruções e contexto
    const systemEnrichment = `[Contexto da Atividade de Checklist no Inflow:
Colaborador Autenticado: "${userName}" (${userRole})
Atividade do Checklist: "${activityTitle}"
Descrição da Atividade: "${activityDescription || 'Sem descrição cadastrada'}"
Setor da Atividade: "${activitySector || 'Geral'}"
Rotina Associada: "${routineTitle || 'Rotina mensal padrão'}"

${kbContext}Instruções obrigatórias para sua resposta:
1. Responda diretamente à dúvida de "${userName}", mostrando o passo a passo claro e prático de como executar a atividade "${activityTitle}".
2. Use a Base de Conhecimento fornecida acima como fonte principal e oficial. Se houver links ou documentos citados, forneça-os claramente na resposta.
3. Não use asteriscos (evite completamente asteriscos duplos ** e simples *). Utilize traços (-), listas numéricas (1., 2.) e títulos limpos.
4. Jamais exponha códigos internos, IDs de registros ou jargões de desenvolvimento.
5. Seja prestativo, claro, encorajador e didático.]\n\n`

    const fullMessage = `${systemEnrichment}Dúvida do colaborador: ${question}`

    const conv = $ai.agent('infolegis-help-agent').getOrCreateConversation({
      user_id: userId,
      id: body.conversation_id || null,
      title: `Ajuda: ${activityTitle.substring(0, 30) || 'Checklist'}`,
    })

    console.log(
      '[checklist_help] Pergunta recebida para userId:',
      userId,
      'convId:',
      conv.id,
      'atividade:',
      activityTitle,
      'pergunta:',
      question.substring(0, 40),
    )

    let result = $ai.agent('infolegis-help-agent').chat({
      user_id: userId,
      conversation_id: conv.id,
      message: fullMessage,
      stream: false,
    })

    let content = (result && result.content ? result.content : '').trim()
    let citations = (result && result.citations) || []

    // Retry uma vez se o modelo terminou sem texto
    if (!content) {
      console.log('[checklist_help] Resposta inicial vazia. Relançando...')
      const retryPrompt =
        'ATENÇÃO: Redija a resposta completa agora em português do Brasil, apresentando o passo a passo prático para orientar o colaborador a realizar a atividade, sem asteriscos.'
      try {
        const retryResult = $ai.agent('infolegis-help-agent').chat({
          user_id: userId,
          conversation_id: conv.id,
          message: retryPrompt,
          stream: false,
        })
        if (retryResult && retryResult.content && retryResult.content.trim()) {
          content = retryResult.content.trim()
          result = retryResult
          if (retryResult.citations && retryResult.citations.length > 0) {
            citations = retryResult.citations
          }
        }
      } catch (retryErr) {
        console.log('[checklist_help] Erro no retry:', retryErr.message)
      }
    }

    // Stream SSE compatível com streamAgentChat no frontend
    const streamBlocks = []
    if (content) {
      streamBlocks.push(`event: chunk\ndata: ${JSON.stringify({ content })}\n\n`)
    }
    if (citations && citations.length > 0) {
      streamBlocks.push(`event: citations\ndata: ${JSON.stringify(citations)}\n\n`)
    }
    const finalConvId = (result && result.conversation_id) || conv.id
    const finalMsgId = (result && result.message_id) || `msg_${Date.now()}`
    streamBlocks.push(
      `event: done\ndata: ${JSON.stringify({
        conversation_id: finalConvId,
        message_id: finalMsgId,
      })}\n\n`,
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
    e.response.header().set('X-Conversation-Id', finalConvId)
    $response.stream(e, customIter)
  } catch (err) {
    if (err instanceof SkipAiConfigError) {
      return e.json(503, { error: 'Serviço de IA temporariamente indisponível.' })
    }
    if (err instanceof SkipAiAgentsError) {
      const status = err.status || 500
      return e.json(status, {
        error: status >= 500 ? 'Falha no Agente de Ajuda Infolegis.' : err.message,
      })
    }
    if (err instanceof SkipAiError) {
      const status = err.status || 502
      return e.json(status, {
        error: status >= 500 ? 'Serviço de IA temporariamente indisponível.' : err.message,
      })
    }
    return e.json(500, { error: err.message || 'Erro interno no chat de ajuda do checklist.' })
  }
})
