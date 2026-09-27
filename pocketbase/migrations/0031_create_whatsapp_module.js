/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Garantir que os setores "Cursos", "Administrativo" e "Contábil" existam na coleção sectors
    const sectorsCol = app.findCollectionByNameOrId('sectors')
    const neededSectors = [
      {
        name: 'Administrativo',
        description: 'Setor administrativo, financeiro e operacional.',
        color: '#6366f1',
      },
      {
        name: 'Cursos',
        description: 'Atendimento a alunos, matrículas, cronogramas e suporte educacional.',
        color: '#10b981',
      },
      {
        name: 'Contábil',
        description: 'Conciliações contábeis, fechamentos e departamento fiscal.',
        color: '#3b82f6',
      },
    ]

    for (const s of neededSectors) {
      try {
        app.findFirstRecordByData('sectors', 'name', s.name)
      } catch (_) {
        const r = new Record(sectorsCol)
        r.set('name', s.name)
        r.set('description', s.description)
        r.set('color', s.color)
        app.save(r)
      }
    }

    // 2. Coleção whatsapp_numbers
    // Guarda os 3 números da empresa (Administrativo, Cursos, Contábil)
    // Permite configurar phone_number_id, token, waba_id e status da integração
    const whatsappNumbers = new Collection({
      name: 'whatsapp_numbers',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      updateRule: '@request.auth.id != ""', // Colaborador autorizado pode atualizar status operacional se necessário, gestor total
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        { name: 'sector', type: 'text', required: true },
        { name: 'display_name', type: 'text', required: true },
        { name: 'phone_number', type: 'text' },
        { name: 'phone_number_id', type: 'text' },
        { name: 'access_token', type: 'text' },
        { name: 'waba_id', type: 'text' },
        { name: 'webhook_verify_token', type: 'text' },
        {
          name: 'status',
          type: 'select',
          values: ['aguardando_credenciais', 'conectado', 'inativo'],
          maxSelect: 1,
        },
        { name: 'notes', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_whatsapp_numbers_sector ON whatsapp_numbers (sector)'],
    })
    app.save(whatsappNumbers)

    // 3. Coleção whatsapp_assignments
    // Vincula colaboradores ao número do setor.
    // Permite que o colaborador cadastre seu próprio nome na linha em que vai atender ("Assumir / Cadastrar").
    // O gestor pode alocar, desvincular ou trocar. Registra histórico com active bool, started_at e ended_at.
    const whatsappAssignments = new Collection({
      name: 'whatsapp_assignments',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""',
      updateRule: '@request.auth.id != ""',
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        {
          name: 'whatsapp_number',
          type: 'relation',
          required: true,
          collectionId: whatsappNumbers.id,
          cascadeDelete: true,
          maxSelect: 1,
        },
        {
          name: 'user',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'operator_name', type: 'text', required: true },
        { name: 'sector', type: 'text', required: true },
        { name: 'is_active', type: 'bool' },
        { name: 'started_at', type: 'date' },
        { name: 'ended_at', type: 'date' },
        { name: 'assigned_by', type: 'relation', collectionId: '_pb_users_auth_', maxSelect: 1 },
        { name: 'notes', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_wa_assignments_number ON whatsapp_assignments (whatsapp_number)',
        'CREATE INDEX idx_wa_assignments_user ON whatsapp_assignments (user)',
        'CREATE INDEX idx_wa_assignments_active ON whatsapp_assignments (is_active)',
      ],
    })
    app.save(whatsappAssignments)

    // 4. Coleção whatsapp_messages
    // Histórico de conversas por número/setor.
    // Identifica claramente o atendente (operator_name e operator_user) em mensagens enviadas ('outbound')
    // e o contato externo em mensagens recebidas ('inbound').
    const whatsappMessages = new Collection({
      name: 'whatsapp_messages',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""',
      updateRule: '@request.auth.id != ""',
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        {
          name: 'whatsapp_number',
          type: 'relation',
          required: true,
          collectionId: whatsappNumbers.id,
          cascadeDelete: true,
          maxSelect: 1,
        },
        { name: 'sector', type: 'text', required: true },
        {
          name: 'direction',
          type: 'select',
          values: ['inbound', 'outbound'],
          maxSelect: 1,
          required: true,
        },
        { name: 'contact_number', type: 'text', required: true },
        { name: 'contact_name', type: 'text' },
        { name: 'text', type: 'text', required: true },
        {
          name: 'operator_user',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        { name: 'operator_name', type: 'text' },
        { name: 'wam_id', type: 'text' }, // WhatsApp Message ID from Meta
        {
          name: 'delivery_status',
          type: 'select',
          values: ['sent', 'delivered', 'read', 'failed', 'received'],
          maxSelect: 1,
        },
        { name: 'error_message', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_wa_messages_num ON whatsapp_messages (whatsapp_number)',
        'CREATE INDEX idx_wa_messages_contact ON whatsapp_messages (contact_number)',
        'CREATE INDEX idx_wa_messages_sector ON whatsapp_messages (sector)',
        'CREATE INDEX idx_wa_messages_created ON whatsapp_messages (created DESC)',
      ],
    })
    app.save(whatsappMessages)

    // 5. Seed inicial dos 3 números de WhatsApp por setor
    const initialNumbers = [
      {
        sector: 'Administrativo',
        display_name: 'WhatsApp - Setor Administrativo',
        phone_number: '',
        status: 'aguardando_credenciais',
        notes: 'Número oficial da empresa dedicado ao atendimento administrativo e financeiro.',
      },
      {
        sector: 'Cursos',
        display_name: 'WhatsApp - Setor de Cursos',
        phone_number: '',
        status: 'aguardando_credenciais',
        notes: 'Número oficial da empresa dedicado ao suporte de alunos, dúvidas e matrículas.',
      },
      {
        sector: 'Contábil',
        display_name: 'WhatsApp - Setor Contábil',
        phone_number: '',
        status: 'aguardando_credenciais',
        notes: 'Número oficial da empresa dedicado ao atendimento contábil e fiscal.',
      },
    ]

    for (const item of initialNumbers) {
      try {
        app.findFirstRecordByData('whatsapp_numbers', 'sector', item.sector)
      } catch (_) {
        const rec = new Record(whatsappNumbers)
        rec.set('sector', item.sector)
        rec.set('display_name', item.display_name)
        rec.set('phone_number', item.phone_number)
        rec.set('status', item.status)
        rec.set('notes', item.notes)
        app.save(rec)
      }
    }
  },
  (app) => {
    try {
      const messages = app.findCollectionByNameOrId('whatsapp_messages')
      app.delete(messages)
    } catch (_) {}
    try {
      const assignments = app.findCollectionByNameOrId('whatsapp_assignments')
      app.delete(assignments)
    } catch (_) {}
    try {
      const numbers = app.findCollectionByNameOrId('whatsapp_numbers')
      app.delete(numbers)
    } catch (_) {}
  },
)
