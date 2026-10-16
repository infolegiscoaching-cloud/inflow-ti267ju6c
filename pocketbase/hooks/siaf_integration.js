// Hook pb_hooks: /backend/v1/siaf/search e /backend/v1/siaf/check-duplicate
// Integração real com o SIAF Financeiro da Infolegis (Skip Cloud PocketBase).
// Base de clientes: /api/collections/clientes/records
// Campos descobertos: nome, telefone, cpf, cnpj, email, cidade, estado, endereco, tipo.
// Autenticação: Header X-API-Key lido de $secrets.get('SIAF_API_KEY') ou $os.getenv('SIAF_API_KEY').

routerAdd(
  'GET',
  '/backend/v1/siaf/search',
  (e) => {
    var rawBaseUrl =
      $secrets.get('SIAF_BASE_URL') ||
      $os.getenv('SIAF_BASE_URL') ||
      $secrets.get('FINANCEIRO_BACKEND_URL') ||
      $os.getenv('FINANCEIRO_BACKEND_URL') ||
      ''
    var apiKey =
      $secrets.get('SIAF_API_KEY') ||
      $os.getenv('SIAF_API_KEY') ||
      $secrets.get('SIAF_API_TOKEN') ||
      $os.getenv('SIAF_API_TOKEN') ||
      ''

    var baseUrl = rawBaseUrl.replace(/\/$/, '')

    if (!baseUrl || !apiKey) {
      return e.json(200, {
        success: false,
        isConfigured: false,
        total: 0,
        contacts: [],
        message: 'Credenciais SIAF não configuradas no backend.',
      })
    }

    var q = (e.request.url.query().get('q') || '').trim()
    var phone = (e.request.url.query().get('phone') || '').trim()
    var name = (e.request.url.query().get('name') || '').trim()

    var digits = (phone || q).replace(/\D/g, '')
    var searchName = (name || q).trim()

    // Monta filtros PocketBase para a coleção `clientes` do SIAF
    var filterConditions = []
    if (digits && digits.length >= 4) {
      // Busca pelo fragmento de telefone
      filterConditions.push('telefone ~ "' + digits + '"')
      // Se tiver mais de 8 dígitos, testa também os últimos 8 dígitos
      if (digits.length > 8) {
        var last8 = digits.slice(-8)
        filterConditions.push('telefone ~ "' + last8 + '"')
      }
    }

    if (searchName && searchName.length >= 2 && !/^\d+$/.test(searchName)) {
      // Escapa aspas para segurança do filtro
      var cleanNameTerm = searchName.replace(/["\\]/g, '')
      filterConditions.push('nome ~ "' + cleanNameTerm + '"')
    }

    // Se a busca tiver CPF/CNPJ
    if (digits && (digits.length === 11 || digits.length === 14)) {
      filterConditions.push('cpf ~ "' + digits + '"')
      filterConditions.push('cnpj ~ "' + digits + '"')
    }

    var pbFilter = filterConditions.length > 0 ? filterConditions.join(' || ') : ''
    var queryParams = 'page=1&perPage=50&sort=-created'
    if (pbFilter) {
      queryParams += '&filter=' + encodeURIComponent(pbFilter)
    }

    var targetUrl = baseUrl + '/api/collections/clientes/records?' + queryParams

    try {
      var resp = $http.send({
        url: targetUrl,
        method: 'GET',
        headers: {
          'X-API-Key': apiKey,
          'X-Api-Key': apiKey,
          Authorization: 'Bearer ' + apiKey,
          Accept: 'application/json',
        },
        timeout: 6,
      })

      if (resp.statusCode >= 200 && resp.statusCode < 300) {
        var data = resp.json || {}
        var items = Array.isArray(data.items) ? data.items : Array.isArray(data) ? data : []

        var contacts = []
        for (var i = 0; i < items.length; i++) {
          var item = items[i]
          var cName = item.nome || item.name || ''
          var cPhone = item.telefone || item.phone || item.celular || ''
          var cDoc = item.cpf || item.cnpj || item.documento || ''
          var cEmail = item.email || ''
          var cCity = item.cidade || ''
          var cState = item.estado || ''
          var cTipo = item.tipo || ''

          var cDigits = String(cPhone).replace(/\D/g, '')
          if (cDigits.length === 10 || cDigits.length === 11) {
            cDigits = '55' + cDigits
          }

          contacts.push({
            id: item.id || 'siaf_' + i,
            name: cName,
            phone: cDigits || cPhone,
            rawPhone: cPhone,
            document: cDoc,
            email: cEmail,
            status: 'ativo',
            city: cCity,
            state: cState,
            type: cTipo,
            source: 'siaf',
          })
        }

        return e.json(200, {
          success: true,
          isConfigured: true,
          total: contacts.length,
          contacts: contacts,
          endpoint: '/api/collections/clientes/records',
          statusCode: resp.statusCode,
        })
      } else {
        return e.json(200, {
          success: false,
          isConfigured: true,
          total: 0,
          contacts: [],
          endpoint: '/api/collections/clientes/records',
          statusCode: resp.statusCode,
          error: 'SIAF retornou status HTTP ' + resp.statusCode,
        })
      }
    } catch (err) {
      return e.json(200, {
        success: false,
        isConfigured: true,
        total: 0,
        contacts: [],
        endpoint: '/api/collections/clientes/records',
        error: String(err && err.message ? err.message : err),
      })
    }
  },
  $apis.requireAuth(),
)

// Endpoint POST para verificação isolada de duplicidade
routerAdd(
  'POST',
  '/backend/v1/siaf/check-duplicate',
  (e) => {
    var rawBaseUrl =
      $secrets.get('SIAF_BASE_URL') ||
      $os.getenv('SIAF_BASE_URL') ||
      $secrets.get('FINANCEIRO_BACKEND_URL') ||
      $os.getenv('FINANCEIRO_BACKEND_URL') ||
      ''
    var apiKey =
      $secrets.get('SIAF_API_KEY') ||
      $os.getenv('SIAF_API_KEY') ||
      $secrets.get('SIAF_API_TOKEN') ||
      $os.getenv('SIAF_API_TOKEN') ||
      ''

    var baseUrl = rawBaseUrl.replace(/\/$/, '')

    if (!baseUrl || !apiKey) {
      return e.json(200, {
        exists: false,
        isConfigured: false,
        contacts: [],
        message: 'SIAF não configurado',
      })
    }

    var body = {}
    try {
      body = e.requestInfo().body || {}
    } catch (_) {}

    var phone = String(body.phone || '').trim()
    var name = String(body.name || '').trim()

    var digits = phone.replace(/\D/g, '')
    var conditions = []

    if (digits.length >= 8) {
      var phoneSuffix = digits.slice(-8)
      conditions.push('telefone ~ "' + phoneSuffix + '"')
    }

    if (name.length >= 3) {
      var cleanName = name.replace(/["\\]/g, '')
      conditions.push('nome ~ "' + cleanName + '"')
    }

    if (conditions.length === 0) {
      return e.json(200, {
        exists: false,
        isConfigured: true,
        contacts: [],
      })
    }

    var filter = conditions.join(' || ')
    var url =
      baseUrl +
      '/api/collections/clientes/records?page=1&perPage=5&filter=' +
      encodeURIComponent(filter)

    try {
      var resp = $http.send({
        url: url,
        method: 'GET',
        headers: {
          'X-API-Key': apiKey,
          'X-Api-Key': apiKey,
          Authorization: 'Bearer ' + apiKey,
          Accept: 'application/json',
        },
        timeout: 5,
      })

      if (resp.statusCode >= 200 && resp.statusCode < 300) {
        var data = resp.json || {}
        var items = Array.isArray(data.items) ? data.items : []
        var exists = items.length > 0
        var matched = []

        for (var i = 0; i < items.length; i++) {
          var it = items[i]
          matched.push({
            id: it.id,
            name: it.nome || '',
            phone: it.telefone || '',
            email: it.email || '',
            document: it.cpf || it.cnpj || '',
            city: it.cidade || '',
            state: it.estado || '',
            source: 'siaf',
          })
        }

        var warning = undefined
        if (exists) {
          var first = matched[0]
          var infoExtra = []
          if (first.name) infoExtra.push(first.name)
          if (first.city || first.state) {
            infoExtra.push([first.city, first.state].filter(Boolean).join('/'))
          }
          warning =
            'Este contato já consta no SIAF Financeiro' +
            (infoExtra.length > 0 ? ' (' + infoExtra.join(' • ') + ')' : '') +
            '.'
        }

        return e.json(200, {
          exists: exists,
          isConfigured: true,
          contacts: matched,
          warning: warning,
          endpoint: '/api/collections/clientes/records',
        })
      } else {
        return e.json(200, {
          exists: false,
          isConfigured: true,
          contacts: [],
          error: 'SIAF HTTP ' + resp.statusCode,
          endpoint: '/api/collections/clientes/records',
        })
      }
    } catch (err) {
      return e.json(200, {
        exists: false,
        isConfigured: true,
        contacts: [],
        error: String(err && err.message ? err.message : err),
        endpoint: '/api/collections/clientes/records',
      })
    }
  },
  $apis.requireAuth(),
)
