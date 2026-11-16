/// <reference path="../pb_data/types.d.ts" />
// 1773000016 — coleções de Web Push: push_subscriptions e push_settings
migrate(
  (app) => {
    const usersId = '_pb_users_auth_'

    // ---------- push_subscriptions ----------
    const subs = new Collection({
      name: 'push_subscriptions',
      type: 'base',
      // usuário gerencia apenas as próprias assinaturas
      listRule: "@request.auth.id != '' && user = @request.auth.id",
      viewRule: "@request.auth.id != '' && user = @request.auth.id",
      createRule: "@request.auth.id != '' && @request.body.user = @request.auth.id",
      updateRule: "@request.auth.id != '' && user = @request.auth.id",
      deleteRule: "@request.auth.id != '' && user = @request.auth.id",
      fields: [
        {
          name: 'user',
          type: 'relation',
          required: true,
          collectionId: usersId,
          cascadeDelete: true,
          maxSelect: 1,
        },
        { name: 'subscription', type: 'json', maxSize: 8192 },
        { name: 'endpoint', type: 'text', required: true, min: 8, max: 1000 },
        { name: 'user_agent', type: 'text', max: 300 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_push_subs_endpoint ON push_subscriptions (endpoint)',
        'CREATE INDEX idx_push_subs_user ON push_subscriptions (user)',
      ],
    })
    app.save(subs)

    // ---------- push_settings ----------
    const settings = new Collection({
      name: 'push_settings',
      type: 'base',
      listRule: "@request.auth.id != '' && user = @request.auth.id",
      viewRule: "@request.auth.id != '' && user = @request.auth.id",
      createRule: "@request.auth.id != '' && @request.body.user = @request.auth.id",
      updateRule: "@request.auth.id != '' && user = @request.auth.id",
      deleteRule: "@request.auth.id != '' && user = @request.auth.id",
      fields: [
        {
          name: 'user',
          type: 'relation',
          required: true,
          collectionId: usersId,
          cascadeDelete: true,
          maxSelect: 1,
        },
        // NÃO required: required em bool rejeita false ("Cannot be blank")
        { name: 'enabled', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_push_settings_user ON push_settings (user)'],
    })
    app.save(settings)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('push_subscriptions'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('push_settings'))
    } catch (_) {}
  },
)
