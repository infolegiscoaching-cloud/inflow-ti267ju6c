migrate(
  (app) => {
    const tasksCol = app.findCollectionByNameOrId('tasks')
    const appointmentsCol = app.findCollectionByNameOrId('appointments')

    let ricardo, ana, bruno, carla
    try {
      ricardo = app.findAuthRecordByEmail('_pb_users_auth_', 'infolegis.coaching@gmail.com')
    } catch (_) {}
    try {
      ana = app.findAuthRecordByEmail('_pb_users_auth_', 'ana.marketing@example.com')
    } catch (_) {}
    try {
      bruno = app.findAuthRecordByEmail('_pb_users_auth_', 'bruno.marketing@example.com')
    } catch (_) {}
    try {
      carla = app.findAuthRecordByEmail('_pb_users_auth_', 'carla.ti@example.com')
    } catch (_) {}

    // Current date helpers for dynamic & overdue dates
    const now = new Date()
    const getIsoDate = (offsetDays) => {
      const d = new Date(now.getTime() + offsetDays * 86400000)
      return d.toISOString().replace('T', ' ').substring(0, 19) + 'Z'
    }

    const tasksData = [
      // Marketing Tasks
      {
        title: 'Campanha de Verão 2025',
        description:
          'Planejar cronograma de postagens, banners para redes sociais e parcerias com influenciadores.',
        assignee: ana ? ana.id : null,
        deadline: getIsoDate(5),
        status: 'A Fazer',
        sector: 'Marketing',
        order: 1,
      },
      {
        title: 'Análise de Métricas do Google Ads',
        description:
          'Avaliar CAC, CPC e ROAS das campanhas do último mês e preparar relatório comparativo.',
        assignee: bruno ? bruno.id : null,
        deadline: getIsoDate(2),
        status: 'Em Andamento',
        sector: 'Marketing',
        order: 2,
      },
      {
        title: 'Redação do E-book de Lançamento',
        description: 'Finalizar os capítulos 3 e 4 do guia prático sobre automação de processos.',
        assignee: ana ? ana.id : null,
        deadline: getIsoDate(-2), // Overdue!
        status: 'Em Andamento',
        sector: 'Marketing',
        order: 3,
      },
      {
        title: 'Identidade Visual para Evento Anual',
        description: 'Aprovação de paleta de cores, crachás e backdrop com a diretoria.',
        assignee: bruno ? bruno.id : null,
        deadline: getIsoDate(-5), // Overdue
        status: 'Concluído',
        sector: 'Marketing',
        order: 4,
      },
      {
        title: 'Disparo de Newsletter Mensal',
        description: 'Segmentação da base de leads ativos e teste A/B no assunto do e-mail.',
        assignee: ana ? ana.id : null,
        deadline: getIsoDate(1),
        status: 'A Fazer',
        sector: 'Marketing',
        order: 5,
      },

      // TI Tasks
      {
        title: 'Configuração do Servidor de Staging',
        description:
          'Configurar cluster Kubernetes, provisionar banco de dados réplica e configurar certificados SSL.',
        assignee: carla ? carla.id : null,
        deadline: getIsoDate(3),
        status: 'A Fazer',
        sector: 'TI',
        order: 1,
      },
      {
        title: 'Correção de Vulnerabilidade no Gateway',
        description: 'Aplicar patch de segurança e atualizar dependências de autenticação.',
        assignee: carla ? carla.id : null,
        deadline: getIsoDate(-1), // Overdue!
        status: 'Em Andamento',
        sector: 'TI',
        order: 2,
      },
      {
        title: 'Implementação de Backup Automatizado',
        description: 'Configurar snapshots diários no S3 com política de retenção de 30 dias.',
        assignee: carla ? carla.id : null,
        deadline: getIsoDate(7),
        status: 'Concluído',
        sector: 'TI',
        order: 3,
      },
      {
        title: 'Otimização de Queries no Dashboard',
        description:
          'Criar índices nas tabelas de logs e histórico de acessos para reduzir latência.',
        assignee: carla ? carla.id : null,
        deadline: getIsoDate(4),
        status: 'A Fazer',
        sector: 'TI',
        order: 4,
      },

      // Gestão Tasks
      {
        title: 'Planejamento Estratégico Q4',
        description:
          'Revisar OKRs do próximo trimestre com líderes de setor e estimar orçamento operacional.',
        assignee: ricardo ? ricardo.id : null,
        deadline: getIsoDate(10),
        status: 'Em Andamento',
        sector: 'Gestão',
        order: 1,
      },
      {
        title: 'Aprovação de Contratações 2025',
        description:
          'Validar abertura de 2 vagas para desenvolvedor sênior e 1 para analista de growth.',
        assignee: ricardo ? ricardo.id : null,
        deadline: getIsoDate(-3), // Overdue!
        status: 'A Fazer',
        sector: 'Gestão',
        order: 2,
      },
      {
        title: 'Fechamento de Parceria Corporativa',
        description: 'Assinatura do contrato de prestação de serviços com novo cliente enterprise.',
        assignee: ricardo ? ricardo.id : null,
        deadline: getIsoDate(8),
        status: 'Concluído',
        sector: 'Gestão',
        order: 3,
      },
    ]

    for (const t of tasksData) {
      try {
        app.findFirstRecordByData('tasks', 'title', t.title)
      } catch (_) {
        const rec = new Record(tasksCol)
        rec.set('title', t.title)
        rec.set('description', t.description)
        if (t.assignee) rec.set('assignee', t.assignee)
        rec.set('deadline', t.deadline)
        rec.set('status', t.status)
        rec.set('sector', t.sector)
        rec.set('order', t.order)
        app.save(rec)
      }
    }

    const appointmentsData = [
      // Marketing Appointments
      {
        title: 'Reunião Daily Mkt',
        description: 'Alinhamento diário rápido de entregas, bloqueios e prioridades da semana.',
        assignee: ana ? ana.id : null,
        date: getIsoDate(1),
        time: '09:30',
        urgency: 'Pouco Urgente',
        sector: 'Marketing',
      },
      {
        title: 'Briefing da Nova Campanha com Agência',
        description:
          'Apresentação dos conceitos criativos e metas de conversão para o time parceiro.',
        assignee: bruno ? bruno.id : null,
        date: getIsoDate(2),
        time: '14:00',
        urgency: 'Urgente',
        sector: 'Marketing',
      },
      {
        title: 'Aprovação Imediata de Orçamento Ads',
        description: 'Liberar verba extra antes do encerramento da janela de lances promocionais.',
        assignee: ana ? ana.id : null,
        date: getIsoDate(0), // Today
        time: '17:00',
        urgency: 'Extremamente Urgente',
        sector: 'Marketing',
      },

      // TI Appointments
      {
        title: 'Incidente Crítico: Bug em Produção',
        description: 'War room para investigar erro 500 no checkout reportado por clientes ativos.',
        assignee: carla ? carla.id : null,
        date: getIsoDate(0), // Today
        time: '11:00',
        urgency: 'Extremamente Urgente',
        sector: 'TI',
      },
      {
        title: 'Planejamento de Sprint & Code Review',
        description: 'Estimativa de pontos de história e revisão dos PRs pendentes da arquitetura.',
        assignee: carla ? carla.id : null,
        date: getIsoDate(3),
        time: '15:30',
        urgency: 'Pouco Urgente',
        sector: 'TI',
      },
      {
        title: 'Manutenção Preventiva de Banco de Dados',
        description: 'Janela de manutenção programada fora do horário de pico para reindexação.',
        assignee: carla ? carla.id : null,
        date: getIsoDate(1),
        time: '22:00',
        urgency: 'Urgente',
        sector: 'TI',
      },

      // Gestão Appointments
      {
        title: 'Conselho de Diretores Executivos',
        description: 'Apresentação dos resultados financeiros e expansão de mercado do trimestre.',
        assignee: ricardo ? ricardo.id : null,
        date: getIsoDate(4),
        time: '10:00',
        urgency: 'Urgente',
        sector: 'Gestão',
      },
      {
        title: 'Alinhamento 1-on-1 com Líderes de TI e Mkt',
        description: 'Feedback individual de desempenho e planos de desenvolvimento profissional.',
        assignee: ricardo ? ricardo.id : null,
        date: getIsoDate(2),
        time: '16:00',
        urgency: 'Pouco Urgente',
        sector: 'Gestão',
      },
      {
        title: 'Comitê de Crise e Auditoria de Compliance',
        description: 'Validação urgente de relatórios exigidos pelos órgãos reguladores.',
        assignee: ricardo ? ricardo.id : null,
        date: getIsoDate(0), // Today
        time: '13:30',
        urgency: 'Extremamente Urgente',
        sector: 'Gestão',
      },
    ]

    for (const a of appointmentsData) {
      try {
        app.findFirstRecordByData('appointments', 'title', a.title)
      } catch (_) {
        const rec = new Record(appointmentsCol)
        rec.set('title', a.title)
        rec.set('description', a.description)
        if (a.assignee) rec.set('assignee', a.assignee)
        rec.set('date', a.date)
        rec.set('time', a.time)
        rec.set('urgency', a.urgency)
        rec.set('sector', a.sector)
        app.save(rec)
      }
    }
  },
  (app) => {
    // down logic
  },
)
