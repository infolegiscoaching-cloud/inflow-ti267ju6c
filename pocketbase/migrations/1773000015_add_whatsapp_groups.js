/// <reference path="../pb_data/types.d.ts" />

// Suporte a grupos do WhatsApp no espelho do InFlow:
// campos de grupo em whatsapp_messages e whatsapp_conversations.

migrate(
  (app) => {
    const msgCol = app.findCollectionByNameOrId('whatsapp_messages')
    if (!msgCol.fields.getByName('is_group')) {
      msgCol.fields.add(new BoolField({ name: 'is_group' }))
    }
    if (!msgCol.fields.getByName('group_jid')) {
      msgCol.fields.add(new TextField({ name: 'group_jid', max: 200 }))
    }
    if (!msgCol.fields.getByName('group_name')) {
      msgCol.fields.add(new TextField({ name: 'group_name', max: 200 }))
    }
    if (!msgCol.fields.getByName('sender_name')) {
      msgCol.fields.add(new TextField({ name: 'sender_name', max: 120 }))
    }
    app.save(msgCol)

    const convCol = app.findCollectionByNameOrId('whatsapp_conversations')
    if (!convCol.fields.getByName('is_group')) {
      convCol.fields.add(new BoolField({ name: 'is_group' }))
    }
    if (!convCol.fields.getByName('group_name')) {
      convCol.fields.add(new TextField({ name: 'group_name', max: 200 }))
    }
    app.save(convCol)
  },
  (app) => {
    const msgCol = app.findCollectionByNameOrId('whatsapp_messages')
    for (const f of ['is_group', 'group_jid', 'group_name', 'sender_name']) {
      const field = msgCol.fields.getByName(f)
      if (field) msgCol.fields.removeByName(f)
    }
    app.save(msgCol)

    const convCol = app.findCollectionByNameOrId('whatsapp_conversations')
    for (const f of ['is_group', 'group_name']) {
      const field = convCol.fields.getByName(f)
      if (field) convCol.fields.removeByName(f)
    }
    app.save(convCol)
  },
)
