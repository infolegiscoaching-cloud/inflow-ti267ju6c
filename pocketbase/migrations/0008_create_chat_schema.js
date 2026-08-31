migrate(
  (app) => {
    // 1. Create chat_conversations collection
    const conversations = new Collection({
      name: 'chat_conversations',
      type: 'base',
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
      fields: [
        {
          name: 'type',
          type: 'select',
          required: true,
          values: ['direct', 'channel'],
          maxSelect: 1,
        },
        { name: 'title', type: 'text' },
        { name: 'description', type: 'text' },
        { name: 'sector', type: 'text' },
        {
          name: 'participants',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 20,
          required: false,
        },
        { name: 'last_message_text', type: 'text' },
        { name: 'last_message_time', type: 'date' },
        {
          name: 'last_message_sender',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_chat_conversations_type ON chat_conversations (type)',
        'CREATE INDEX idx_chat_conversations_sector ON chat_conversations (sector)',
        'CREATE INDEX idx_chat_conversations_last_msg_time ON chat_conversations (last_message_time)',
      ],
    })
    app.save(conversations)

    const convColId = conversations.id

    // 2. Create chat_messages collection
    const messages = new Collection({
      name: 'chat_messages',
      type: 'base',
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
      fields: [
        {
          name: 'conversation',
          type: 'relation',
          collectionId: convColId,
          cascadeDelete: true,
          maxSelect: 1,
          required: true,
        },
        {
          name: 'sender',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
          required: true,
        },
        { name: 'text', type: 'text' },
        {
          name: 'attachments',
          type: 'file',
          maxSelect: 5,
          maxSize: 10485760, // 10MB
        },
        { name: 'is_edited', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_chat_messages_conv ON chat_messages (conversation)',
        'CREATE INDEX idx_chat_messages_sender ON chat_messages (sender)',
      ],
    })
    app.save(messages)
  },
  (app) => {
    try {
      const msgs = app.findCollectionByNameOrId('chat_messages')
      app.delete(msgs)
    } catch (_) {}

    try {
      const convs = app.findCollectionByNameOrId('chat_conversations')
      app.delete(convs)
    } catch (_) {}
  },
)
