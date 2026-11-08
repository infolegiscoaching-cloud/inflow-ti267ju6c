// Endpoint para salvar tarefa com checagem prévia do radar de similaridade/duplicidade.
// Regras de negócio:
// 1. Gestores (role 'gestor'): O cadastro segue DIRETO para o quadro 'tasks', SEM passar pelo fluxo
//    de pendência/aprovação e SEM alerta de duplicidade.
// 2. Colaboradores: Passam pelo radar de duplicidade/similaridade aprimorado (heurística rigorosa
//    anti-falsos-positivos + camada inteligente de validação via $ai.chat). Se confirmada duplicidade real,
//    a tarefa é salva em 'pending_tasks' com status 'em_analise' e notifica os gestores.
//    Se não for duplicata real, entra direto em 'tasks'.

routerAdd(
  'POST',
  '/backend/v1/tasks/save-with-radar',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) {
        return e.json(401, { error: 'Autenticação necessária.' })
      }

      const body = e.requestInfo().body || {}
      const title = (body.title || '').trim()
      const description = (body.description || '').trim()
      const sector = (body.sector || auth.getString('sector') || 'Geral').trim()
      const assignee = body.assignee && body.assignee !== '__none__' ? body.assignee : null
      const deadline = body.deadline || null
      const status = body.status || 'A Fazer'
      const checklist = body.checklist || []
      const order = body.order || Date.now()
      const forceRelease = Boolean(body.forceRelease)
      // Prioridade (Urgente/Alta/Média/Baixa) — default "Média" quando não enviada/inválida
      const VALID_PRIORITIES = ['Urgente', 'Alta', 'Média', 'Baixa']
      const priority = VALID_PRIORITIES.indexOf(body.priority) !== -1 ? body.priority : 'Média'

      if (!title) {
        return e.badRequestError('Título da tarefa é obrigatório.')
      }

      const isGestor = auth.getString('role') === 'gestor'
      const creatorId = auth.id
      const creatorName = auth.getString('name') || 'Colaborador'

      // =========================================================================
      // REGRA: Gestores (role 'gestor') ou requisição com forceRelease
      // O perfil gestor autoriza e eles mesmos NÃO precisam de alerta se fizerem duplicidade
      // ou similaridade. O cadastro vai direto para a coleção 'tasks'.
      // =========================================================================
      if (isGestor || forceRelease) {
        const originTaskId = (body.origin_task_id || body.origin_task || '').trim()
        const tasksCol = $app.findCollectionByNameOrId('tasks')
        const taskRec = new Record(tasksCol)
        taskRec.set('title', title)
        taskRec.set('description', description)
        taskRec.set('assignee', assignee)
        taskRec.set('deadline', deadline)
        taskRec.set('status', status)
        taskRec.set('sector', sector)
        taskRec.set('order', order)
        taskRec.set('checklist', checklist)
        taskRec.set('priority', priority)
        if (originTaskId) {
          taskRec.set('origin_task_id', originTaskId)
          taskRec.set('origin_task', originTaskId)
        }
        $app.save(taskRec)

        return e.json(200, {
          success: true,
          heldForReview: false,
          task: {
            id: taskRec.id,
            title: taskRec.getString('title'),
            status: taskRec.getString('status'),
            sector: taskRec.getString('sector'),
            assignee: taskRec.getString('assignee'),
          },
        })
      }

      // =========================================================================
      // FLUXO PARA COLABORADORES: Detecção de duplicidade / similaridade apurada
      // =========================================================================
      const normalize = (str) => {
        return (str || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      }

      // Stopwords ampliadas com termos operacionais genéricos
      const stopWords = {
        de: true,
        da: true,
        do: true,
        das: true,
        dos: true,
        em: true,
        na: true,
        no: true,
        nas: true,
        nos: true,
        a: true,
        o: true,
        as: true,
        os: true,
        e: true,
        ou: true,
        para: true,
        pra: true,
        com: true,
        sem: true,
        por: true,
        que: true,
        se: true,
        um: true,
        uma: true,
        uns: true,
        umas: true,
        ao: true,
        aos: true,
        nao: true,
        sim: true,
        sua: true,
        seu: true,
        ter: true,
        fazer: true,
        dar: true,
        ver: true,
        novo: true,
        nova: true,
        sobre: true,
        pelo: true,
        pela: true,
        pelos: true,
        pelas: true,
        enviar: true,
        envio: true,
        relatorio: true,
        reuniao: true,
        alinhamento: true,
        tarefa: true,
        atividade: true,
        processo: true,
        documento: true,
        analise: true,
        verificar: true,
        checar: true,
        realizar: true,
        ajuste: true,
        ajustar: true,
        atualizar: true,
        atualizacao: true,
        conferir: true,
        conferencia: true,
        solicitar: true,
        solicitacao: true,
        pendente: true,
        geral: true,
        urgente: true,
        rotina: true,
        mensal: true,
        semanal: true,
        diario: true,
      }

      const getSignificantTokens = (text) => {
        const raw = normalize(text).split(' ')
        const set = {}
        for (let i = 0; i < raw.length; i++) {
          const w = raw[i]
          if (w.length >= 3 && !stopWords[w]) {
            set[w] = true
          }
        }
        return Object.keys(set)
      }

      const normNewTitle = normalize(title)
      const newTokens = getSignificantTokens(`${title} ${description}`)

      let candidateMatches = []

      // Buscar tarefas cadastradas existentes
      const existingTasks = $app.findRecordsByFilter('tasks', '', '-created', 300, 0)

      for (let i = 0; i < existingTasks.length; i++) {
        const task = existingTasks[i]
        const oldTitle = task.getString('title') || ''
        const oldDesc = task.getString('description') || ''
        const oldSector = task.getString('sector') || ''
        const oldStatus = task.getString('status') || ''

        const normOldTitle = normalize(oldTitle)
        if (!normOldTitle) continue

        // 1. Título idêntico normalizado (duplicata óbvia direta)
        const isExactSameTitle = normNewTitle.length >= 4 && normNewTitle === normOldTitle

        // 2. Análise de tokens específicos
        const oldTokens = getSignificantTokens(`${oldTitle} ${oldDesc}`)
        if (oldTokens.length === 0 && !isExactSameTitle) continue

        let intersectionCount = 0
        const oldSet = {}
        for (let j = 0; j < oldTokens.length; j++) {
          oldSet[oldTokens[j]] = true
        }

        const sharedWords = []
        for (let j = 0; j < newTokens.length; j++) {
          if (oldSet[newTokens[j]]) {
            intersectionCount++
            sharedWords.push(newTokens[j])
          }
        }

        const unionSize = newTokens.length + oldTokens.length - intersectionCount
        const jaccard = unionSize > 0 ? intersectionCount / unionSize : 0

        // Similaridade de substring no título somente se cobrir quase todo o título (não apenas 1 palavra curta)
        const isTitleSubstring =
          normNewTitle.length >= 8 &&
          normOldTitle.length >= 8 &&
          (normNewTitle.indexOf(normOldTitle) >= 0 || normOldTitle.indexOf(normNewTitle) >= 0)

        // Critério refinado anti-falsos-positivos:
        // NÃO sinalizar com apenas 2 ou 3 palavras comuns genéricas.
        // Requer:
        // - Título idêntico
        // - Substring expressiva com alta sobreposição
        // - Jaccard >= 0.50 (ao invés de 0.35) e pelo menos 3 palavras específicas coincidentes
        // - Ou sobreposição de pelo menos 4 tokens específicos não-triviais com Jaccard >= 0.40
        const isCandidate =
          isExactSameTitle ||
          (isTitleSubstring && jaccard >= 0.4) ||
          (jaccard >= 0.5 && intersectionCount >= 3) ||
          (intersectionCount >= 4 && jaccard >= 0.4)

        if (isCandidate) {
          candidateMatches.push({
            id: task.id,
            title: oldTitle,
            description: oldDesc,
            sector: oldSector,
            status: oldStatus,
            score: Math.round(jaccard * 100),
            commonWords: intersectionCount,
            sharedWords: sharedWords,
            exactTitle: isExactSameTitle,
          })
        }
      }

      // Se a heurística inicial encontrou candidatos, usamos uma 2ª camada inteligente:
      // Se houver título 100% idêntico, é duplicata imediata.
      // Se os candidatos forem por similaridade, acionamos $ai.chat para julgar com bom senso:
      // tarefas com nomes de clientes/empresas/pessoas/datas diferentes NÃO devem ser consideradas duplicatas.
      let confirmedMatches = []

      if (candidateMatches.length > 0) {
        // Ordenar candidatos por relevância
        candidateMatches.sort((a, b) => b.score - a.score || b.commonWords - a.commonWords)
        const topCandidates = candidateMatches.slice(0, 3)

        // Se houver duplicata de título idêntico, confirma diretamente
        const exactMatch = topCandidates.find((c) => c.exactTitle)
        if (exactMatch) {
          confirmedMatches = topCandidates.map((c) => ({
            id: c.id,
            title: c.title,
            sector: c.sector,
            status: c.status,
            score: c.exactTitle ? 100 : c.score,
            commonWords: c.commonWords,
          }))
        } else {
          // Consultar camada de IA ($ai.chat) para julgar se é a MESMA atividade ou se são tarefas distintas
          let aiVerdict = null
          try {
            const promptComparison = topCandidates
              .map(
                (c, idx) =>
                  `[Candidata ${idx + 1}] ID: ${c.id}\nTítulo: "${c.title}"\nSetor: ${c.sector}\nDescrição: ${c.description || '(sem descrição)'}`,
              )
              .join('\n\n')

            const aiResponse = $ai.chat({
              model: 'fast',
              messages: [
                {
                  role: 'system',
                  content:
                    'Você é um assistente especialista em auditoria de duplicidade de tarefas em um sistema corporativo (Inflow).\n' +
                    'Sua missão é julgar com muito critério e bom senso se uma nova tarefa cadastrada é uma DUPLICATA REAL de uma tarefa já existente no sistema (ou seja, a MESMA atividade/entrega sendo recadastrada por engano).\n\n' +
                    'REGRAS RÍGIDAS ANTI-FALSO-POSITIVO:\n' +
                    '1. Tarefas que envolvem clientes, pessoas, processos, datas, meses de referência ou assuntos DISTINTOS NÃO SÃO DUPLICATAS, mesmo que usem verbos ou palavras parecidas (ex: "Conciliação Bancária - Cliente A" e "Conciliação Bancária - Cliente B" são tarefas DIFERENTES; "Fechamento Folha Março" e "Fechamento Folha Abril" são DIFERENTES).\n' +
                    '2. Diferenças de setor ou de escopo específico indicam tarefas DISTINTAS.\n' +
                    '3. Sinalize DUPLICATA apenas se for claramente a MESMA demanda/atividade para o mesmo contexto, escrita de forma idêntica ou com pequenas variações de fraseamento.\n\n' +
                    'Responda estritamente em formato JSON válido:\n' +
                    '{"isDuplicate": true|false, "duplicateId": "<id se true ou null>", "reason": "<explicação curta em português>"}',
                },
                {
                  role: 'user',
                  content:
                    `NOVA TAREFA AVALIADA:\nTítulo: "${title}"\nSetor: ${sector}\nDescrição: ${description || '(sem descrição)'}\n\n` +
                    `TAREFAS EXISTENTES NO SISTEMA:\n${promptComparison}\n\n` +
                    'Esta nova tarefa é uma duplicata real de alguma existente? Responda o JSON.',
                },
              ],
            })

            const content = aiResponse?.choices?.[0]?.message?.content || ''
            const jsonMatch = content.match(/\{[\s\S]*\}/)
            if (jsonMatch) {
              aiVerdict = JSON.parse(jsonMatch[0])
            }
          } catch (aiErr) {
            console.warn('Radar IA fallback (usando heurística estrita):', aiErr)
          }

          if (aiVerdict && typeof aiVerdict.isDuplicate === 'boolean') {
            if (aiVerdict.isDuplicate) {
              const matchedTask =
                topCandidates.find((c) => c.id === aiVerdict.duplicateId) || topCandidates[0]
              confirmedMatches = [
                {
                  id: matchedTask.id,
                  title: matchedTask.title,
                  sector: matchedTask.sector,
                  status: matchedTask.status,
                  score: Math.max(matchedTask.score, 85),
                  commonWords: matchedTask.commonWords,
                  reason: aiVerdict.reason || undefined,
                },
              ]
            } else {
              // IA julgou que são tarefas distintas! Nenhuma pendência gerada.
              confirmedMatches = []
            }
          } else {
            // Se o modelo falhar por indisponibilidade, só aceitar se a similaridade de tokens for altíssima (>= 60% e 4 palavras compartilhadas)
            confirmedMatches = topCandidates
              .filter((c) => c.score >= 60 && c.commonWords >= 4)
              .map((c) => ({
                id: c.id,
                title: c.title,
                sector: c.sector,
                status: c.status,
                score: c.score,
                commonWords: c.commonWords,
              }))
          }
        }
      }

      // =========================================================================
      // SE CONFIRMADA DUPLICIDADE REAL:
      // =========================================================================
      if (confirmedMatches.length > 0) {
        const topMatches = confirmedMatches.slice(0, 4)

        const similarTitles = topMatches
          .map((m) => `"${m.title}" (${m.sector || 'Geral'})`)
          .join(', ')
        const reason = `Identificada duplicata real com: ${similarTitles}`

        // Salvar em pending_tasks com status 'em_analise'
        const originTaskId = (body.origin_task_id || body.origin_task || '').trim()

        const pendingCol = $app.findCollectionByNameOrId('pending_tasks')
        const pendingRec = new Record(pendingCol)
        pendingRec.set('title', title)
        pendingRec.set('description', description)
        pendingRec.set('assignee', assignee)
        pendingRec.set('deadline', deadline)
        pendingRec.set('status', 'em_analise')
        pendingRec.set('target_status', status)
        pendingRec.set('sector', sector)
        pendingRec.set('order', order)
        pendingRec.set('checklist', checklist)
        pendingRec.set('priority', priority)
        pendingRec.set('created_by', creatorId)
        pendingRec.set('creator_name', creatorName)
        if (originTaskId) {
          pendingRec.set('origin_task_id', originTaskId)
        }
        pendingRec.set('similar_tasks', topMatches)
        pendingRec.set('similarity_reason', reason)
        $app.save(pendingRec)

        // Criar alerta no radar para os gestores e criador
        const gestores = $app.findRecordsByFilter('users', 'role = "gestor"', '', 50, 0)
        const targetUserIds = []
        const seenMap = {}

        for (let i = 0; i < gestores.length; i++) {
          const gId = gestores[i].id
          if (!seenMap[gId]) {
            seenMap[gId] = true
            targetUserIds.push(gId)
          }
        }

        if (creatorId && !seenMap[creatorId]) {
          seenMap[creatorId] = true
          targetUserIds.push(creatorId)
        }

        const alertMessage = `A tarefa "${title}" foi retida para análise de gestor por ser igual ou similar a: ${similarTitles}.`

        const radarCol = $app.findCollectionByNameOrId('task_radar_alerts')
        const radarRec = new Record(radarCol)
        radarRec.set('new_task', null)
        radarRec.set('pending_task', pendingRec.id)
        radarRec.set('new_task_title', title)
        radarRec.set('new_task_sector', sector)
        radarRec.set('created_by', creatorId)
        radarRec.set('creator_name', creatorName)
        radarRec.set('target_users', targetUserIds)
        radarRec.set('similar_tasks', topMatches)
        radarRec.set('message', alertMessage)
        radarRec.set('action_type', 'pending_created')
        $app.save(radarRec)

        return e.json(200, {
          success: true,
          heldForReview: true,
          pendingTaskId: pendingRec.id,
          message:
            'A tarefa foi enviada para análise de um gestor porque foi identificada como igual ou similar a outra já existente no sistema, e só será cadastrada após a liberação.',
          similarTasks: topMatches,
        })
      }

      // =========================================================================
      // SE NÃO FOR DUPLICATA (entra direto no quadro de tarefas):
      // =========================================================================
      const originTaskId = (body.origin_task_id || body.origin_task || '').trim()

      const tasksCol = $app.findCollectionByNameOrId('tasks')
      const taskRec = new Record(tasksCol)
      taskRec.set('title', title)
      taskRec.set('description', description)
      taskRec.set('assignee', assignee)
      taskRec.set('deadline', deadline)
      taskRec.set('status', status)
      taskRec.set('sector', sector)
      taskRec.set('order', order)
      taskRec.set('checklist', checklist)
      taskRec.set('priority', priority)
      if (originTaskId) {
        taskRec.set('origin_task_id', originTaskId)
        taskRec.set('origin_task', originTaskId)
      }
      $app.save(taskRec)

      return e.json(200, {
        success: true,
        heldForReview: false,
        task: {
          id: taskRec.id,
          title: taskRec.getString('title'),
          status: taskRec.getString('status'),
          sector: taskRec.getString('sector'),
          assignee: taskRec.getString('assignee'),
        },
      })
    } catch (err) {
      console.error('Erro no radar de cadastro de tarefas:', err)
      return e.json(500, {
        error: err.message || 'Erro ao processar criação de tarefa com radar.',
      })
    }
  },
  $apis.requireAuth(),
)
