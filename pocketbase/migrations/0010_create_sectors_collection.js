migrate(
  (app) => {
    // 1. Create sectors collection
    const sectors = new Collection({
      name: 'sectors',
      type: 'base',
      listRule: '',
      viewRule: '',
      createRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      updateRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'description', type: 'text' },
        { name: 'color', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_sectors_name ON sectors (name)'],
    })
    app.save(sectors)

    // 2. Seed initial sectors so all current modules keep working seamlessly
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

    for (const s of initialSectors) {
      try {
        app.findFirstRecordByData('sectors', 'name', s.name)
      } catch (_) {
        const rec = new Record(sectors)
        rec.set('name', s.name)
        rec.set('description', s.description)
        rec.set('color', s.color)
        app.save(rec)
      }
    }
  },
  (app) => {
    try {
      const sectors = app.findCollectionByNameOrId('sectors')
      app.delete(sectors)
    } catch (_) {}
  },
)
