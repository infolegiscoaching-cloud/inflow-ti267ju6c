// Endpoint para o gestor aprovar ou reprovar tarefas pendentes de liberação
// Aprovar: cria o registro definitivo na coleção 'tasks', marca pending_task como 'aprovada' e notifica o criador.
// Reprovar: não cria na 'tasks', marca pending_task como 'reprovada' com justificativa e notifica o criador.

routerAdd(
  'POST',
  '/backend/v1/tasks/pending-action',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) {
        return e.json(401, { error: 'Autenticação necessária.' })
      }

      const isGestor = auth.getString('role') === 'gestor'
      if (!isGestor) {
        return e.forbiddenError('Apenas gestores podem aprovar ou reprovar pendências de tarefas.')
      }

      const body = e.requestInfo().body || {}
      const pendingTaskId = (body.pendingTaskId || '').trim()
      const action = (body.action || '').trim() // 'approve' | 'reject'
      const reviewNote = (body.reviewNote || '').trim()

      if (!pendingTaskId) {
        return e.badRequestError('ID da tarefa pendente é obrigatório.')
      }

      if (action !== 'approve' && action !== 'reject') {
        return e.badRequestError('Ação inválida. Use "approve" ou "reject".')
      }

      let pendingRec
      try {
        pendingRec = $app.findRecordById('pending_tasks', pendingTaskId)
      } catch (_) {
        return e.notFoundError('Tarefa pendente não encontrada.')
      }

      const currentStatus = pendingRec.getString('status')
      if (currentStatus !== 'em_analise') {
        return e.badRequestError(`Esta tarefa já foi avaliada anteriormente (${currentStatus}).`)
      }

      const reviewerId = auth.id
      const reviewerName = auth.getString('name') || 'Gestor'
      const creatorId = pendingRec.getString('created_by') || ''
      const title = pendingRec.getString('title')
      const sector = pendingRec.getString('sector')

      const nowIso = new Date().toISOString()
      pendingRec.set('reviewed_by', reviewerId)
      pendingRec.set('reviewer_name', reviewerName)
      pendingRec.set('review_note', reviewNote)
      pendingRec.set('reviewed_at', nowIso)

      let createdTaskId = null

      if (action === 'approve') {
        // APROVAR: Criar a tarefa na coleção 'tasks'
        const tasksCol = $app.findCollectionByNameOrId('tasks')
        const newTask = new Record(tasksCol)

        newTask.set('title', pendingRec.getString('title'))
        newTask.set('description', pendingRec.getString('description'))
        newTask.set('assignee', pendingRec.getString('assignee') || null)
        newTask.set('deadline', pendingRec.getString('deadline') || null)
        newTask.set('status', pendingRec.getString('target_status') || 'A Fazer')
        newTask.set('sector', pendingRec.getString('sector') || 'Geral')
        newTask.set('order', pendingRec.getFloat('order') || Date.now())

        // Preserva a prioridade escolhida pelo colaborador no fluxo de liberação
        const pendingPriority = pendingRec.getString('priority')
        if (['Urgente', 'Alta', 'Média', 'Baixa'].indexOf(pendingPriority) !== -1) {
          newTask.set('priority', pendingPriority)
        }

        const chk = pendingRec.get('checklist')
        if (chk) {
          newTask.set('checklist', chk)
        }

        // Preserva o histórico de transferências (quem transferiu, para quem e quando)
        const transferHistory = pendingRec.get('transfer_history')
        if (transferHistory) {
          newTask.set('transfer_history', transferHistory)
        }

        const originTaskId = pendingRec.getString('origin_task_id')
        if (originTaskId) {
          newTask.set('origin_task_id', originTaskId)
          newTask.set('origin_task', originTaskId)
        }

        $app.save(newTask)
        createdTaskId = newTask.id

        pendingRec.set('status', 'aprovada')
        pendingRec.set('approved_task_id', createdTaskId)
        $app.save(pendingRec)

        // Criar alerta no task_radar_alerts comunicando a liberação
        const targetUsers = []
        if (creatorId) targetUsers.push(creatorId)

        const radarCol = $app.findCollectionByNameOrId('task_radar_alerts')
        const radarRec = new Record(radarCol)
        radarRec.set('new_task', createdTaskId)
        radarRec.set('pending_task', pendingRec.id)
        radarRec.set('new_task_title', title)
        radarRec.set('new_task_sector', sector)
        radarRec.set('created_by', reviewerId)
        radarRec.set('creator_name', reviewerName)
        radarRec.set('target_users', targetUsers)
        radarRec.set(
          'message',
          `A tarefa "${title}" foi APROVADA pelo gestor ${reviewerName} e já está disponível no quadro de tarefas!${reviewNote ? ` Observação: ${reviewNote}` : ''}`,
        )
        radarRec.set('action_type', 'approved')
        $app.save(radarRec)

        return e.json(200, {
          success: true,
          action: 'approved',
          message: `A tarefa "${title}" foi aprovada e cadastrada com sucesso!`,
          taskId: createdTaskId,
        })
      } else {
        // REPROVAR: Apenas marca pending_task como 'reprovada', NÃO cria em tasks
        pendingRec.set('status', 'reprovada')
        $app.save(pendingRec)

        // Alerta avisando o colaborador que tentou cadastrar
        const targetUsers = []
        if (creatorId) targetUsers.push(creatorId)

        const radarCol = $app.findCollectionByNameOrId('task_radar_alerts')
        const radarRec = new Record(radarCol)
        radarRec.set('new_task', null)
        radarRec.set('pending_task', pendingRec.id)
        radarRec.set('new_task_title', title)
        radarRec.set('new_task_sector', sector)
        radarRec.set('created_by', reviewerId)
        radarRec.set('creator_name', reviewerName)
        radarRec.set('target_users', targetUsers)
        radarRec.set(
          'message',
          `A tarefa "${title}" foi REPROVADA pelo gestor ${reviewerName} devido à duplicidade/critérios de análise.${reviewNote ? ` Motivo informado: "${reviewNote}".` : ''}`,
        )
        radarRec.set('action_type', 'rejected')
        $app.save(radarRec)

        return e.json(200, {
          success: true,
          action: 'rejected',
          message: `A pendência da tarefa "${title}" foi reprovada. O solicitante foi notificado.`,
        })
      }
    } catch (err) {
      console.error('Erro na ação de tarefa pendente:', err)
      return e.json(500, {
        error: err.message || 'Erro ao processar aprovação/reprovação.',
      })
    }
  },
  $apis.requireAuth(),
)
