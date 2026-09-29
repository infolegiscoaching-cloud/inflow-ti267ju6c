// Hook: Indexação e Extração de Conteúdo da Base de Conhecimento
// 1. Endpoint manual /backend/v1/knowledge/reindex: recebe { id: string } e indexa imediatamente
// 2. onRecordAfterCreateSuccess('knowledge_base') e onRecordAfterUpdateSuccess('knowledge_base')
//    para extrair automaticamente conteúdo de links (fetch HTTP + parsing de HTML) e documentos ($documents.toMarkdown).
// NOTA: Em PocketBase hooks, todas as funções auxiliares DEVEM ficar inline para respeitar o escopo da JSVM.

routerAdd(
  'POST',
  '/backend/v1/knowledge/reindex',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) {
        return e.json(401, { error: 'Autenticação necessária.' })
      }

      const body = e.requestInfo().body || {}
      const id = (body.id || '').trim()
      if (!id) {
        return e.badRequestError('ID do item é obrigatório.')
      }

      const record = $app.findRecordById('knowledge_base', id)
      if (!record) {
        return e.notFoundError('Item não encontrado.')
      }

      const type = record.getString('type')
      const url = record.getString('url')
      const file = record.getString('file')
      const title = record.getString('title')

      let extractedText = ''
      let status = 'pendente'
      let errorMessage = ''

      if (type === 'link') {
        if (!url) {
          status = 'falha'
          errorMessage = 'URL não preenchida.'
        } else {
          try {
            console.log('[knowledge_index] Buscando URL:', url)
            const res = $http.send({
              url: url,
              method: 'GET',
              headers: {
                'User-Agent':
                  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 InflowBot/1.0',
                Accept:
                  'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.7',
              },
              timeout: 20,
            })

            const rawHtml = res.raw || ''
            if (!rawHtml || res.statusCode >= 400) {
              status = 'falha'
              errorMessage = `Servidor retornou status HTTP ${res.statusCode}`
            } else {
              // Limpeza simples e segura de HTML
              let clean = rawHtml
                // Remover scripts, styles, noscript, svg, iframes
                .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
                .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
                .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, ' ')
                .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
                .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, ' ')
                // Quebrar tags de bloco para nova linha
                .replace(/<\/(p|div|h[1-6]|li|tr|section|article)>/gi, '\n')
                .replace(/<br\s*[\/]?>/gi, '\n')
                // Remover demais tags
                .replace(/<[^>]+>/g, ' ')
                // Decodificar entidades HTML comuns
                .replace(/&nbsp;/gi, ' ')
                .replace(/&amp;/gi, '&')
                .replace(/&lt;/gi, '<')
                .replace(/&gt;/gi, '>')
                .replace(/&quot;/gi, '"')
                .replace(/&#39;/gi, "'")
                .replace(/&bull;/gi, '•')
                // Normalizar espaços e quebras de linha
                .replace(/[ \t]+/g, ' ')
                .replace(/\n\s*\n+/g, '\n\n')
                .trim()

              // Limitar a ~25.000 caracteres para segurança de contexto e armazenamento
              if (clean.length > 25000) {
                clean =
                  clean.substring(0, 25000) +
                  '\n\n[... Conteúdo truncado para otimização de IA ...]'
              }

              if (clean.length > 50) {
                extractedText = clean
                status = 'indexado'
              } else {
                status = 'falha'
                errorMessage = 'Página não contém texto principal legível ou requer autenticação.'
              }
            }
          } catch (fetchErr) {
            console.log('[knowledge_index] Erro ao buscar link:', fetchErr.message)
            status = 'falha'
            errorMessage = 'Falha ao conectar na URL: ' + (fetchErr.message || 'Erro de rede')
          }
        }
      } else if (type === 'documento') {
        if (!file) {
          status = 'falha'
          errorMessage = 'Nenhum arquivo anexado.'
        } else {
          try {
            console.log('[knowledge_index] Extraindo documento:', file)
            // Usa $documents.toMarkdown para PDF, DOCX, XLSX, etc.
            const docResult = $documents.toMarkdown({
              record: record,
              field: 'file',
            })

            let md = (docResult && docResult.markdown) || ''
            if (md && md.trim()) {
              if (md.length > 25000) {
                md =
                  md.substring(0, 25000) + '\n\n[... Conteúdo truncado para otimização de IA ...]'
              }
              extractedText = md
              status = 'indexado'
            } else {
              status = 'falha'
              errorMessage = 'Documento sem texto extraível.'
            }
          } catch (docErr) {
            console.log('[knowledge_index] Erro ao converter documento:', docErr.message)
            status = 'falha'
            if (docErr.status === 422) {
              errorMessage = 'PDF digitalizado sem camada de texto (requer OCR).'
            } else if (docErr.status === 413) {
              errorMessage = 'Arquivo excede o limite máximo permitido.'
            } else {
              errorMessage = 'Não foi possível extrair o texto deste formato de arquivo.'
            }
          }
        }
      }

      record.set('indexed_content', extractedText)
      record.set('indexed_status', status)
      record.set('indexed_error', errorMessage)
      record.set('indexed_at', new Date().toISOString())

      $app.save(record)

      return e.json(200, {
        success: true,
        id: record.id,
        title: title,
        type: type,
        status: status,
        error: errorMessage,
        content_length: extractedText.length,
      })
    } catch (err) {
      console.log('[knowledge_index] Erro geral na rota de reindexação:', err.message)
      return e.json(500, { error: err.message || 'Erro interno ao indexar conteúdo.' })
    }
  },
  $apis.requireAuth(),
)

