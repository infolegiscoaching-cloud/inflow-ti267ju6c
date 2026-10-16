// Migration 0058: cria collection transitória siaf_diagnostic_logs para registro e inspeção de testes da integração SIAF
migrate(
  (app) => {
    const collection = new Collection({
      name: 'siaf_diagnostic_logs',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: null,
      deleteRule: "@request.auth.role = 'gestor'",
      fields: [
        { name: 'test_id', type: 'text' },
        { name: 'target_url', type: 'text' },
        { name: 'path', type: 'text' },
        { name: 'method', type: 'text' },
        { name: 'status_code', type: 'number' },
        { name: 'response_snippet', type: 'text' },
        { name: 'error_message', type: 'text' },
        { name: 'details', type: 'json' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(collection)

    // Testa diretamente no up() os caminhos da API SIAF usando $http e grava os resultados
    const rawBaseUrl =
      $secrets.get('SIAF_BASE_URL') ||
      $os.getenv('SIAF_BASE_URL') ||
      $secrets.get('FINANCEIRO_BACKEND_URL') ||
      $os.getenv('FINANCEIRO_BACKEND_URL') ||
      ''
    const apiKey =
      $secrets.get('SIAF_API_KEY') ||
      $os.getenv('SIAF_API_KEY') ||
      $secrets.get('SIAF_API_TOKEN') ||
      $os.getenv('SIAF_API_TOKEN') ||
      ''

    const baseUrl = rawBaseUrl.replace(/\/$/, '')

    const paths = [
      '/',
      '/health',
      '/api/health',
      '/clientes',
      '/api/clientes',
      '/api/v1/clientes',
      '/contacts',
      '/api/contacts',
      '/contacts/search',
      '/api/contatos',
      '/contatos',
    ]

    for (let i = 0; i < paths.length; i++) {
      const p = paths[i]
      const fullUrl = baseUrl + p
      let statusCode = 0
      let snippet = ''
      let errMsg = ''
      let detailsObj = {}

      try {
        const resp = $http.send({
          url: fullUrl,
          method: 'GET',
          headers: {
            'X-API-Key': apiKey,
            'X-Api-Key': apiKey,
            Authorization: 'Bearer ' + apiKey,
            Accept: 'application/json',
          },
          timeout: 5,
        })
        statusCode = resp.statusCode
        snippet = (resp.rawText || '').slice(0, 300)
        detailsObj = { headers: resp.headers, isJson: Boolean(resp.json) }
      } catch (e) {
        errMsg = String(e && e.message ? e.message : e)
      }

      const logRec = new Record(collection, {
        test_id: 'initial_migration_probe',
        target_url: fullUrl,
        path: p,
        method: 'GET',
        status_code: statusCode,
        response_snippet: snippet,
        error_message: errMsg,
        details: detailsObj,
      })
      app.save(logRec)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('siaf_diagnostic_logs')
      app.delete(col)
    } catch (_) {}
  },
)
