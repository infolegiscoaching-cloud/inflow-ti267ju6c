// Migration 0062: inspeciona chaves de validação do POST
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

    // Faz requisição POST e grava texto bruto da resposta para vermos data: { nome: ... }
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
        test_id: 'probe_0062_raw_text',
        target_url: baseUrl + '/api/collections/clientes/records',
        path: '/api/collections/clientes/records',
        method: 'POST',
        status_code: postResp.statusCode,
        response_snippet: postResp.rawText || '',
        error_message: '',
        details: { raw: postResp.rawText },
      })
      app.save(logRec)
    } catch (err) {
      //
    }
  },
  (app) => {},
)