// Hook de ciclo de vida após criação com sucesso:
// Dispara indexação automática sem travar a requisição do usuário
onRecordAfterCreateSuccess('knowledge_base', (e) => {
  try {
    const record = e.record
    if (!record) return

    const type = record.getString('type')
    const url = record.getString('url')
    const file = record.getString('file')

    // Se já estiver indexado, pula
    if (record.getString('indexed_status') === 'indexado' && record.getString('indexed_content')) {
      return
    }

    let extractedText = ''
    let status = 'pendente'
    let errorMessage = ''

    if (type === 'link' && url) {
      try {
        const res = $http.send({
          url: url,
          method: 'GET',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 InflowBot/1.0',
            Accept:
              'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.7',
          },
          timeout: 15,
        })

        const rawHtml = res.raw || ''
        if (rawHtml && res.statusCode < 400) {
          let clean = rawHtml
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
            .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
            .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, ' ')
            .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
            .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, ' ')
            .replace(/<\/(p|div|h[1-6]|li|tr|section|article)>/gi, '\n')
            .replace(/<br\s*[\/]?>/gi, '\n')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&quot;/gi, '"')
            .replace(/&#39;/gi, "'")
            .replace(/&bull;/gi, '•')
            .replace(/[ \t]+/g, ' ')
            .replace(/\n\s*\n+/g, '\n\n')
            .trim()

          if (clean.length > 25000) {
            clean =
              clean.substring(0, 25000) + '\n\n[... Conteúdo truncado para otimização de IA ...]'
          }

          if (clean.length > 50) {
            extractedText = clean
            status = 'indexado'
          } else {
            status = 'falha'
            errorMessage = 'Página não contém texto principal legível.'
          }
        } else {
          status = 'falha'
          errorMessage = `HTTP ${res.statusCode}`
        }
      } catch (errLink) {
        status = 'falha'
        errorMessage = errLink.message || 'Erro ao carregar link'
      }
    } else if (type === 'documento' && file) {
      try {
        const docResult = $documents.toMarkdown({
          record: record,
          field: 'file',
        })
        let md = (docResult && docResult.markdown) || ''
        if (md && md.trim()) {
          if (md.length > 25000) {
            md = md.substring(0, 25000) + '\n\n[... Conteúdo truncado para otimização de IA ...]'
          }
          extractedText = md
          status = 'indexado'
        } else {
          status = 'falha'
          errorMessage = 'Documento sem texto extraível.'
        }
      } catch (errDoc) {
        status = 'falha'
        if (errDoc.status === 422) {
          errorMessage = 'PDF digitalizado sem camada de texto.'
        } else {
          errorMessage = 'Erro ao processar documento.'
        }
      }
    }

    record.set('indexed_content', extractedText)
    record.set('indexed_status', status)
    record.set('indexed_error', errorMessage)
    record.set('indexed_at', new Date().toISOString())
    $app.save(record)
  } catch (ePost) {
    console.log('[knowledge_index] Erro no onRecordAfterCreateSuccess:', ePost.message)
  }
})

