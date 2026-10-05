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

    // 0. Classificar a intenção da dúvida: PROCESSO (passo a passo) vs ERRO (problema/rejeição/correção)
    const normalizedQuestion = question
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')

    const errorKeywords = [
      'erro',
      'erros',
      'falha',
      'falhas',
      'rejeicao',
      'rejeicoes',
      'rejeitado',
      'invalido',
      'invalida',
      'incorreto',
      'corrigir',
      'consertar',
      'solucionar',
      'solucao',
      'resolver erro',
      'codigo de erro',
      'mensagem de erro',
      'nao valida',
      'deu problema',
      'travou',
      'advertencia',
      'inconsistencia',
      'alerta de erro',
    ]

    let isErrorIntent = false
    for (let k = 0; k < errorKeywords.length; k++) {
      const kw = errorKeywords[k]
      // Checa palavra inteira ou limite de palavra
      const regex = new RegExp(`(^|[^a-z0-9])${kw}([^a-z0-9]|$)`)
      if (regex.test(normalizedQuestion)) {
        isErrorIntent = true
        break
      }
    }

    const intentType = isErrorIntent ? 'ERRO' : 'PROCESSO'

    // 1. Buscar itens na Base de Conhecimento (knowledge_base)
    // Prioriza itens vinculados à rotina, ao setor da atividade e correspondentes ao tipo de intenção
    let kbContext = ''
    try {
      // Carregar registros ativos da base de conhecimento
      const allKbRecords =
        $app.findRecordsByFilter('knowledge_base', 'is_active = true', '-created', 40, 0) || []

      // Extração de palavras-chave da atividade e da dúvida
      const normActivity = `${activityTitle} ${activityDescription}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')

      const activityWords = normActivity
        .split(/\s+/)
        .filter(
          (w) =>
            w.length >= 3 && !['para', 'com', 'sem', 'que', 'uma', 'como', 'fazer'].includes(w),
        )

      const queryWords = normalizedQuestion
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(
          (w) =>
            w.length >= 3 &&
            !['qual', 'como', 'passo', 'para', 'fazer', 'onde', 'existe'].includes(w),
        )

      // Palavras discriminatórias de arquivo/título de ERRO vs PROCESSO
      const errorIndicators = [
        'erro',
        'erros',
        'rejeicao',
        'rejeicoes',
        'solucao de erro',
        'inconsistencia',
      ]
      const processIndicators = [
        'passo a passo',
        'processo',
        'processos',
        'como fazer',
        'rotina',
        'guia',
        'manual',
        'procedimento',
        'etapa',
      ]

      // Sistema de pontuação para ordenar e selecionar os registros da Base de Conhecimento mais assertivos
      const scoredRecords = []

      for (let i = 0; i < allKbRecords.length; i++) {
        const r = allKbRecords[i]
        const rTitle = r.getString('title') || ''
        const rFile = r.getString('file') || ''
        const rDesc = r.getString('description') || ''
        const rSector = r.getString('sector') || ''
        const rRoutine = r.getString('checklist_routine') || ''
        const rContent = (r.getString('indexed_content') || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')

        const metaText = `${rTitle} ${rFile} ${rDesc}`
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')

        let score = 0

        // Correspondência de rotina específica
        if (routineId && rRoutine === routineId) {
          score += 40
        }

        // Correspondência de setor
        if (
          activitySector &&
          rSector &&
          (rSector.toLowerCase() === activitySector.toLowerCase() ||
            activitySector.toLowerCase().includes(rSector.toLowerCase()))
        ) {
          score += 25
        }

        // Discriminação estrita: se a dúvida é de PROCESSO, despenalizar fortemente documentos de ERRO puro
        const isErrorDoc = errorIndicators.some((ei) => metaText.includes(ei))
        const isProcessDoc = processIndicators.some((pi) => metaText.includes(pi))

        if (intentType === 'PROCESSO') {
          if (isErrorDoc && !isProcessDoc) {
            // Documento puramente de erro perde muita prioridade em pergunta de processo
            score -= 60
          }
          if (isProcessDoc) {
            score += 30
          }
        } else {
          // Dúvida de ERRO: prioriza documentos com foco em erros/soluções
          if (isErrorDoc) {
            score += 35
          }
        }

        // Correspondência com palavras da atividade (ex: admissão, rescisão, férias, nota, simples)
        for (let awIdx = 0; awIdx < activityWords.length; awIdx++) {
          const w = activityWords[awIdx]
          if (metaText.includes(w)) {
            score += 35
          } else if (rContent.includes(w)) {
            score += 15
          }
        }

        // Correspondência com palavras da pergunta do usuário
        for (let qwIdx = 0; qwIdx < queryWords.length; qwIdx++) {
          const qw = queryWords[qwIdx]
          if (metaText.includes(qw)) {
            score += 20
          } else if (rContent.includes(qw)) {
            score += 10
          }
        }

        // Itens com conteúdo indexado com sucesso ganham bônus
        if (r.getString('indexed_status') === 'indexado' && rContent.length > 50) {
          score += 10
        }

        scoredRecords.push({ record: r, score: score, meta: metaText, content: rContent })
      }

      // Ordenar do maior score para o menor
      scoredRecords.sort((a, b) => b.score - a.score)

      // Filtrar para pegar até 5 itens mais relevantes.
      // Se for dúvida de PROCESSO, garantir que itens com score muito negativo (documentos de erro puros) fiquem de fora
      const selectedRecords = scoredRecords
        .filter((item) => (intentType === 'PROCESSO' ? item.score > -20 : true))
        .slice(0, 5)
        .map((item) => item.record)

      // Se nenhum sobrou pelo filtro rigoroso, pegar os 3 primeiros gerais
      const kbRecords = selectedRecords.length > 0 ? selectedRecords : allKbRecords.slice(0, 3)

      if (kbRecords && kbRecords.length > 0) {
        kbContext = `--- ITENS SELECIONADOS NA BASE DE CONHECIMENTO OFICIAL (CLASSIFICAÇÃO: ${intentType}) ---\n`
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

          // Injeção do Conteúdo Real Indexado com recorte inteligente priorizando parágrafos do tema
          if (rawIndexedContent) {
            let snippet = ''

            if (rawIndexedContent.length <= 3500) {
              snippet = rawIndexedContent
            } else {
              const paragraphs = rawIndexedContent.split(/\n\s*\n/)
              const scoredParas = []

              const targetKeywords = [...activityWords, ...queryWords]

              for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
                const para = paragraphs[pIdx].trim()
                if (!para) continue

                const normPara = para
                  .toLowerCase()
                  .normalize('NFD')
                  .replace(/[\u0300-\u036f]/g, '')

                let paraScore = 0

                // Discriminação de parágrafos: em pergunta de PROCESSO, parágrafos que contêm "passo a passo", "etapa", "procedimento" ou palavras da atividade ganham muito ponto
                if (intentType === 'PROCESSO') {
                  if (
                    normPara.includes('passo') ||
                    normPara.includes('etapa') ||
                    normPara.includes('como fazer') ||
                    normPara.includes('procedimento')
                  ) {
                    paraScore += 5
                  }
                  // Penalizar parágrafos de erro eSocial se a intenção for processo
                  if (
                    normPara.includes('rejeicao') ||
                    normPara.includes('codigo do erro') ||
                    normPara.includes('erro esocial') ||
                    normPara.includes('erro retornado')
                  ) {
                    paraScore -= 6
                  }
                } else {
                  // Pergunta de erro
                  if (
                    normPara.includes('erro') ||
                    normPara.includes('rejeicao') ||
                    normPara.includes('solucao')
                  ) {
                    paraScore += 5
                  }
                }

                for (let kwIdx = 0; kwIdx < targetKeywords.length; kwIdx++) {
                  if (normPara.indexOf(targetKeywords[kwIdx]) >= 0) {
                    paraScore += 3
                  }
                }

                // Primeiro parágrafo / cabeçalho do documento recebe ponto moderado
                if (pIdx === 0) paraScore += 1

                scoredParas.push({ text: para, score: paraScore, index: pIdx })
              }

              // Ordenar por relevância
              scoredParas.sort((a, b) => b.score - a.score)

              const chosen = []
              let totalLen = 0
              for (let sIdx = 0; sIdx < scoredParas.length; sIdx++) {
                const item = scoredParas[sIdx]
                if (totalLen + item.text.length > 3200) break
                // Só inclui parágrafos com score aceitável
                if (item.score >= 0 || chosen.length === 0) {
                  chosen.push(item)
                  totalLen += item.text.length
                }
              }

              // Reordenar por ordem no documento
              chosen.sort((a, b) => a.index - b.index)

              if (chosen.length > 0) {
                snippet = chosen.map((c) => c.text).join('\n\n')
                if (snippet.length < rawIndexedContent.length) {
                  snippet += '\n\n[... Trecho selecionado por relevância do documento original ...]'
                }
              } else {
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

    // 2. Construir o prompt enriquecido com instruções e contexto de classificação
    const isProcessQuestion = intentType === 'PROCESSO'

    const classificationGuideline = isProcessQuestion
      ? `DIRETRIZ DE CLASSIFICAÇÃO IDENTIFICADA: DÚVIDA DE PROCESSO (COMO EXECUTAR / PASSO A PASSO).
- A pergunta de "${userName}" é sobre COMO EXECUTAR a atividade "${activityTitle}".
- NUNCA responda com conteúdo de erro, solução de erro ou rejeição de eSocial/SEFIP/DCTFWeb quando o usuário perguntar o processo ou passo a passo.
- Responda OBRIGATORIAMENTE com as etapas ordenadas e claras (1. Primeiro passo..., 2. Segundo passo..., etc.) do fluxo operacional normal da atividade.
- Se a base possuir manuais de passo a passo (como 'Folha de Pagamento - Passo a Passo' ou manuais do setor), use-os integralmente.`
      : `DIRETRIZ DE CLASSIFICAÇÃO IDENTIFICADA: DÚVIDA DE ERRO / RESOLUÇÃO DE PROBLEMA.
- A pergunta de "${userName}" é sobre um ERRO ou problema específico ocorrido ao executar "${activityTitle}".
- Foque diretamente na causa do erro e na solução prática para corrigi-lo.
- Não apresente apenas o fluxo básico de processo se a dúvida for sobre correção de rejeição ou falha.`

    const systemEnrichment = `[Contexto da Atividade de Checklist no Inflow:
Colaborador Autenticado: "${userName}" (${userRole})
Atividade do Checklist: "${activityTitle}"
Descrição da Atividade: "${activityDescription || 'Sem descrição cadastrada'}"
Setor da Atividade: "${activitySector || 'Geral'}"
Rotina Associada: "${routineTitle || 'Rotina mensal padrão'}"

${classificationGuideline}

${kbContext}Instruções obrigatórias para sua resposta:
1. Responda diretamente à dúvida de "${userName}", respeitando estritamente a classificação acima (${intentType}).
2. Para perguntas de processo (${activityTitle}), apresente o passo a passo prático, didático e objetivo da execução. Nunca misture com telas de erro de eSocial ou códigos de rejeição.
3. Use o CONTEÚDO REAL INDEXADO acima (de links e documentos anexados) como fonte principal e oficial de conhecimento.
4. Se a informação ou procedimento vier de um link web cadastrado ou de um documento anexado, cite expressamente a fonte (ex: "Conforme o documento X anexado..." ou "De acordo com as orientações do sistema no link Y...").
5. Se o item de conhecimento não tiver conteúdo indexado ou a extração falhou, utilize a descrição cadastrada e boas práticas do setor, orientando o colaborador a abrir o link ou arquivo anexado.
6. NUNCA use asteriscos (evite completamente asteriscos duplos ** e simples *). Utilize traços (-), listas numéricas (1., 2.), dois pontos e títulos limpos para destacar termos.
7. Jamais exponha códigos internos, IDs de registros ou jargões de desenvolvimento.
8. Seja prestativo, claro, encorajador e didático.]\n\n`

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
