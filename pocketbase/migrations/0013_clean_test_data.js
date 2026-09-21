migrate(
  (app) => {
    // 1. Limpar todas as coleções operacionais que continham dados de demonstração
    const collectionsToClean = [
      'chat_messages',
      'chat_conversations',
      'checklist_items',
      'monthly_checklists',
      'sector_routines',
      'tasks',
      'appointments',
      'leads',
    ]

    for (const name of collectionsToClean) {
      try {
        const col = app.findCollectionByNameOrId(name)
        app.truncateCollection(col)
      } catch (err) {
        console.warn('Erro ao truncar coleção ' + name + ':', err)
      }
    }

    // 2. Limpar os usuários de demonstração da coleção users
    // Todos os usuários anteriores eram fictícios de demonstração.
    try {
      const allUsers = app.findRecordsByFilter('_pb_users_auth_', '', '', 100, 0)
      for (const u of allUsers) {
        try {
          app.delete(u)
        } catch (delErr) {
          console.warn('Erro ao deletar usuário ' + u.id + ':', delErr)
        }
      }
    } catch (usersErr) {
      console.warn('Erro ao listar usuários para limpeza:', usersErr)
    }

    // 3. Garantir os 6 setores estruturais essenciais (Gestão, Marketing, TI, Fiscal, Contábil, RH)
    const initialSectors = [
      {
        name: 'Gestão',
        description:
          'Diretoria executiva, planejamento estratégico, liderança e indicadores globais.',
        color: '#6366f1',
      },
      {
        name: 'Marketing',
        description: 'Campanhas de aquisição, branding, mídias sociais e redação de conteúdo.',
        color: '#a855f7',
      },
      {
        name: 'TI',
        description: 'Infraestrutura em nuvem, suporte técnico, desenvolvimento e segurança.',
        color: '#10b981',
      },
      {
        name: 'Fiscal',
        description: 'Apurações tributárias, declarações acessórias, SPED e emissão de guias.',
        color: '#f59e0b',
      },
      {
        name: 'Contábil',
        description:
          'Conciliações bancárias, balancetes patrimoniais, DRE e fechamentos contábeis.',
        color: '#3b82f6',
      },
      {
        name: 'RH',
        description: 'Folha de pagamento, benefícios, admissões, rescisões e eSocial.',
        color: '#f43f5e',
      },
    ]

    try {
      const sectorsCol = app.findCollectionByNameOrId('sectors')
      for (const s of initialSectors) {
        try {
          app.findFirstRecordByData('sectors', 'name', s.name)
        } catch (_) {
          const rec = new Record(sectorsCol)
          rec.set('name', s.name)
          rec.set('description', s.description)
          rec.set('color', s.color)
          app.save(rec)
        }
      }
    } catch (secColErr) {
      console.warn('Erro ao verificar/criar setores estruturais:', secColErr)
    }
  },
  (_app) => {
    // Reversão não é necessária pois foi uma limpeza de dados de teste
  },
)
