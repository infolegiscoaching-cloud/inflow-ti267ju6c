// Endpoint seguro para adiar uma tarefa:
// 1. Exige motivo do adiamento (com tamanho mínimo) e novo prazo (data + horário).
// 2. Registra no histórico da tarefa (completion_history) com data, horário e autor.
// 3. Marca a flag is_postponed = true e incrementa postpone_count.
// 4. Salva o novo prazo e o histórico para consulta do gestor.
// 5. Gera alerta em tempo real para os gestores notificando sobre o adiamento.

routerAdd(
  'POST',
  '/backend/v1/tasks/postpone',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) {
        return e.json(401, { error: 'Autenticação necessária.' })
      }

      const body = e.requestInfo().body || {}
      const taskId = (body.taskId || '').trim()
      const postponeReason = (body.reason || '').trim()
      const newDeadline = (body.newDeadline || '').trim()

      if (!taskId) {
        return e.badRequestError('ID da tarefa é obrigatório.')
      }

      // Motivo obrigatório com mínimo de 15 caracteres
      if (!postponeReason || postponeReason.length < 15) {
        return e.badRequestError(
          'O motivo do adiamento é obrigatório e deve conter pelo menos 15 caracteres.',
        )
      }

      // Novo prazo obrigatório
      if (!newDeadline) {
        return e.badRequestError('O novo prazo (data e horário) é obrigatório.')
      }

      const task = $app.findRecordById('tasks', taskId)
      const currentUserId = auth.id
      const currentUserName = auth.getString('name') || 'Colaborador'
      const isGestor = auth.getString('role') === 'gestor'
      const assigneeId = task.getString('assignee') || ''

      // Permissão: responsável ou gestor
      if (!isGestor && assigneeId && assigneeId !== currentUserId) {
        return e.json(403, {
          error: 'Você só pode adiar tarefas atribuídas a você.',
        })
      }

      const nowIso = new Date().toISOString()
      const oldDeadline = task.getString('deadline') || ''
      const originalDeadline = task.getString('original_deadline') || oldDeadline

      // Formatar novo prazo para formato PocketBase (ISO)
      let formattedDeadline = newDeadline
      try {
        const clean = newDeadline.replace(' ', 'T')
        const d = new Date(clean)
        if (isNaN(d.getTime())) {
          return e.badRequestError('Formato de novo prazo inválido.')
        }
        formattedDeadline = d.toISOString().replace('T', ' ').substring(0, 19) + 'Z'
      } catch (_) {
        return e.badRequestError('Data ou horário de prazo inválido.')
      }

      // Histórico existente
      let existingHistory = []
      try {
        const histRaw = task.get('completion_history')
        if (Array.isArray(histRaw)) {
          existingHistory = histRaw
        } else if (typeof histRaw === 'string' && histRaw.trim()) {
          const parsed = JSON.parse(histRaw)
          if (Array.isArray(parsed)) {
            existingHistory = parsed
          } else if (parsed && typeof parsed === 'object') {
            existingHistory = [parsed]
          }
        }
      } catch (_) {
        existingHistory = []
      }

      if (!Array.isArray(existingHistory)) {
        existingHistory = []
      }

      const currentCount = task.getInt('postpone_count') || 0
      const newCount = currentCount + 1

      const historyEntry = {
        action: 'postponed',
        timestamp: nowIso,
        user_id: currentUserId,
        user_name: currentUserName,
        user_role: auth.getString('role') || 'colaborador',
        postpone_reason: postponeReason,
        old_deadline: oldDeadline,
        new_deadline: formattedDeadline,
        postpone_number: newCount,
      }

      existingHistory.unshift(historyEntry)

      task.set('is_postponed', true)
      task.set('postpone_count', newCount)
      task.set('postpone_reason', postponeReason)
      task.set('postponed_at', nowIso)
      task.set('postponed_by', currentUserId)
      task.set('deadline', formattedDeadline)
      if (!task.getString('original_deadline') && oldDeadline) {
        task.set('original_deadline', oldDeadline)
      }
      task.set('completion_history', JSON.stringify(existingHistory))

      $app.save(task)

      // Notificar gestores em tempo real
      try {
        const gestores = $app.findRecordsByFilter('users', 'role = "gestor"', '', 50, 0)
        const targetUserIds = []
        for (let i = 0; i < gestores.length; i++) {
          if (gestores[i].id !== currentUserId) {
            targetUserIds.push(gestores[i].id)
          }
        }

        if (targetUserIds.length > 0) {
          const radarCol = $app.findCollectionByNameOrId('task_radar_alerts')
          const alertRec = new Record(radarCol)
          alertRec.set('new_task', task.id)
          alertRec.set('new_task_title', task.getString('title'))
          alertRec.set('new_task_sector', task.getString('sector'))
          alertRec.set('created_by', currentUserId)
          alertRec.set('creator_name', currentUserName)
          alertRec.set('target_users', targetUserIds)
          alertRec.set(
            'message',
            `A tarefa "${task.getString('title')}" foi adiada por ${currentUserName} (${newCount}ª vez). Motivo: "${postponeReason}". Novo prazo: ${newDeadline}.`,
          )
          alertRec.set('action_type', 'task_postponed')
          $app.save(alertRec)
        }
      } catch (alertErr) {
        console.warn('Erro ao disparar alerta de tarefa adiada:', alertErr)
      }

      return e.json(200, {
        success: true,
        task: {
          id: task.id,
          title: task.getString('title'),
          deadline: formattedDeadline,
          is_postponed: true,
          postpone_count: newCount,
          postpone_reason: postponeReason,
        },
      })
    } catch (err) {
      console.error('Erro no endpoint de adiamento de tarefa:', err)
      return e.json(500, {
        error: err.message || 'Erro ao processar adiamento da tarefa.',
      })
    }
  },
  $apis.requireAuth(),
)
