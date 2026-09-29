// Endpoint seguro para registrar ou resolver dependência de terceiros:
// 1. Permite registrar dependência com colaborador responsável e mensagem.
// 2. Dispara alerta em tempo real (popup + som) na coleção task_radar_alerts para o responsável.
// 3. Permite marcar como resolvida quando o terceiro liberar o que foi pedido.

routerAdd(
  'POST',
  '/backend/v1/tasks/dependency',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) {
        return e.json(401, { error: 'Autenticação necessária.' })
      }

      const body = e.requestInfo().body || {}
      const taskId = (body.taskId || '').trim()
      const action = (body.action || 'set').trim() // 'set' | 'resolve'
      const dependencyUserId = (body.dependencyUserId || '').trim()
      const dependencyMessage = (body.message || '').trim()

      if (!taskId) {
        return e.badRequestError('ID da tarefa é obrigatório.')
      }

      const task = $app.findRecordById('tasks', taskId)
      const currentUserId = auth.id
      const currentUserName = auth.getString('name') || 'Colaborador'
      const isGestor = auth.getString('role') === 'gestor'
      const assigneeId = task.getString('assignee') || ''

      // Permissão: responsável, gestor ou o próprio colaborador dependente (para resolver)
      const isDependencyUser = task.getString('dependency_user') === currentUserId
      if (!isGestor && assigneeId !== currentUserId && !isDependencyUser) {
        return e.json(403, {
          error: 'Você não tem permissão para alterar dependências desta tarefa.',
        })
      }

      const nowIso = new Date().toISOString()

      // Histórico de dependências
      let existingDepHistory = []
      try {
        const histRaw = task.get('dependency_history')
        if (Array.isArray(histRaw)) {
          existingDepHistory = histRaw
        } else if (typeof histRaw === 'string' && histRaw.trim()) {
          const parsed = JSON.parse(histRaw)
          if (Array.isArray(parsed)) {
            existingDepHistory = parsed
          } else if (parsed && typeof parsed === 'object') {
            existingDepHistory = [parsed]
          }
        }
      } catch (_) {
        existingDepHistory = []
      }

      if (!Array.isArray(existingDepHistory)) {
        existingDepHistory = []
      }

      if (action === 'set') {
        if (!dependencyUserId) {
          return e.badRequestError('Selecione o colaborador responsável pela dependência.')
        }
        if (!dependencyMessage || dependencyMessage.length < 5) {
          return e.badRequestError(
            'Descreva o que o colaborador precisa liberar ou fazer (mínimo de 5 caracteres).',
          )
        }

        const targetUser = $app.findRecordById('users', dependencyUserId)
        const targetUserName = targetUser.getString('name') || 'Colaborador'

        task.set('has_dependency', true)
        task.set('dependency_user', dependencyUserId)
        task.set('dependency_message', dependencyMessage)
        task.set('dependency_status', 'pendente')
        task.set('dependency_communicated_at', nowIso)

        const historyEntry = {
          action: 'dependency_registered',
          timestamp: nowIso,
          created_by_id: currentUserId,
          created_by_name: currentUserName,
          dependency_user_id: dependencyUserId,
          dependency_user_name: targetUserName,
          message: dependencyMessage,
          status: 'pendente',
        }
        existingDepHistory.unshift(historyEntry)
        task.set('dependency_history', JSON.stringify(existingDepHistory))

        $app.save(task)

        // DISPARAR ALERTA EM TEMPO REAL PARA O COLABORADOR MARCADO
        try {
          const radarCol = $app.findCollectionByNameOrId('task_radar_alerts')
          const alertRec = new Record(radarCol)
          alertRec.set('new_task', task.id)
          alertRec.set('new_task_title', task.getString('title'))
          alertRec.set('new_task_sector', task.getString('sector'))
          alertRec.set('created_by', currentUserId)
          alertRec.set('creator_name', currentUserName)
          alertRec.set('target_users', [dependencyUserId])
          alertRec.set(
            'message',
            `Atenção: Você foi marcado como responsável pela liberação da tarefa "${task.getString('title')}" por ${currentUserName}: "${dependencyMessage}".`,
          )
          alertRec.set('action_type', 'task_dependency_alert')
          $app.save(alertRec)
        } catch (alertErr) {
          console.warn('Erro ao disparar alerta de dependência para o usuário:', alertErr)
        }
      } else if (action === 'resolve') {
        task.set('dependency_status', 'resolvido')

        const historyEntry = {
          action: 'dependency_resolved',
          timestamp: nowIso,
          resolved_by_id: currentUserId,
          resolved_by_name: currentUserName,
          note: body.note || 'Dependência marcada como liberada/resolvida.',
          status: 'resolvido',
        }
        existingDepHistory.unshift(historyEntry)
        task.set('dependency_history', JSON.stringify(existingDepHistory))

        $app.save(task)

        // Notificar o assignee da tarefa se outra pessoa resolveu
        if (assigneeId && assigneeId !== currentUserId) {
          try {
            const radarCol = $app.findCollectionByNameOrId('task_radar_alerts')
            const alertRec = new Record(radarCol)
            alertRec.set('new_task', task.id)
            alertRec.set('new_task_title', task.getString('title'))
            alertRec.set('new_task_sector', task.getString('sector'))
            alertRec.set('created_by', currentUserId)
            alertRec.set('creator_name', currentUserName)
            alertRec.set('target_users', [assigneeId])
            alertRec.set(
              'message',
              `Boa notícia! ${currentUserName} liberou a pendência da sua tarefa "${task.getString('title')}". Agora você pode dar continuidade.`,
            )
            alertRec.set('action_type', 'task_dependency_resolved')
            $app.save(alertRec)
          } catch (alertErr) {
            console.warn('Erro ao notificar resolução de dependência:', alertErr)
          }
        }
      }

      return e.json(200, {
        success: true,
        task: {
          id: task.id,
          title: task.getString('title'),
          has_dependency: task.getBool('has_dependency'),
          dependency_user: task.getString('dependency_user'),
          dependency_message: task.getString('dependency_message'),
          dependency_status: task.getString('dependency_status'),
          dependency_communicated_at: task.getString('dependency_communicated_at'),
        },
      })
    } catch (err) {
      console.error('Erro no endpoint de dependência de tarefa:', err)
      return e.json(500, {
        error: err.message || 'Erro ao processar dependência da tarefa.',
      })
    }
  },
  $apis.requireAuth(),
)
