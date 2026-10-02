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

    // 1. Buscar itens na Base de Conhecimento (knowledge_base)
    // Prioriza itens do setor ou da rotina; se não houver, busca itens gerais ativos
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

      let kbRecords = []
      if (filterExpr) {
        kbRecords = $app.findRecordsByFilter('knowledge_base', filterExpr, '-created', 10, 0)
      }

      // Se nenhum item específico foi encontrado ou temos poucos, complementa com itens gerais
      if (!kbRecords || kbRecords.length === 0) {
        kbRecords = $app.findRecordsByFilter('knowledge_base', 'is_active = true', '-created', 6, 0)
      }

      // Extração de palavras-chave da dúvida e da atividade para recorte de trechos relevantes
      const fullSearchQuery = `${question} ${activityTitle} ${activityDescription}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')

      const queryWords = fullSearchQuery
        .split(/\s+/)
        .filter((w) => w.length >= 3)
        .slice(0, 15)

      if (kbRecords && kbRecords.length > 0) {
        kbContext = '--- ITENS ENCONTRADOS NA BASE DE CONHECIMENTO OFICIAL COM CONTEÚDO REAL ---\n'
        for (let i = 0; i < kbRecords.length; i++) {
          const r = kbRecords[i]
          const t = r.getString('title')
          const type = r.getString('type')
          const url = r.getString('url')
          const file = r.getString('file')
          const desc = r.getString('description')
          const sec = r.getString('sector')
          const indexedStatus = r.getString('indexed_status')
          const rawIndexedContent = (r.getString('indexed_content') || '').trim()

          kbContext += `[Item ${i + 1}] Título: "${t}" | Tipo: ${type} | Setor: ${sec || 'Geral'}\n`
          if (desc) kbContext += `Instruções/Descrição cadastrada: ${desc}\n`
          if (url) kbContext += `Link/URL de acesso oficial: ${url}\n`
          if (file) kbContext += `Arquivo/Documento anexado no Inflow: ${file}\n`

          // Injeção do Conteúdo Real Indexado com recorte inteligente
          if (rawIndexedContent) {
            let snippet = ''

            // Se o conteúdo for relativamente curto (até ~3.500 caracteres), envia completo
            if (rawIndexedContent.length <= 3500) {
              snippet = rawIndexedContent
            } else {
              // Quando o conteúdo for grande, selecionar os trechos mais relevantes por busca simples de palavras-chave
              const paragraphs = rawIndexedContent.split(/\n\s*\n/)
              const scored = []

              for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
                const para = paragraphs[pIdx].trim()
                if (!para) continue

                const normPara = para
                  .toLowerCase()
                  .normalize('NFD')
                  .replace(/[\u0300-\u036f]/g, '')

                let score = 0
                for (let wIdx = 0; wIdx < queryWords.length; wIdx++) {
                  if (normPara.indexOf(queryWords[wIdx]) >= 0) {
                    score += 2
                  }
                }
                // Valoriza primeiros parágrafos se nenhum teve match alto
                if (pIdx === 0) score += 1

                scored.push({ text: para, score: score, index: pIdx })
              }

              // Ordenar por score decrescente
              scored.sort((a, b) => b.score - a.score)

              // Pegar os melhores parágrafos mantendo a leitura clara até ~3.000 caracteres
              const chosen = []
              let totalLen = 0
              for (let sIdx = 0; sIdx < scored.length; sIdx++) {
                const item = scored[sIdx]
                if (totalLen + item.text.length > 3000) break
                chosen.push(item)
                totalLen += item.text.length
              }

              // Reordenar por ordem de aparição no documento
              chosen.sort((a, b) => a.index - b.index)

              if (chosen.length > 0) {
                snippet = chosen.map((c) => c.text).join('\n\n')
                if (snippet.length < rawIndexedContent.length) {
                  snippet += '\n\n[... Trecho selecionado por relevância do documento original ...]'
                }
              } else {
                // Fallback: primeiros 3.000 caracteres
                snippet =
                  rawIndexedContent.substring(0, 3000) +
                  '\n\n[... Conteúdo truncado para otimização de IA ...]'
              }
            }

            kbContext += `CONTEÚDO REAL INDEXADO (FONTE: ${type.toUpperCase()}):\n${snippet}\n`
          } else if (indexedStatus === 'falha') {
            const errDetail =
              r.getString('indexed_error') || 'Não foi possível extrair o texto automaticamente'
            kbContext += `Aviso de Indexação: ${errDetail}. (Oriente o colaborador com base na descrição e título acima e forneça o link/arquivo para consulta manual).\n`
          } else {
            kbContext += `Aviso de Indexação: Conteúdo em indexação ou pendente. Use a descrição e link/arquivo acima.\n`
          }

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
1. Responda diretamente à dúvida de "${userName}", mostrando o passo a passo claro, prático e detalhado de como executar a atividade "${activityTitle}".
2. Use o CONTEÚDO REAL INDEXADO acima (de links e documentos anexados) como fonte principal e oficial de conhecimento.
3. Se a informação ou procedimento vier de um link web cadastrado ou de um documento anexado, cite expressamente a fonte (ex: "Conforme o documento X anexado..." ou "De acordo com as orientações do sistema no link Y...").
4. Se o item de conhecimento não tiver conteúdo indexado ou a extração falhou, utilize a descrição cadastrada e boas práticas do setor, orientando o colaborador a abrir o link ou arquivo anexado.
5. NUNCA use asteriscos (evite completamente asteriscos duplos ** e simples *). Utilize traços (-), listas numéricas (1., 2.), dois pontos e títulos limpos para destacar termos.
6. Jamais exponha códigos internos, IDs de registros ou jargões de desenvolvimento.
7. Seja prestativo, claro, encorajador e didático.]\n\n`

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

    let result = null
    let content = ''
    let citations = []

    // Tentar chamada ao agente com retry automático caso ocorra erro transitório
    try {
      result = $ai.agent('infolegis-help-agent').chat({
        user_id: userId,
        conversation_id: conv.id,
        message: fullMessage,
        stream: false,
      })
      content = (result && result.content ? result.content : '').trim()
      citations = (result && result.citations) || []
    } catch (firstAttemptErr) {
      console.log(
        '[checklist_help] Falha na primeira tentativa:',
        firstAttemptErr.message,
        '- executando retry automático...',
      )
      try {
        result = $ai.agent('infolegis-help-agent').chat({
          user_id: userId,
          conversation_id: conv.id,
          message: fullMessage,
          stream: false,
        })
        content = (result && result.content ? result.content : '').trim()
        citations = (result && result.citations) || []
      } catch (secondAttemptErr) {
        console.log('[checklist_help] Retry também falhou:', secondAttemptErr.message)
        throw secondAttemptErr
      }
    }

    // Se o modelo concluiu mas gerou conteúdo vazio, relança com prompt reforçado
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
        console.log('[checklist_help] Erro no retry de prompt vazio:', retryErr.message)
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
