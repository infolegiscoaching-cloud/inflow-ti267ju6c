/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Coleção instagram_channels
    // Guarda as configurações do canal do Instagram da empresa (URL/servidor Meta Graph ou Evolution, conta/instância, token/credenciais)
    const instagramChannels = new Collection({
      name: 'instagram_channels',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      updateRule: '@request.auth.id != ""',
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        { name: 'username', type: 'text', required: true },
        { name: 'display_name', type: 'text', required: true },
        { name: 'instagram_account_id', type: 'text' },
        { name: 'access_token', type: 'text' },
        { name: 'webhook_verify_token', type: 'text' },
        { name: 'api_server_url', type: 'text' },
        { name: 'instance_name', type: 'text' },
        { name: 'api_key', type: 'text' },
        {
          name: 'status',
          type: 'select',
          values: ['aguardando_credenciais', 'conectado', 'inativo'],
          maxSelect: 1,
        },
        { name: 'sector', type: 'text' },
        { name: 'notes', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_instagram_channels_username ON instagram_channels (username)',
      ],
    })
    app.save(instagramChannels)

    // 2. Coleção instagram_messages
    // Armazena as mensagens recebidas e enviadas pelo Instagram Direct
    const instagramMessages = new Collection({
      name: 'instagram_messages',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""',
      updateRule: '@request.auth.id != ""',
      deleteRule: '@request.auth.id != "" && @request.auth.role = "gestor"',
      fields: [
        {
          name: 'instagram_channel',
          type: 'relation',
          collectionId: instagramChannels.id,
          cascadeDelete: true,
          maxSelect: 1,
        },
        {
          name: 'direction',
          type: 'select',
          values: ['inbound', 'outbound'],
          maxSelect: 1,
          required: true,
        },
        { name: 'sender_id', type: 'text', required: true },
        { name: 'sender_username', type: 'text' },
        { name: 'sender_name', type: 'text' },
        { name: 'text', type: 'text', required: true },
        {
          name: 'operator_user',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        { name: 'operator_name', type: 'text' },
        { name: 'mid', type: 'text' },
        {
          name: 'delivery_status',
          type: 'select',
          values: ['sent', 'delivered', 'read', 'failed', 'received'],
          maxSelect: 1,
        },
        { name: 'sector', type: 'text' },
        { name: 'error_message', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_ig_messages_sender ON instagram_messages (sender_id)',
        'CREATE INDEX idx_ig_messages_mid ON instagram_messages (mid)',
        'CREATE INDEX idx_ig_messages_created ON instagram_messages (created DESC)',
      ],
    })
    app.save(instagramMessages)

    // 3. Estender a coleção leads com campos de interação comercial:
    // last_interaction_at (data da última interação)
    // last_interaction_channel (WhatsApp ou Instagram)
    // last_interaction_text (resumo da última mensagem)
    // interaction_count (número de interações registradas)
    // instagram_username (para match exato com Instagram)
    // phone_number (para busca limpa de telefone)
    const leadsCol = app.findCollectionByNameOrId('leads')
    if (!leadsCol.fields.getByName('last_interaction_at')) {
      leadsCol.fields.add(new DateField({ name: 'last_interaction_at' }))
    }
    if (!leadsCol.fields.getByName('last_interaction_channel')) {
      leadsCol.fields.add(new TextField({ name: 'last_interaction_channel' }))
    }
    if (!leadsCol.fields.getByName('last_interaction_text')) {
      leadsCol.fields.add(new TextField({ name: 'last_interaction_text' }))
    }
    if (!leadsCol.fields.getByName('interaction_count')) {
      leadsCol.fields.add(new NumberField({ name: 'interaction_count' }))
    }
    if (!leadsCol.fields.getByName('instagram_username')) {
      leadsCol.fields.add(new TextField({ name: 'instagram_username' }))
    }
    if (!leadsCol.fields.getByName('phone_number')) {
      leadsCol.fields.add(new TextField({ name: 'phone_number' }))
    }
    app.save(leadsCol)

    // 4. Seed do canal padrão do Instagram da empresa
    try {
      const defaultIg = new Record(instagramChannels)
      defaultIg.set('username', 'inflow.gestao')
      defaultIg.set('display_name', 'Instagram Oficial • Inflow Gestão')
      defaultIg.set('status', 'aguardando_credenciais')
      defaultIg.set('sector', 'Cursos & Comercial')
      defaultIg.set(
        'notes',
        'Canal oficial do Instagram Direct para captação de leads e atendimento de interessados.',
      )
      defaultIg.set('webhook_verify_token', 'inflow_ig_webhook_token_2026')
      app.save(defaultIg)
    } catch (_) {}
  },
  (app) => {
    try {
      const igMsgs = app.findCollectionByNameOrId('instagram_messages')
      app.delete(igMsgs)
    } catch (_) {}
    try {
      const igChs = app.findCollectionByNameOrId('instagram_channels')
      app.delete(igChs)
    } catch (_) {}
  },
)