// Hook de ciclo de vida após atualização:
// Se a URL ou o arquivo foram alterados, reindexa
onRecordAfterUpdateSuccess('knowledge_base', (e) => {
  try {
    const record = e.record
    if (!record) return

    const orig = record.original()
    const origUrl = orig ? orig.getString('url') : ''
    const origFile = orig ? orig.getString('file') : ''
    const origType = orig ? orig.getString('type') : ''

    const currUrl = record.getString('url')
    const currFile = record.getString('file')
    const currType = record.getString('type')

    const changed =
      origUrl !== currUrl ||
      origFile !== currFile ||
      origType !== currType ||
      !record.getString('indexed_status')

    if (!changed) {
      return
    }

    let extractedText = ''
    let status = 'pendente'
    let errorMessage = ''

    if (currType === 'link' && currUrl) {
      try {
        const res = $http.send({
          url: currUrl,
          method: 'GET',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 InflowBot/1.0',
            Accept:
              'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.7',
          },
          timeout: 15,
        })

        const rawHtml = res.raw || ''
        if (rawHtml && res.statusCode < 400) {
          let clean = rawHtml
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
            .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
            .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, ' ')
            .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
            .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, ' ')
            .replace(/<\/(p|div|h[1-6]|li|tr|section|article)>/gi, '\n')
            .replace(/<br\s*[\/]?>/gi, '\n')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&quot;/gi, '"')
            .replace(/&#39;/gi, "'")
            .replace(/&bull;/gi, '•')
            .replace(/[ \t]+/g, ' ')
            .replace(/\n\s*\n+/g, '\n\n')
            .trim()

          if (clean.length > 25000) {
            clean =
              clean.substring(0, 25000) + '\n\n[... Conteúdo truncado para otimização de IA ...]'
          }

          if (clean.length > 50) {
            extractedText = clean
            status = 'indexado'
          } else {
            status = 'falha'
            errorMessage = 'Página não contém texto principal legível.'
          }
        } else {
          status = 'falha'
          errorMessage = `HTTP ${res.statusCode}`
        }
      } catch (errLink) {
        status = 'falha'
        errorMessage = errLink.message || 'Erro ao carregar link'
      }
    } else if (currType === 'documento' && currFile) {
      try {
        const docResult = $documents.toMarkdown({
          record: record,
          field: 'file',
        })
        let md = (docResult && docResult.markdown) || ''
        if (md && md.trim()) {
          if (md.length > 25000) {
            md = md.substring(0, 25000) + '\n\n[... Conteúdo truncado para otimização de IA ...]'
          }
          extractedText = md
          status = 'indexado'
        } else {
          status = 'falha'
          errorMessage = 'Documento sem texto extraível.'
        }
      } catch (errDoc) {
        status = 'falha'
        if (errDoc.status === 422) {
          errorMessage = 'PDF digitalizado sem camada de texto.'
        } else {
          errorMessage = 'Erro ao processar documento.'
        }
      }
    }

    record.set('indexed_content', extractedText)
    record.set('indexed_status', status)
    record.set('indexed_error', errorMessage)
    record.set('indexed_at', new Date().toISOString())
    $app.save(record)
  } catch (eUp) {
    console.log('[knowledge_index] Erro no onRecordAfterUpdateSuccess:', eUp.message)
  }
})
