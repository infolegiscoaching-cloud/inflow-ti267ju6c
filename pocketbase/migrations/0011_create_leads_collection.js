migrate(
  (app) => {
    // 1. Create leads collection
    const leads = new Collection({
      name: 'leads',
      type: 'base',
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'company', type: 'text' },
        { name: 'contact', type: 'text' },
        {
          name: 'stage',
          type: 'select',
          required: true,
          values: [
            'Novo Lead',
            'Contato Feito',
            'Proposta',
            'Negociação',
            'Fechado/Ganho',
            'Fechado/Perdido',
          ],
          maxSelect: 1,
        },
        { name: 'value', type: 'number' },
        { name: 'deadline', type: 'date' },
        {
          name: 'assignee',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
          required: false,
        },
        { name: 'sector', type: 'text' },
        { name: 'notes', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_leads_stage ON leads (stage)',
        'CREATE INDEX idx_leads_sector ON leads (sector)',
        'CREATE INDEX idx_leads_assignee ON leads (assignee)',
      ],
    })
    app.save(leads)

    // Also seed a few initial sample tasks and appointments for Fiscal, Contábil and RH if not present,
    // so queries like "Quais tarefas do setor Fiscal estão atrasadas?" have rich realistic data
    const tasksCol = app.findCollectionByNameOrId('tasks')
    const sampleTasks = [
      {
        title: 'Apuração e Entrega DEFIS Anual',
        description:
          'Conferência de dados socioeconômicos e fiscais das empresas do Simples Nacional.',
        status: 'Em Andamento',
        sector: 'Fiscal',
        deadline: '2026-08-25 18:00:00.000Z', // Atrasada em relação a 2026-08-31 / 2026-09
        order: 1,
      },
      {
        title: 'Retificação de DCTF Mensal de Clientes',
        description:
          'Corrigir créditos compensados de PIS e COFINS com prazo de entrega extrapolado.',
        status: 'A Fazer',
        sector: 'Fiscal',
        deadline: '2026-08-28 17:00:00.000Z', // Atrasada
        order: 2,
      },
      {
        title: 'Revisão de Regime Tributário Lucro Presumido vs Simples',
        description: 'Planejamento comparativo de carga fiscal para indústria têxtil.',
        status: 'Em Andamento',
        sector: 'Fiscal',
        deadline: '2026-09-10 18:00:00.000Z',
        order: 3,
      },
      {
        title: 'Conciliação Contábil de Fornecedores Nacionais',
        description: 'Conferir títulos em aberto e extratos bancários de pagamentos do mês.',
        status: 'A Fazer',
        sector: 'Contábil',
        deadline: '2026-08-29 18:00:00.000Z',
        order: 1,
      },
      {
        title: 'Fechamento da Folha de Estagiários e Aprendizes',
        description: 'Conferir contratos de seguro e repasses de bolsas de estágio de agosto.',
        status: 'A Fazer',
        sector: 'RH',
        deadline: '2026-09-02 18:00:00.000Z',
        order: 1,
      },
    ]

    for (const t of sampleTasks) {
      try {
        app.findFirstRecordByData('tasks', 'title', t.title)
      } catch (_) {
        const rec = new Record(tasksCol)
        rec.set('title', t.title)
        rec.set('description', t.description)
        rec.set('status', t.status)
        rec.set('sector', t.sector)
        rec.set('deadline', t.deadline)
        rec.set('order', t.order)
        app.save(rec)
      }
    }

    // Seed sample appointments for Fiscal & Contábil
    const apptsCol = app.findCollectionByNameOrId('appointments')
    const sampleAppts = [
      {
        title: 'Alinhamento Tributário com Diretoria da Metalúrgica Alfa',
        description: 'Apresentação dos riscos fiscais e parcelamento especial.',
        urgency: 'Extremamente Urgente',
        sector: 'Fiscal',
        date: '2026-09-01 00:00:00.000Z',
        time: '09:00',
        item_type: 'compromisso',
      },
      {
        title: 'Auditoria Externa de Demonstrações Contábeis',
        description: 'Reunião com os auditores independentes da PwC.',
        urgency: 'Urgente',
        sector: 'Contábil',
        date: '2026-09-02 00:00:00.000Z',
        time: '14:30',
        item_type: 'compromisso',
      },
    ]

    for (const a of sampleAppts) {
      try {
        app.findFirstRecordByData('appointments', 'title', a.title)
      } catch (_) {
        const rec = new Record(apptsCol)
        rec.set('title', a.title)
        rec.set('description', a.description)
        rec.set('urgency', a.urgency)
        rec.set('sector', a.sector)
        rec.set('date', a.date)
        rec.set('time', a.time)
        rec.set('item_type', a.item_type)
        app.save(rec)
      }
    }

    // 2. Seed diverse leads across stages and sectors (Fiscal, Contábil, RH, Marketing, TI)
    const seedLeads = [
      {
        name: 'Carlos Eduardo Mendes',
        company: 'Viação Horizonte Sul Ltda',
        contact: '(11) 98765-4321 - carlos@horizontesul.com.br',
        stage: 'Novo Lead',
        value: 14500,
        deadline: '2026-09-15 00:00:00.000Z',
        sector: 'Fiscal',
        notes: 'Interesse em BPO fiscal e revisão de créditos de ICMS sobre combustível.',
      },
      {
        name: 'Juliana Beatriz Farias',
        company: 'BioTech Diagnósticos Médicos',
        contact: '(21) 97654-1230 - j.farias@biotech.com.br',
        stage: 'Contato Feito',
        value: 28000,
        deadline: '2026-09-12 00:00:00.000Z',
        sector: 'Contábil',
        notes: 'Primeira reunião realizada com diretor financeiro; demandam transição para IFRS.',
      },
      {
        name: 'Roberto Valadares',
        company: 'Grupo Valadares Alimentos',
        contact: '(31) 99123-8877 - roberto@valadares.ind.br',
        stage: 'Proposta',
        value: 42000,
        deadline: '2026-09-08 00:00:00.000Z',
        sector: 'Fiscal',
        notes: 'Proposta enviada para planejamento tributário e recuperação de PIS/COFINS.',
      },
      {
        name: 'Mariana Duarte Prado',
        company: 'Nexus Software & Inovação',
        contact: '(19) 98234-5544 - mariana@nexussoft.io',
        stage: 'Proposta',
        value: 19500,
        deadline: '2026-09-09 00:00:00.000Z',
        sector: 'TI',
        notes: 'Proposta para integração contábil automatizada e suporte de folha eSocial.',
      },
      {
        name: 'Dr. Leonardo Castelo Branco',
        company: 'Hospital e Maternidade São Lucas',
        contact: '(41) 99988-1122 - l.castelo@saolucashosp.com.br',
        stage: 'Proposta',
        value: 65000,
        deadline: '2026-09-18 00:00:00.000Z',
        sector: 'RH',
        notes:
          'Proposta de terceirização integral de folha, eSocial e gestão de benefícios para 420 funcionários.',
      },
      {
        name: 'Fernanda Guimarães',
        company: 'Construções & Obras Metropolitanas',
        contact: '(61) 98112-9900 - fernanda@metropolitanas.eng.br',
        stage: 'Negociação',
        value: 53000,
        deadline: '2026-09-05 00:00:00.000Z',
        sector: 'Contábil',
        notes:
          'Em negociação de cláusulas contratuais de auditoria contábil e balanço patrimonial.',
      },
      {
        name: 'Alexandre Peixoto',
        company: 'Rede FarmaMais Drogarias',
        contact: '(11) 97233-6677 - alexandre@farmamais.com.br',
        stage: 'Fechado/Ganho',
        value: 36000,
        deadline: '2026-08-30 00:00:00.000Z',
        sector: 'Marketing',
        notes: 'Contrato assinado para campanha nacional de reposicionamento e geração de demanda.',
      },
      {
        name: 'Camila Vasconcelos',
        company: 'EcoSolar Painéis Fotovoltaicos',
        contact: '(85) 99444-2211 - camila@ecosolar.ind.br',
        stage: 'Fechado/Ganho',
        value: 31000,
        deadline: '2026-08-28 00:00:00.000Z',
        sector: 'Fiscal',
        notes: 'Contrato fechado para obtenção de incentivos fiscais estaduais e Drawback.',
      },
      {
        name: 'Thiago Nogueira',
        company: 'Logística Express Nordeste',
        contact: '(81) 98877-3344 - thiago@logexpress.com.br',
        stage: 'Fechado/Perdido',
        value: 12000,
        deadline: '2026-08-20 00:00:00.000Z',
        sector: 'RH',
        notes: 'Optou por solução interna por questões de orçamento no trimestre.',
      },
    ]

    for (const l of seedLeads) {
      try {
        app.findFirstRecordByData('leads', 'company', l.company)
      } catch (_) {
        const rec = new Record(leads)
        rec.set('name', l.name)
        rec.set('company', l.company)
        rec.set('contact', l.contact)
        rec.set('stage', l.stage)
        rec.set('value', l.value)
        rec.set('deadline', l.deadline)
        rec.set('sector', l.sector)
        rec.set('notes', l.notes)
        app.save(rec)
      }
    }
  },
  (app) => {
    try {
      const leads = app.findCollectionByNameOrId('leads')
      app.delete(leads)
    } catch (_) {}
  },
)
