// Migration 0059: probe avançado no backend PocketBase do SIAF Financeiro
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('siaf_diagnostic_logs')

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
      '/api/health',
      '/api/collections',
      '/api/collections/clientes/records',
      '/api/collections/contatos/records',
      '/api/collections/contacts/records',
      '/api/collections/customers/records',
      '/api/collections/clients/records',
      '/api/collections/users/records',
      '/backend/v1/clientes',
      '/backend/v1/contacts',
      '/backend/v1/contatos',
      '/backend/v1/clients',
      '/backend/v1/whatsapp/contacts-search',
      '/api/v1/clientes',
      '/api/v1/contacts',
      '/api/v1/customers',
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
        snippet = (resp.rawText || '').slice(0, 500)
        detailsObj = { headers: resp.headers, isJson: Boolean(resp.json) }
      } catch (e) {
        errMsg = String(e && e.message ? e.message : e)
      }

      const logRec = new Record(col, {
        test_id: 'probe_0059_pb_paths',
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
    // no-op down
  },
)
