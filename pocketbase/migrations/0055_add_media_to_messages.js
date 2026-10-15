migrate(
  (app) => {
    // 1. Atualizar whatsapp_messages com campos de mídia
    const waMessages = app.findCollectionByNameOrId('whatsapp_messages')

    if (!waMessages.fields.getByName('media_file')) {
      waMessages.fields.add(
        new FileField({
          name: 'media_file',
          maxSelect: 1,
          maxSize: 52428800, // 50MB
        }),
      )
    }

    if (!waMessages.fields.getByName('media_type')) {
      waMessages.fields.add(
        new SelectField({
          name: 'media_type',
          values: ['audio', 'document', 'image', 'video', 'other'],
          maxSelect: 1,
        }),
      )
    }

    if (!waMessages.fields.getByName('media_filename')) {
      waMessages.fields.add(new TextField({ name: 'media_filename' }))
    }

    if (!waMessages.fields.getByName('media_mime')) {
      waMessages.fields.add(new TextField({ name: 'media_mime' }))
    }

    if (!waMessages.fields.getByName('media_size')) {
      waMessages.fields.add(new NumberField({ name: 'media_size' }))
    }

    if (!waMessages.fields.getByName('media_url')) {
      waMessages.fields.add(new TextField({ name: 'media_url' }))
    }

    app.save(waMessages)

    // 2. Atualizar instagram_messages com campos de mídia
    const igMessages = app.findCollectionByNameOrId('instagram_messages')

    if (!igMessages.fields.getByName('media_file')) {
      igMessages.fields.add(
        new FileField({
          name: 'media_file',
          maxSelect: 1,
          maxSize: 52428800, // 50MB
        }),
      )
    }

    if (!igMessages.fields.getByName('media_type')) {
      igMessages.fields.add(
        new SelectField({
          name: 'media_type',
          values: ['audio', 'document', 'image', 'video', 'other'],
          maxSelect: 1,
        }),
      )
    }

    if (!igMessages.fields.getByName('media_filename')) {
      igMessages.fields.add(new TextField({ name: 'media_filename' }))
    }

    if (!igMessages.fields.getByName('media_mime')) {
      igMessages.fields.add(new TextField({ name: 'media_mime' }))
    }

    if (!igMessages.fields.getByName('media_size')) {
      igMessages.fields.add(new NumberField({ name: 'media_size' }))
    }

    if (!igMessages.fields.getByName('media_url')) {
      igMessages.fields.add(new TextField({ name: 'media_url' }))
    }

    app.save(igMessages)
  },
  (app) => {
    try {
      const waMessages = app.findCollectionByNameOrId('whatsapp_messages')
      const fieldsToRemove = [
        'media_file',
        'media_type',
        'media_filename',
        'media_mime',
        'media_size',
        'media_url',
      ]
      for (const f of fieldsToRemove) {
        const field = waMessages.fields.getByName(f)
        if (field) waMessages.fields.remove(field)
      }
      app.save(waMessages)
    } catch (_) {}

    try {
      const igMessages = app.findCollectionByNameOrId('instagram_messages')
      const fieldsToRemove = [
        'media_file',
        'media_type',
        'media_filename',
        'media_mime',
        'media_size',
        'media_url',
      ]
      for (const f of fieldsToRemove) {
        const field = igMessages.fields.getByName(f)
        if (field) igMessages.fields.remove(field)
      }
      app.save(igMessages)
    } catch (_) {}
  },
)
