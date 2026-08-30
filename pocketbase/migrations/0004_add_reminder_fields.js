migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('appointments')

    if (!col.fields.getByName('item_type')) {
      col.fields.add(
        new SelectField({
          name: 'item_type',
          required: false,
          values: ['compromisso', 'lembrete'],
          maxSelect: 1,
        }),
      )
    }

    if (!col.fields.getByName('created_by')) {
      col.fields.add(
        new RelationField({
          name: 'created_by',
          required: false,
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
        }),
      )
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('appointments')
    const itemTypeField = col.fields.getByName('item_type')
    if (itemTypeField) {
      col.fields.remove(itemTypeField)
    }
    const createdByField = col.fields.getByName('created_by')
    if (createdByField) {
      col.fields.remove(createdByField)
    }
    app.save(col)
  },
)
