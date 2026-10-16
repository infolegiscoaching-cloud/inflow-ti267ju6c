// Migration 0063: testa campos comuns e listagem com filtros em /api/collections/clientes/records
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

    const filterTests = [
      "nome ~ 'teste'",
      "name ~ 'teste'",
      "razao_social ~ 'teste'",
      "telefone ~ '99'",
      "phone ~ '99'",
      "celular ~ '99'",
      "cpf ~ '1'",
      "cnpj ~ '1'",
      "status ~ 'ativo'",
    ]

    for (let i = 0; i < filterTests.length; i++) {
      const f = filterTests[i]
      const testUrl = baseUrl + '/api/collections/clientes/records?filter=' + encodeURIComponent(f)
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
          test_id: 'probe_0063_filter_fields',
          target_url: testUrl,
          path: f,
          method: 'GET',
          status_code: resp.statusCode,
          response_snippet: (resp.rawText || '').slice(0, 500),
          error_message: '',
          details: { json: resp.json },
        })
        app.save(logRec)
      } catch (e) {
        //
      }
    }
  },
  (app) => {},
)
