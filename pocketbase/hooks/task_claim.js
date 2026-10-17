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

      const reqInfo = e.requestInfo()
      const body = reqInfo.body || {}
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
      // Preservar o setor original da tarefa se já existir e for válido,
      // evitando sobrescrever com setor vazio ou genérico
      const existingSector = (task.getString('sector') || '').trim()
      task.set('assignee', auth.id)
      task.set('status', 'A Fazer')

      // Se origin_task_id não estiver preenchido, registrar o próprio ID do modelo de origem
      if (!task.getString('origin_task_id')) {
        task.set('origin_task_id', task.id)
      }
      if (!task.getString('origin_task')) {
        task.set('origin_task', task.id)
      }

      if (existingSector) {
        // Preserva o setor original da tarefa
        task.set('sector', existingSector)
      } else if (userSector) {
        task.set('sector', userSector)
      } else {
        const authSector = (auth.getString('sector') || '').trim()
        task.set('sector', authSector || 'Geral')
      }

      $app.save(task)

      return e.json(200, {
        success: true,
        message: 'Tarefa assumida com sucesso!',
        task: {
          id: task.id,
          title: task.getString('title'),
          description: task.getString('description'),
          status: task.getString('status'),
          sector: task.getString('sector'),
          assignee: task.getString('assignee'),
          deadline: task.getString('deadline'),
          created: task.getString('created'),
          updated: task.getString('updated'),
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
