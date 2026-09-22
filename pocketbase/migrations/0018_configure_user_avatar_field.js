migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    const avatarField = users.fields.getByName('avatar')
    if (avatarField) {
      avatarField.maxSelect = 1
      avatarField.maxSize = 5242880 // 5MB
      avatarField.mimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
      app.save(users)
    }
  },
  (app) => {
    // rollback
  },
)
