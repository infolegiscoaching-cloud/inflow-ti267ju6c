// Migration 0064: testa mais campos na coleção clientes do SIAF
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

    const testFields = [
      'email',
      'situacao',
      'observacoes',
      'notes',
      'documento',
      'cidade',
      'uf',
      'estado',
      'endereco',
      'tipo',
      'categoria',
      'valor',
      'ativo',
    ]

    for (let i = 0; i < testFields.length; i++) {
      const f = testFields[i]
      const testUrl =
        baseUrl + '/api/collections/clientes/records?filter=' + encodeURIComponent(f + ' != ""')
      try {
        const resp = $http.send({
          url: testUrl,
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
          test_id: 'probe_0064_field_names',
          target_url: testUrl,
          path: f,
          method: 'GET',
          status_code: resp.statusCode,
          response_snippet: (resp.rawText || '').slice(0, 500),
          error_message: '',
          details: { validField: resp.statusCode === 200 },
        })
        app.save(logRec)
      } catch (e) {
        //
      }
    }
  },
  (app) => {},
)
