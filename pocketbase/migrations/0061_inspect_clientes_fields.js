// Migration 0061: descobre quais coleções existem e testa criação de cliente teste ou schema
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

    // Tenta POST /api/collections/clientes/records com payload vazio para ver quais campos são esperados
    try {
      const postResp = $http.send({
        url: baseUrl + '/api/collections/clientes/records',
        method: 'POST',
        headers: {
          'X-API-Key': apiKey,
          'X-Api-Key': apiKey,
          Authorization: 'Bearer ' + apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
        timeout: 5,
      })

      const logRec = new Record(col, {
        test_id: 'probe_0061_post_empty_cliente',
        target_url: baseUrl + '/api/collections/clientes/records',
        path: '/api/collections/clientes/records',
        method: 'POST',
        status_code: postResp.statusCode,
        response_snippet: (postResp.rawText || '').slice(0, 1000),
        error_message: '',
        details: { json: postResp.json },
      })
      app.save(logRec)
    } catch (err) {
      const logRec = new Record(col, {
        test_id: 'probe_0061_post_empty_cliente',
        target_url: baseUrl + '/api/collections/clientes/records',
        path: '/api/collections/clientes/records',
        method: 'POST',
        status_code: 0,
        response_snippet: '',
        error_message: String(err && err.message ? err.message : err),
        details: {},
      })
      app.save(logRec)
    }
  },
  (app) => {},
)
