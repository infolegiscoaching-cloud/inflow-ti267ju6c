// Endpoint para o gestor revisar tarefas avaliadas pela IA ou tarefas adiadas/com dependência:
// - Manter ou alterar pontuação de complexidade
// - Questionar a descrição da tarefa, o motivo do adiamento ou a dependência
// - Registrar a decisão no histórico transparente da tarefa
// Regra: Apenas usuários com role 'gestor' podem executar essa auditoria.

routerAdd(
  'POST',
  '/backend/v1/tasks/manager-review',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) {
        return e.json(401, { error: 'Autenticação necessária.' })
      }

      if (auth.getString('role') !== 'gestor') {
        return e.json(403, {
          error: 'Apenas gestores têm permissão para revisar e ajustar a pontuação das tarefas.',
        })
      }

      const body = e.requestInfo().body || {}
      const taskId = (body.taskId || '').trim()
      const action = (body.action || '').trim() // 'maintain' | 'adjust' | 'question'
      const questionTarget = (body.questionTarget || 'description').trim() // 'description' | 'postpone' | 'dependency' | 'score'
      const newScore = typeof body.newScore === 'number' ? body.newScore : null
      const reviewNotes = (body.notes || '').trim()
      const questionText = (body.question || '').trim()

      if (!taskId) {
        return e.badRequestError('ID da tarefa é obrigatório.')
      }

      if (!['maintain', 'adjust', 'question'].includes(action)) {
        return e.badRequestError('Ação inválida. Use maintain, adjust ou question.')
      }

      const task = $app.findRecordById('tasks', taskId)
      const currentUserId = auth.id
      const currentUserName = auth.getString('name') || 'Gestor'
      const nowIso = new Date().toISOString()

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

      const oldScore = task.getInt('complexity_score') || 0
      let updatedScore = oldScore
      let reviewStatus = 'mantido'

      if (action === 'maintain') {
        reviewStatus = 'mantido'
        task.set('is_suspicious', false)
      } else if (action === 'adjust') {
        if (newScore === null || isNaN(newScore) || newScore < 1 || newScore > 10) {
          return e.badRequestError('Para ajuste, a nova pontuação deve ser um número entre 1 e 10.')
        }
        updatedScore = Math.round(newScore)
        reviewStatus = 'ajustado'
        task.set('complexity_score', updatedScore)
        task.set('is_suspicious', false)

        // Atualizar nível de acordo com novos pontos
        let newLevel = 'baixa'
        if (updatedScore >= 9) newLevel = 'muito_alta'
        else if (updatedScore >= 7) newLevel = 'alta'
        else if (updatedScore >= 4) newLevel = 'media'
        task.set('complexity_level', newLevel)
      } else if (action === 'question') {
        if (!questionText) {
          return e.badRequestError('Informe o questionamento a ser enviado ao colaborador.')
        }
        reviewStatus = 'questionado'
        task.set('manager_question', questionText)
      }

      task.set('manager_review_status', reviewStatus)
      task.set('manager_review_notes', reviewNotes)
      task.set('reviewed_by', currentUserId)
      task.set('reviewed_at', nowIso)

      // Registrar no histórico transparente
      const historyEntry = {
        action: `manager_${action}`,
        question_target: action === 'question' ? questionTarget : '',
        timestamp: nowIso,
        user_id: currentUserId,
        user_name: currentUserName,
        user_role: 'gestor',
        old_score: oldScore,
        new_score: updatedScore,
        notes: reviewNotes,
        question: questionText,
      }
      existingHistory.unshift(historyEntry)
      task.set('completion_history', JSON.stringify(existingHistory))

      $app.save(task)

      // Se questionou ou ajustou a pontuação de um colaborador, notificar o responsável
      const assigneeId = task.getString('assignee') || ''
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

          let alertMsg = ''
          if (action === 'question') {
            const targetLabel =
              questionTarget === 'postpone'
                ? 'o motivo do adiamento da'
                : questionTarget === 'dependency'
                  ? 'a dependência da'
                  : questionTarget === 'score'
                    ? 'a pontuação da'
                    : 'a conclusão da'
            alertMsg = `O gestor ${currentUserName} questionou ${targetLabel} sua tarefa "${task.getString('title')}": "${questionText}".`
          } else if (action === 'adjust') {
            alertMsg = `O gestor ${currentUserName} revisou e ajustou os pontos da tarefa "${task.getString('title')}" de ${oldScore} para ${updatedScore} pts.`
          } else {
            alertMsg = `O gestor ${currentUserName} homologou a pontuação de ${oldScore} pts da sua tarefa "${task.getString('title')}".`
          }

          alertRec.set('message', alertMsg)
          alertRec.set('action_type', action === 'question' ? 'task_questioned' : 'task_audited')
          $app.save(alertRec)
        } catch (alertErr) {
          console.warn('Erro ao notificar colaborador sobre revisão de gestor:', alertErr)
        }
      }

      return e.json(200, {
        success: true,
        task: {
          id: task.id,
          title: task.getString('title'),
          complexity_score: task.getInt('complexity_score'),
          complexity_level: task.getString('complexity_level'),
          manager_review_status: reviewStatus,
          manager_question: task.getString('manager_question'),
          manager_review_notes: task.getString('manager_review_notes'),
          reviewed_at: nowIso,
        },
      })
    } catch (err) {
      console.error('Erro no endpoint de revisão do gestor:', err)
      return e.json(500, {
        error: err.message || 'Erro ao processar revisão da tarefa.',
      })
    }
  },
  $apis.requireAuth(),
)
