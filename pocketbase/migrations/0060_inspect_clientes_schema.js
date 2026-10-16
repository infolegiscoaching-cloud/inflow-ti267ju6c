// Migration 0060: examina registros reais de /api/collections/clientes/records do SIAF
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

    const queries = ['/api/collections/clientes/records?page=1&perPage=5']

    for (let i = 0; i < queries.length; i++) {
      const q = queries[i]
      const fullUrl = baseUrl + q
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

        const logRec = new Record(col, {
          test_id: 'probe_0060_clientes_schema',
          target_url: fullUrl,
          path: q,
          method: 'GET',
          status_code: resp.statusCode,
          response_snippet: (resp.rawText || '').slice(0, 1000),
          error_message: '',
          details: { json: resp.json },
        })
        app.save(logRec)
      } catch (e) {
        const logRec = new Record(col, {
          test_id: 'probe_0060_clientes_schema',
          target_url: fullUrl,
          path: q,
          method: 'GET',
          status_code: 0,
          response_snippet: '',
          error_message: String(e && e.message ? e.message : e),
          details: {},
        })
        app.save(logRec)
      }
    }
  },
  (app) => {},
)
