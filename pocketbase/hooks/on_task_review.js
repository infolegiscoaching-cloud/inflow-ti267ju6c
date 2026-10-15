// Hook executado quando uma tarefa é alterada.
// Quando uma tarefa entra em 'Em Revisão' (ex: colaborador clica em "Enviar para Revisão"),
// notificamos os gestores do sistema em tempo real gerando um alerta na coleção 'task_radar_alerts'
// com action_type = 'review_requested'.
onRecordAfterUpdateSuccess((e) => {
  e.next()
  const task = e.record
  const oldStatus = e.record.original().getString('status')
  const newStatus = task.getString('status')

  // Verificar se o status acabou de mudar para 'Em Revisão'
  if (newStatus !== 'Em Revisão' || oldStatus === 'Em Revisão') {
    return
  }

  try {
    const taskId = task.id
    const taskTitle = task.getString('title') || 'Tarefa sem título'
    const taskSector = task.getString('sector') || ''
    const assigneeId = task.getString('assignee') || ''

    // Descobrir quem é o colaborador que enviou
    let senderName = 'Colaborador'
    if (assigneeId) {
      try {
        const u = $app.findRecordById('users', assigneeId)
        senderName = u.getString('name') || senderName
      } catch (_) {}
    }

    // Buscar todos os gestores cadastrados no sistema
    const gestores = $app.findRecordsByFilter('users', 'role = "gestor"', '', 50, 0)
    const targetUserIds = []
    for (let i = 0; i < gestores.length; i++) {
      const gId = gestores[i].id
      // Não notificar o próprio usuário se ele por acaso for o gestor que enviou
      if (gId !== assigneeId) {
        targetUserIds.push(gId)
      }
    }

    if (targetUserIds.length === 0) {
      return
    }

    // Criar o alerta em task_radar_alerts
    const radarCol = $app.findCollectionByNameOrId('task_radar_alerts')
    const radarRec = new Record(radarCol)
    radarRec.set('new_task', taskId)
    radarRec.set('new_task_title', taskTitle)
    radarRec.set('new_task_sector', taskSector)
    radarRec.set('created_by', assigneeId || null)
    radarRec.set('creator_name', senderName)
    radarRec.set('target_users', targetUserIds)
    radarRec.set(
      'message',
      `O colaborador ${senderName} concluiu os itens da tarefa "${taskTitle}" e a enviou para sua revisão e aprovação.`,
    )
    radarRec.set('action_type', 'review_requested')
    $app.save(radarRec)
  } catch (err) {
    console.warn('Erro ao disparar notificação de revisão de tarefa:', err)
  }
}, 'tasks')
