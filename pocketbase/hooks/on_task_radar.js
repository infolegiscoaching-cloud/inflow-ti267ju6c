// Hook de monitoramento / radar de tarefas recém-criadas.
// Identifica tarefas pré-existentes com contexto ou termos equivalentes e gera um alerta
// não-bloqueante na coleção 'task_radar_alerts' para o criador e para os gestores.

onRecordAfterCreateSuccess((e) => {
  const newTask = e.record
  const newTaskId = newTask.id
  const newTitle = newTask.getString('title') || ''
  const newDesc = newTask.getString('description') || ''
  const newSector = newTask.getString('sector') || ''
  const assigneeId = newTask.getString('assignee') || ''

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

  const newTokens = getSignificantTokens(`${newTitle} ${newDesc}`)
  if (newTokens.length === 0) {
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

    const matches = []

    for (let i = 0; i < existingTasks.length; i++) {
      const task = existingTasks[i]
      const oldTitle = task.getString('title') || ''
      const oldDesc = task.getString('description') || ''
      const oldSector = task.getString('sector') || ''
      const oldStatus = task.getString('status') || ''

      const oldTokens = getSignificantTokens(`${oldTitle} ${oldDesc}`)
      if (oldTokens.length === 0) continue

      // Interseção e Jaccard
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

      // Similaridade exata de títulos normalizados
      const normNewTitle = normalize(newTitle)
      const normOldTitle = normalize(oldTitle)
      const exactTitleMatch =
        normNewTitle.length > 3 &&
        (normNewTitle === normOldTitle ||
          normNewTitle.indexOf(normOldTitle) >= 0 ||
          normOldTitle.indexOf(normNewTitle) >= 0)

      // Se compartilha setor, bônus de relevância
      const sameSector =
        newSector && oldSector && newSector.toLowerCase() === oldSector.toLowerCase()

      // Critério de similaridade provável:
      // 1. Títulos muito similares (inclusão mútua ou exato)
      // 2. Coeficiente Jaccard >= 0.35
      // 3. Pelo menos 2 tokens significativos em comum no mesmo setor, ou >= 3 em setores quaisquer
      const isSimilar =
        exactTitleMatch ||
        jaccard >= 0.35 ||
        (sameSector && intersectionCount >= 2) ||
        intersectionCount >= 3

      if (isSimilar) {
        matches.push({
          id: task.id,
          title: oldTitle,
          sector: oldSector,
          status: oldStatus,
          score: Math.round(jaccard * 100),
          commonWords: intersectionCount,
        })
      }
    }

    if (matches.length === 0) {
      return
    }

    // Ordenar as tarefas mais similares primeiro e limitar a 4
    matches.sort((a, b) => b.score - a.score || b.commonWords - a.commonWords)
    const topMatches = matches.slice(0, 4)

    // Identificar gestores e criador para notificar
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

    // Se assigneeId existe, incluir nos alvos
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

    // Montar texto descritivo do alerta em português claro
    const similarTitles = topMatches.map((m) => `"${m.title}" (${m.sector || 'Geral'})`).join(', ')
    const alertMessage = `Atenção: A nova tarefa "${newTitle}" possui conteúdo ou objetivo semelhante a tarefa(s) já existente(s): ${similarTitles}. Verifique se não se trata de duplicidade.`

    // Gravar o alerta na coleção 'task_radar_alerts'
    const radarCol = $app.findCollectionByNameOrId('task_radar_alerts')
    const radarRec = new Record(radarCol)
    radarRec.set('new_task', newTaskId)
    radarRec.set('new_task_title', newTitle)
    radarRec.set('new_task_sector', newSector)
    radarRec.set('created_by', assigneeId || null)
    radarRec.set('creator_name', creatorName)
    radarRec.set('target_users', targetUserIds)
    radarRec.set('similar_tasks', topMatches)
    radarRec.set('message', alertMessage)
    $app.save(radarRec)
  } catch (err) {
    console.warn('Erro ao processar radar de tarefas similares:', err)
  }
}, 'tasks')
