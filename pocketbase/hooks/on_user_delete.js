// Hook disparado antes de excluir um usuário para limpar referências ou desvincular tarefas/compromissos/conversas
onRecordDelete((e) => {
  const deletedUserId = e.record.id

  try {
    // 1. Limpar assignee de tarefas
    const tasks = $app.findRecordsByFilter('tasks', 'assignee = {:userId}', '', 500, 0, {
      userId: deletedUserId,
    })
    for (let i = 0; i < tasks.length; i++) {
      tasks[i].set('assignee', null)
      $app.save(tasks[i])
    }
  } catch (err) {
    console.warn('Erro ao desvincular tarefas do usuário excluído:', err)
  }

  try {
    // 2. Limpar assignee de appointments
    const appointments = $app.findRecordsByFilter(
      'appointments',
      'assignee = {:userId}',
      '',
      500,
      0,
      { userId: deletedUserId },
    )
    for (let i = 0; i < appointments.length; i++) {
      appointments[i].set('assignee', null)
      $app.save(appointments[i])
    }
  } catch (err) {
    console.warn('Erro ao desvincular compromissos do usuário excluído:', err)
  }

  try {
    // 3. Limpar assignee de leads
    const leads = $app.findRecordsByFilter('leads', 'assignee = {:userId}', '', 500, 0, {
      userId: deletedUserId,
    })
    for (let i = 0; i < leads.length; i++) {
      leads[i].set('assignee', null)
      $app.save(leads[i])
    }
  } catch (err) {
    console.warn('Erro ao desvincular leads do usuário excluído:', err)
  }

  try {
    // 4. Remover usuário da lista de participantes de conversas de chat
    const convs = $app.findRecordsByFilter(
      'chat_conversations',
      'participants ~ {:userId}',
      '',
      200,
      0,
      { userId: deletedUserId },
    )
    for (let i = 0; i < convs.length; i++) {
      const parts = convs[i].getStringSlice('participants') || []
      const filtered = []
      for (let j = 0; j < parts.length; j++) {
        if (parts[j] !== deletedUserId) {
          filtered.push(parts[j])
        }
      }
      convs[i].set('participants', filtered)
      $app.save(convs[i])
    }
  } catch (err) {
    console.warn('Erro ao atualizar participantes de conversas do usuário excluído:', err)
  }

  e.next()
}, 'users')
