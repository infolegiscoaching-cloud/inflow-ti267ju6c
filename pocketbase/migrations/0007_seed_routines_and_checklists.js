migrate(
  (app) => {
    const routinesCol = app.findCollectionByNameOrId('sector_routines')
    const checklistsCol = app.findCollectionByNameOrId('monthly_checklists')
    const itemsCol = app.findCollectionByNameOrId('checklist_items')

    // Find users for completing sample items
    let mariana, gabriel, fernando, juliana, patricia, lucas
    try {
      mariana = app.findAuthRecordByEmail('_pb_users_auth_', 'mariana.fiscal@example.com')
    } catch (_) {}
    try {
      gabriel = app.findAuthRecordByEmail('_pb_users_auth_', 'gabriel.fiscal@example.com')
    } catch (_) {}
    try {
      fernando = app.findAuthRecordByEmail('_pb_users_auth_', 'fernando.contabil@example.com')
    } catch (_) {}
    try {
      juliana = app.findAuthRecordByEmail('_pb_users_auth_', 'juliana.contabil@example.com')
    } catch (_) {}
    try {
      patricia = app.findAuthRecordByEmail('_pb_users_auth_', 'patricia.rh@example.com')
    } catch (_) {}
    try {
      lucas = app.findAuthRecordByEmail('_pb_users_auth_', 'lucas.rh@example.com')
    } catch (_) {}

    // Routines definitions per sector
    const routinesData = [
      // Fiscal routines
      {
        sector: 'Fiscal',
        title: 'Importação e conferência de Notas Fiscais (NFe / NFSe / NFCe)',
        description:
          'Importar XMLs de entrada e saída e conciliar com extrato de compras e faturamento.',
        order: 1,
      },
      {
        sector: 'Fiscal',
        title: 'Apuração do Simples Nacional / DAS mensal',
        description:
          'Calcular receita bruta dos anexos e emitir guia DAS com vencimento no dia 20.',
        order: 2,
      },
      {
        sector: 'Fiscal',
        title: 'Apuração de PIS / COFINS (Lucro Presumido e Real)',
        description: 'Conferir créditos e débitos da apuração mensal e gerar DARF correspondente.',
        order: 3,
      },
      {
        sector: 'Fiscal',
        title: 'Apuração de ICMS e ICMS-ST / diferencial de alíquota (DIFAL)',
        description: 'Fechar livro fiscal de ICMS e emitir guias estaduais de recolhimento.',
        order: 4,
      },
      {
        sector: 'Fiscal',
        title: 'Transmissão da EFD ICMS/IPI (SPED Fiscal)',
        description: 'Validar arquivo PVA, corrigir inconsistências de inventário e transmitir.',
        order: 5,
      },
      {
        sector: 'Fiscal',
        title: 'Transmissão da EFD-Contribuições (SPED PIS/COFINS)',
        description: 'Consolidar documentos fiscais e enviar obrigação acessória federal.',
        order: 6,
      },
      {
        sector: 'Fiscal',
        title: 'Emissão e envio de guias e relatórios tributários aos clientes',
        description:
          'Disponibilizar guias de impostos aos clientes com antecedência mínima de 3 dias.',
        order: 7,
      },

      // Contábil routines
      {
        sector: 'Contábil',
        title: 'Importação e conciliação de extratos bancários (OFX / Excel)',
        description:
          'Conciliar todas as contas correntes, aplicações financeiras e cartões de crédito.',
        order: 1,
      },
      {
        sector: 'Contábil',
        title: 'Lançamentos de despesas operacionais e folha de pagamento',
        description:
          'Contabilizar salários, encargos, provisões de 13º e férias informadas pelo RH.',
        order: 2,
      },
      {
        sector: 'Contábil',
        title: 'Contabilização de receitas, faturamento e baixas de clientes',
        description: 'Integrar relatórios do setor fiscal e realizar amortizações de duplicatas.',
        order: 3,
      },
      {
        sector: 'Contábil',
        title: 'Controle de ativo imobilizado e depreciação mensal',
        description: 'Calcular quotas de depreciação mensal conforme tabelas e regras vigentes.',
        order: 4,
      },
      {
        sector: 'Contábil',
        title: 'Emissão de Balancete de Verificação e análise de contas patrimoniais',
        description: 'Verificar saldos credores/devedores anômalos e pendências de conciliação.',
        order: 5,
      },
      {
        sector: 'Contábil',
        title: 'Fechamento Contábil Mensal e DRE preliminar',
        description: 'Emitir Demonstração do Resultado do Exercício e arquivar balancete fechado.',
        order: 6,
      },

      // RH routines
      {
        sector: 'RH',
        title: 'Fechamento de ponto e conferência de horas extras / faltas / atestados',
        description: 'Coletar e aprovar espelhos de ponto eletrônico de todos os colaboradores.',
        order: 1,
      },
      {
        sector: 'RH',
        title: 'Processamento e emissão da Folha de Pagamento',
        description: 'Calcular proventos, descontos, INSS, IRRF e gerar holerites para envio.',
        order: 2,
      },
      {
        sector: 'RH',
        title: 'Geração e envio da guia do FGTS (FGTS Digital)',
        description:
          'Transmitir eventos e emitir guia de recolhimento com vencimento até o dia 20.',
        order: 3,
      },
      {
        sector: 'RH',
        title: 'Fechamento do eSocial (Eventos Periódicos S-1200 a S-1299)',
        description: 'Enviar remunerações e totalizadores e fechar a competência no eSocial.',
        order: 4,
      },
      {
        sector: 'RH',
        title: 'Apuração e emissão da DCTFWeb (INSS / IRRF sobre folha)',
        description: 'Transmitir DCTFWeb após fechamento do eSocial e emitir DARF numerado.',
        order: 5,
      },
      {
        sector: 'RH',
        title: 'Gestão de Benefícios (Vale Transporte, Vale Refeição e Plano de Saúde)',
        description:
          'Realizar recarga de cartões de benefícios e atualizar movimentações do plano.',
        order: 6,
      },
      {
        sector: 'RH',
        title: 'Processamento de Admissões, Rescisões e Férias programadas',
        description: 'Cadastrar novos colaboradores no eSocial e liquidar verbas rescisórias.',
        order: 7,
      },
    ]

    // Map to save routine records and reference them
    const routineRecordsBySector = { Fiscal: [], Contábil: [], RH: [] }

    for (const r of routinesData) {
      let rec
      try {
        const records = app.findRecordsByFilter(
          'sector_routines',
          `sector = "${r.sector}" && title = "${r.title}"`,
          '',
          1,
          0,
        )
        if (records.length > 0) {
          rec = records[0]
        }
      } catch (_) {}

      if (!rec) {
        rec = new Record(routinesCol)
        rec.set('title', r.title)
        rec.set('description', r.description)
        rec.set('sector', r.sector)
        rec.set('order', r.order)
        rec.set('is_active', true)
        app.save(rec)
      }

      if (routineRecordsBySector[r.sector]) {
        routineRecordsBySector[r.sector].push(rec)
      }
    }

    // Now seed current month's checklist (and items) for Fiscal, Contábil and RH
    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonthNum = String(now.getMonth() + 1).padStart(2, '0')
    const currentYearMonth = `${currentYear}-${currentMonthNum}`

    const sectors = ['Fiscal', 'Contábil', 'RH']

    for (const sec of sectors) {
      let checklistRec
      try {
        const found = app.findRecordsByFilter(
          'monthly_checklists',
          `sector = "${sec}" && year_month = "${currentYearMonth}"`,
          '',
          1,
          0,
        )
        if (found.length > 0) {
          checklistRec = found[0]
        }
      } catch (_) {}

      const secRoutines = routineRecordsBySector[sec] || []

      if (!checklistRec) {
        checklistRec = new Record(checklistsCol)
        checklistRec.set('sector', sec)
        checklistRec.set('year_month', currentYearMonth)
        checklistRec.set('status', 'Em andamento')
        checklistRec.set('total_items', secRoutines.length)
        checklistRec.set('completed_items', 0)
        app.save(checklistRec)
      }

      // Populate checklist items if not already present
      let existingItems = []
      try {
        existingItems = app.findRecordsByFilter(
          'checklist_items',
          `checklist = "${checklistRec.id}"`,
          '',
          100,
          0,
        )
      } catch (_) {}

      if (existingItems.length === 0) {
        let completedCount = 0

        for (let i = 0; i < secRoutines.length; i++) {
          const routine = secRoutines[i]
          const itemRec = new Record(itemsCol)
          itemRec.set('checklist', checklistRec.id)
          itemRec.set('routine', routine.id)
          itemRec.set('title', routine.getString('title'))
          itemRec.set('description', routine.getString('description'))
          itemRec.set('sector', sec)
          itemRec.set('year_month', currentYearMonth)
          itemRec.set('order', routine.getInt('order') || i + 1)

          // Distribute sample completions:
          // Fiscal: item 0 completed by Mariana, item 1 completed by Gabriel, item 2 completed by Mariana, rest pending
          // Contábil: item 0 completed by Fernando, item 1 completed by Juliana, item 2 completed by Fernando, item 3 completed by Juliana, rest pending
          // RH: item 0 completed by Patrícia, item 1 completed by Lucas, item 2 completed by Patrícia, rest pending
          let isCompleted = false
          let completedBy = null
          const compDate =
            new Date(now.getTime() - (i + 1) * 3600000 * 12)
              .toISOString()
              .replace('T', ' ')
              .substring(0, 19) + 'Z'

          if (sec === 'Fiscal') {
            if (i === 0 && mariana) {
              isCompleted = true
              completedBy = mariana.id
            } else if (i === 1 && gabriel) {
              isCompleted = true
              completedBy = gabriel.id
            } else if (i === 2 && mariana) {
              isCompleted = true
              completedBy = mariana.id
            }
          } else if (sec === 'Contábil') {
            if (i === 0 && fernando) {
              isCompleted = true
              completedBy = fernando.id
            } else if (i === 1 && juliana) {
              isCompleted = true
              completedBy = juliana.id
            } else if (i === 2 && fernando) {
              isCompleted = true
              completedBy = fernando.id
            } else if (i === 3 && juliana) {
              isCompleted = true
              completedBy = juliana.id
            }
          } else if (sec === 'RH') {
            if (i === 0 && patricia) {
              isCompleted = true
              completedBy = patricia.id
            } else if (i === 1 && lucas) {
              isCompleted = true
              completedBy = lucas.id
            } else if (i === 2 && patricia) {
              isCompleted = true
              completedBy = patricia.id
            }
          }

          itemRec.set('completed', isCompleted)
          if (isCompleted) {
            itemRec.set('completed_by', completedBy)
            itemRec.set('completed_at', compDate)
            completedCount++
          }

          app.save(itemRec)
        }

        checklistRec.set('completed_items', completedCount)
        checklistRec.set('total_items', secRoutines.length)
        if (completedCount === secRoutines.length && secRoutines.length > 0) {
          checklistRec.set('status', 'Concluído')
        } else {
          checklistRec.set('status', 'Em andamento')
        }
        app.save(checklistRec)
      }
    }
  },
  (app) => {
    // down logic
  },
)
