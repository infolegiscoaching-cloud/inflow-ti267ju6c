/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Campos de conexão Evolution por número (instância criada via QR na tela)
    const waNumbers = app.findCollectionByNameOrId('whatsapp_numbers')
    if (!waNumbers.fields.getByName('evolution_status')) {
      waNumbers.fields.add(new TextField({ name: 'evolution_status' }))
    }
    if (!waNumbers.fields.getByName('evolution_number')) {
      waNumbers.fields.add(new TextField({ name: 'evolution_number' }))
    }
    app.save(waNumbers)

    // 2. Coleção de atendimentos assumidos (quem está atendendo qual conversa)
    // Um registro por conversa (número + contato): quem assumiu, quando, e se está ativa.
    const conversations = new Collection({
      name: 'whatsapp_conversations',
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
          collectionId: waNumbers.id,
          cascadeDelete: true,
          maxSelect: 1,
        },
        { name: 'contact_number', type: 'text', required: true },
        { name: 'contact_name', type: 'text' },
        { name: 'sector', type: 'text' },
        {
          name: 'current_operator_user',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        { name: 'current_operator_name', type: 'text' },
        {
          name: 'status',
          type: 'select',
          values: ['aberta', 'em_atendimento', 'aguardando_cliente', 'finalizada'],
          maxSelect: 1,
        },
        { name: 'last_message_at', type: 'date' },
        { name: 'last_message_text', type: 'text' },
        { name: 'last_message_direction', type: 'text' },
        { name: 'unread_count', type: 'number' },
        { name: 'notes', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_wa_conv_num_contact ON whatsapp_conversations (whatsapp_number, contact_number)',
        'CREATE INDEX idx_wa_conv_status ON whatsapp_conversations (status)',
        'CREATE INDEX idx_wa_conv_operator ON whatsapp_conversations (current_operator_user)',
      ],
    })
    app.save(conversations)
  },
  (app) => {
    try {
      const c = app.findCollectionByNameOrId('whatsapp_conversations')
      app.delete(c)
    } catch (_) {}
    try {
      const waNumbers = app.findCollectionByNameOrId('whatsapp_numbers')
      waNumbers.fields.removeByName('evolution_status')
      waNumbers.fields.removeByName('evolution_number')
      app.save(waNumbers)
    } catch (_) {}
  },
)
