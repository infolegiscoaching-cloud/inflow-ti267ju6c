// Migration 0065: limpa logs de diagnóstico das migrations anteriores
migrate(
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('siaf_diagnostic_logs')
      app.truncateCollection(col)
    } catch (_) {}
  },
  (app) => {},
)
