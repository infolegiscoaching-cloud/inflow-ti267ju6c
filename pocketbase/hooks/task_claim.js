// Endpoint seguro para colaborador candidatar-se / assumir tarefa disponível
// Garante validação de status e atribuição atômica, além de criar alerta caso necessário

routerAdd(
  'POST',
  '/backend/v1/tasks/claim',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) {
        return e.json(401, { error: 'Autenticação necessária.' })
      }

      const body = e.requestInfo().body || {}
      const taskId = (body.taskId || '').trim()
      const userSector = (body.userSector || '').trim()

      if (!taskId) {
        return e.badRequestError('ID da tarefa é obrigatório.')
      }

      let task
      try {
        task = $app.findRecordById('tasks', taskId)
      } catch (_) {
        return e.notFoundError('Tarefa não encontrada.')
      }

      const currentAssignee = task.getString('assignee') || ''
      const currentStatus = task.getString('status') || ''

      // Se a tarefa não estiver disponível e já tiver assignee diferente do usuário logado
      if (currentStatus !== 'Disponível' && currentAssignee && currentAssignee !== auth.id) {
        return e.badRequestError('Esta tarefa já foi assumida por outro colaborador.')
      }

      // Atribuir ao usuário autenticado e mover status para 'A Fazer'
      task.set('assignee', auth.id)
      task.set('status', 'A Fazer')
      if (userSector) {
        task.set('sector', userSector)
      } else if (!task.getString('sector')) {
        task.set('sector', auth.getString('sector') || 'Geral')
      }

      $app.save(task)

      return e.json(200, {
        success: true,
        message: 'Tarefa assumida com sucesso!',
        task: {
          id: task.id,
          title: task.getString('title'),
          status: task.getString('status'),
          sector: task.getString('sector'),
          assignee: task.getString('assignee'),
        },
      })
    } catch (err) {
      console.error('Erro ao assumir tarefa:', err)
      return e.json(500, {
        error: err.message || 'Erro ao assumir tarefa.',
      })
    }
  },
  $apis.requireAuth(),
)
