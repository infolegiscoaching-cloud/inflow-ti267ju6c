// Hook de monitoramento / radar de tarefas recém-criadas diretamente na coleção tasks.
// REGRAS:
// 1. Se a tarefa foi criada ou atribuída a um gestor (role 'gestor'), NÃO gera alerta de duplicidade.
// 2. Para colaboradores, aplica critérios anti-falso-positivo e aciona $ai.chat antes de disparar alerta.
onRecordAfterCreateSuccess((e) => {
  e.next()
  const newTask = e.record
  const newTaskId = newTask.id
  const newTitle = newTask.getString('title') || ''
  const newDesc = newTask.getString('description') || ''
  const newSector = newTask.getString('sector') || ''
  const assigneeId = newTask.getString('assignee') || ''

  // Verificar se o assignee ou criador é gestor
  if (assigneeId) {
    try {
      const u = $app.findRecordById('users', assigneeId)
      if (u.getString('role') === 'gestor') {
        // Gestor não precisa de alerta de duplicidade
        return
      }
    } catch (_) {}
  }

  // Função interna de normalização de texto
  const normalize = (str) => {
    return (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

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

  const normNewTitle = normalize(newTitle)
  const newTokens = getSignificantTokens(`${newTitle} ${newDesc}`)
  if (newTokens.length === 0 && normNewTitle.length < 4) {
    return
  }

  try {
    // Buscar tarefas existentes (excluindo a recém-criada)
    const existingTasks = $app.findRecordsByFilter(
      'tasks',
      'id != {:currentId}',
      '-created',
      250,
      0,
      { currentId: newTaskId },
    )

    const candidateMatches = []

    for (let i = 0; i < existingTasks.length; i++) {
      const task = existingTasks[i]
      const oldTitle = task.getString('title') || ''
      const oldDesc = task.getString('description') || ''
      const oldSector = task.getString('sector') || ''
      const oldStatus = task.getString('status') || ''

      const normOldTitle = normalize(oldTitle)
      if (!normOldTitle) continue

      const isExactSameTitle = normNewTitle.length >= 4 && normNewTitle === normOldTitle

      const oldTokens = getSignificantTokens(`${oldTitle} ${oldDesc}`)
      if (oldTokens.length === 0 && !isExactSameTitle) continue

      let intersectionCount = 0
      const oldSet = {}
      for (let j = 0; j < oldTokens.length; j++) {
        oldSet[oldTokens[j]] = true
      }

      for (let j = 0; j < newTokens.length; j++) {
        if (oldSet[newTokens[j]]) {
          intersectionCount++
        }
      }

      const unionSize = newTokens.length + oldTokens.length - intersectionCount
      const jaccard = unionSize > 0 ? intersectionCount / unionSize : 0

      const isTitleSubstring =
        normNewTitle.length >= 8 &&
        normOldTitle.length >= 8 &&
        (normNewTitle.indexOf(normOldTitle) >= 0 || normOldTitle.indexOf(normNewTitle) >= 0)

      // Critério apurado: não alertar por termos genéricos soltos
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
          exactTitle: isExactSameTitle,
        })
      }
    }

    if (candidateMatches.length === 0) {
      return
    }

    candidateMatches.sort((a, b) => b.score - a.score || b.commonWords - a.commonWords)
    const topCandidates = candidateMatches.slice(0, 3)

    let confirmedMatches = []
    const exactMatch = topCandidates.find((c) => c.exactTitle)
    if (exactMatch) {
      confirmedMatches = [exactMatch]
    } else {
      // Camada de IA ($ai.chat) para evitar falso-positivo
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
                'Você é um auditor de duplicidade em sistema corporativo.\n' +
                'Tarefas com clientes, processos, datas ou meses de referência distintos NÃO SÃO DUPLICATAS.\n' +
                'Apenas confirme duplicata se for a MESMA atividade sendo recadastrada.\n' +
                'Responda estritamente em JSON: {"isDuplicate": true|false, "duplicateId": "<id se true ou null>"}',
            },
            {
              role: 'user',
              content:
                `NOVA TAREFA:\nTítulo: "${newTitle}"\nSetor: ${newSector}\nDescrição: ${newDesc}\n\n` +
                `TAREFAS EXISTENTES:\n${promptComparison}`,
            },
          ],
        })

        const content = aiResponse?.choices?.[0]?.message?.content || ''
        const jsonMatch = content.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0])
          if (parsed && parsed.isDuplicate) {
            const matched =
              topCandidates.find((c) => c.id === parsed.duplicateId) || topCandidates[0]
            confirmedMatches = [matched]
          }
        }
      } catch (aiErr) {
        // Fallback rígido: apenas se score >= 60 e 4 tokens em comum
        confirmedMatches = topCandidates.filter((c) => c.score >= 60 && c.commonWords >= 4)
      }
    }

    if (confirmedMatches.length === 0) {
      return
    }

    // Se já existe um alerta recente para esta mesma nova tarefa, não duplicar
    try {
      const existingAlerts = $app.findRecordsByFilter(
        'task_radar_alerts',
        'new_task = {:tId}',
        '-created',
        1,
        0,
        { tId: newTaskId },
      )
      if (existingAlerts.length > 0) return
    } catch (_) {}

    // Identificar gestores para notificar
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

    if (assigneeId && !seenMap[assigneeId]) {
      seenMap[assigneeId] = true
      targetUserIds.push(assigneeId)
    }

    // Determinar nome do autor / responsável
    let creatorName = 'Equipe'
    if (assigneeId) {
      try {
        const u = $app.findRecordById('users', assigneeId)
        creatorName = u.getString('name') || creatorName
      } catch (_) {}
    }

    const similarTitles = confirmedMatches
      .map((m) => `"${m.title}" (${m.sector || 'Geral'})`)
      .join(', ')
    const alertMessage = `Atenção: A nova tarefa "${newTitle}" possui conteúdo semelhante a tarefa(s) já existente(s): ${similarTitles}.`

    const radarCol = $app.findCollectionByNameOrId('task_radar_alerts')
    const radarRec = new Record(radarCol)
    radarRec.set('new_task', newTaskId)
    radarRec.set('new_task_title', newTitle)
    radarRec.set('new_task_sector', newSector)
    radarRec.set('created_by', assigneeId || null)
    radarRec.set('creator_name', creatorName)
    radarRec.set('target_users', targetUserIds)
    radarRec.set('similar_tasks', confirmedMatches)
    radarRec.set('message', alertMessage)
    radarRec.set('action_type', 'duplicate_detected')
    $app.save(radarRec)
  } catch (err) {
    console.warn('Erro ao processar radar de tarefas similares:', err)
  }
}, 'tasks')
