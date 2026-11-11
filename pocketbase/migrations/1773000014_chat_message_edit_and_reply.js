migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('chat_messages')

    // Indicador "editada" e momento da edição
    if (!col.fields.getByName('is_edited')) {
      col.fields.add(new BoolField({ name: 'is_edited' }))
    }
    if (!col.fields.getByName('edited_at')) {
      col.fields.add(new DateField({ name: 'edited_at' }))
    }
    // Referência à mensagem original ao responder (citation estilo WhatsApp)
    if (!col.fields.getByName('reply_to')) {
      col.fields.add(
        new RelationField({
          name: 'reply_to',
          collectionId: col.id,
          maxSelect: 1,
        }),
      )
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('chat_messages')
    for (const name of ['is_edited', 'edited_at', 'reply_to']) {
      const field = col.fields.getByName(name)
      if (field) {
        col.fields.remove(field)
      }
    }
    app.save(col)
  },
)
