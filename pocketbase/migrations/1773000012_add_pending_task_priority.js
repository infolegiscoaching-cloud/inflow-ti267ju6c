/// <reference path="../types.d.ts" />
// @ts-check
// Migração: campo 'priority' na coleção pending_tasks (espelho do campo da tasks)
// para que a prioridade sobreviva ao fluxo de liberação do radar de duplicidade.

migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('pending_tasks')
    if (collection.fields.getByName('priority')) {
      return // já aplicado — idempotente
    }
    collection.fields.add(
      new SelectField({
        name: 'priority',
        collectionId: collection.id,
        maxSelect: 1,
        values: ['Urgente', 'Alta', 'Média', 'Baixa'],
        presentable: false,
      }),
    )
    app.save(collection)
    // Preenche registros existentes com o default "Média"
    const records = app.findRecordsByFilter('pending_tasks', 'priority = ""', '', 0, 0)
    for (const rec of records) {
      rec.set('priority', 'Média')
      app.save(rec)
    }
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('pending_tasks')
    collection.fields.removeByName('priority')
    app.save(collection)
  },
)
