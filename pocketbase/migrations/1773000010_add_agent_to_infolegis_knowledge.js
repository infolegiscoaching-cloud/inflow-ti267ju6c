migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('infolegis_knowledge')

    // 1. Adicionar campo 'agent' (select: iris, secretaria, ambas) se não existir
    if (!col.fields.getByName('agent')) {
      col.fields.add(
        new SelectField({
          name: 'agent',
          values: ['iris', 'secretaria', 'ambas'],
          maxSelect: 1,
          required: false,
        }),
      )
      app.save(col)
    }

    // 2. Preencher registros existentes que não possuem 'agent' com 'ambas' de forma idempotente
    app
      .db()
      .newQuery("UPDATE infolegis_knowledge SET agent = 'ambas' WHERE agent IS NULL OR agent = ''")
      .execute()
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('infolegis_knowledge')
      const agentField = col.fields.getByName('agent')
      if (agentField) {
        col.fields.removeByName('agent')
        app.save(col)
      }
    } catch (_) {}
  },
)
