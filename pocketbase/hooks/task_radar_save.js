// Endpoint para salvar tarefa com checagem prévia do radar de similaridade/duplicidade.
// Se uma tarefa similar for encontrada e a flag forceRelease não for fornecida por um gestor:
// - A tarefa NÃO é gravada em 'tasks'
// - É salva em 'pending_tasks' com status 'em_analise'
// - Um alerta é gerado em 'task_radar_alerts' informando a pendência e os gestores
// Se nenhuma tarefa similar for detectada (ou se gestor liberar direto):
// - É cadastrada diretamente em 'tasks' normalmente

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

      if (!title) {
        return e.badRequestError('Título da tarefa é obrigatório.')
      }

      const isGestor = auth.getString('role') === 'gestor'
      const creatorId = auth.id
      const creatorName = auth.getString('name') || 'Colaborador'

      // Se for gestor e enviou forceRelease (ou auto-aprovação escolhida), pode cadastrar direto
      // Caso contrário, roda a verificação do radar de similaridade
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

      const newTokens = getSignificantTokens(`${title} ${description}`)

      let matches = []

      // Apenas busca similaridade se houver tokens significativos e não for forceRelease
      if (!forceRelease && newTokens.length > 0) {
        // Buscar tarefas existentes cadastradas na base
        const existingTasks = $app.findRecordsByFilter('tasks', '', '-created', 300, 0)

        for (let i = 0; i < existingTasks.length; i++) {
          const task = existingTasks[i]
          const oldTitle = task.getString('title') || ''
          const oldDesc = task.getString('description') || ''
          const oldSector = task.getString('sector') || ''
          const oldStatus = task.getString('status') || ''

          const oldTokens = getSignificantTokens(`${oldTitle} ${oldDesc}`)
          if (oldTokens.length === 0) continue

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

          const normNewTitle = normalize(title)
          const normOldTitle = normalize(oldTitle)
          const exactTitleMatch =
            normNewTitle.length > 3 &&
            (normNewTitle === normOldTitle ||
              normNewTitle.indexOf(normOldTitle) >= 0 ||
              normOldTitle.indexOf(normNewTitle) >= 0)

          const sameSector = sector && oldSector && sector.toLowerCase() === oldSector.toLowerCase()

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
      }

      // SE HOUVER DUPLICATA OU SIMILARIDADE DETECTADA:
      if (matches.length > 0 && !forceRelease) {
        matches.sort((a, b) => b.score - a.score || b.commonWords - a.commonWords)
        const topMatches = matches.slice(0, 4)

        const similarTitles = topMatches
          .map((m) => `"${m.title}" (${m.sector || 'Geral'})`)
          .join(', ')
        const reason = `Identificada similaridade com: ${similarTitles}`

        // Salvar em pending_tasks com status 'em_analise'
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
        pendingRec.set('created_by', creatorId)
        pendingRec.set('creator_name', creatorName)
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

      // SE NÃO DETECTOU SIMILARIDADE (OU FORCERELEASE POR GESTOR):
      // Cadastra normalmente na coleção 'tasks'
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
