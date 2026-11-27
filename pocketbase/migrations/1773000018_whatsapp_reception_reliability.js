/// <reference path="../pb_data/types.d.ts" />

/**
 * 1773000018 — Confiabilidade do WhatsApp:
 *  - Campo evolution_last_webhook_at (date, opcional) em whatsapp_numbers:
 *    gravado pelo hook do webhook a cada POST recebido, usado pelo CanaisArea
 *    para exibir o chip "Recepção atrasada — sincronizando" (> 15 min sem webhook).
 *  - Índice em whatsapp_messages (whatsapp_number, contact_number, created DESC):
 *    acelera a paginação do espelho (getMessagesPaginated).
 * Idempotente: roda em cópia vazia do banco sem falhar.
 */

migrate(
  (app) => {
    const numbers = app.findCollectionByNameOrId('whatsapp_numbers')
    if (!numbers.fields.getByName('evolution_last_webhook_at')) {
      numbers.fields.add(new DateField({ name: 'evolution_last_webhook_at' }))
    }
    app.save(numbers)

    app
      .db()
      .newQuery(
        'CREATE INDEX IF NOT EXISTS idx_wa_messages_fetch ON whatsapp_messages (whatsapp_number, contact_number, created DESC)',
      )
      .execute()
  },
  (app) => {
    const messages = app.findCollectionByNameOrId('whatsapp_messages')
    messages.removeIndex('idx_wa_messages_fetch')
    app.save(messages)

    const numbers = app.findCollectionByNameOrId('whatsapp_numbers')
    if (numbers.fields.getByName('evolution_last_webhook_at')) {
      numbers.fields.removeByName('evolution_last_webhook_at')
    }
    app.save(numbers)
  },
)
