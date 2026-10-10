migrate(
  (app) => {
    const waNumbers = app.findCollectionByNameOrId('whatsapp_numbers')

    if (!waNumbers.fields.getByName('evolution_webhook_status')) {
      waNumbers.fields.add(new TextField({ name: 'evolution_webhook_status' }))
    }
    if (!waNumbers.fields.getByName('evolution_webhook_url')) {
      waNumbers.fields.add(new TextField({ name: 'evolution_webhook_url' }))
    }
    if (!waNumbers.fields.getByName('evolution_webhook_error')) {
      waNumbers.fields.add(new TextField({ name: 'evolution_webhook_error' }))
    }

    app.save(waNumbers)
  },
  (app) => {
    try {
      const waNumbers = app.findCollectionByNameOrId('whatsapp_numbers')
      waNumbers.fields.removeByName('evolution_webhook_status')
      waNumbers.fields.removeByName('evolution_webhook_url')
      waNumbers.fields.removeByName('evolution_webhook_error')
      app.save(waNumbers)
    } catch (_) {}
  },
)
