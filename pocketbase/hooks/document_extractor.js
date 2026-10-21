// ============================================================
// DOCUMENT TEXT EXTRACTOR (pb_hooks)
// POST /backend/v1/knowledge/extract-file
// Extrai texto de arquivos PDF, DOCX, XLSX, TXT, MD
// Utiliza $documents.toMarkdown para documentos estruturados
// com fallback para leitura direta de texto puro.
// ============================================================

routerAdd(
  'POST',
  '/backend/v1/knowledge/extract-file',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) {
        return e.json(401, { error: 'Autenticação necessária.' })
      }

      const files = e.findUploadedFiles('file')
      if (!files || files.length === 0) {
        return e.badRequestError('Envie um arquivo para extração.')
      }

      const uploadedFile = files[0]
      const originalName = uploadedFile.name || 'documento'
      const lowerName = originalName.toLowerCase()

      // Detectar extensão
      const extMatch = lowerName.match(/\.([a-z0-9]+)$/)
      const ext = extMatch ? `.${extMatch[1]}` : ''

      console.log(
        `[extract_file] Início de extração. Arquivo: "${originalName}" | Extensão: "${ext}" | Tamanho informado: ${uploadedFile.size || 0} bytes | Usuário: ${auth.id}`,
      )

      let text = ''
      let isTruncated = false

      const isStructuredDoc =
        lowerName.endsWith('.pdf') ||
        lowerName.endsWith('.docx') ||
        lowerName.endsWith('.xlsx') ||
        lowerName.endsWith('.pptx')

      if (isStructuredDoc) {
        // Documentos estruturados utilizam $documents.toMarkdown
        try {
          const docRes = $documents.toMarkdown({ file: uploadedFile })
          text = (docRes && docRes.markdown) || ''
          isTruncated = Boolean(docRes && docRes.truncated)
          console.log(
            `[extract_file] Sucesso na extração estruturada ($documents.toMarkdown). Arquivo: "${originalName}" | Extensão: "${ext}" | Caracteres extraídos: ${text.length} | Truncado: ${isTruncated}`,
          )
        } catch (err) {
          console.log(
            `[extract_file] Erro na extração estruturada. Arquivo: "${originalName}" | Extensão: "${ext}" | Status: ${err.status} | Erro: ${err.message}`,
          )
          if (err.status === 422) {
            return e.json(422, {
              error:
                'O documento não possui camada de texto selecionável (pode ser digitalizado/imagem). Envie um arquivo com texto selecionável.',
            })
          }
          if (err.status === 413) {
            return e.json(413, { error: 'O arquivo excede o limite máximo permitido (10MB).' })
          }
          return e.json(400, {
            error: 'Falha ao processar arquivo: ' + (err.message || 'formato incompatível'),
          })
        }
      } else {
        // Arquivos de texto puro: .md, .txt, .csv, .json, .tsv, etc.
        // Ler diretamente sem passar pelo $documents.toMarkdown
        try {
          let readSuccess = false
          let lastReadError = null

          // Tentativa 1: file.reader.open() com toString()
          if (
            !readSuccess &&
            uploadedFile.reader &&
            typeof uploadedFile.reader.open === 'function'
          ) {
            let reader = null
            try {
              reader = uploadedFile.reader.open()
              if (reader) {
                text = toString(reader)
                readSuccess = true
              }
            } catch (err1) {
              lastReadError = err1
            } finally {
              if (reader && typeof reader.close === 'function') {
                try {
                  reader.close()
                } catch (_) {}
              }
            }
          }

          // Tentativa 2: toString direto no objeto do arquivo
          if (!readSuccess) {
            try {
              const directStr = toString(uploadedFile)
              if (
                typeof directStr === 'string' &&
                directStr.length > 0 &&
                directStr !== '[object Object]'
              ) {
                text = directStr
                readSuccess = true
              }
            } catch (err2) {
              if (!lastReadError) lastReadError = err2
            }
          }

          // Tentativa 3: caso o arquivo tenha propriedade bytes ou buffer
          if (!readSuccess && uploadedFile.bytes) {
            try {
              text = toString(uploadedFile.bytes)
              readSuccess = true
            } catch (err3) {
              if (!lastReadError) lastReadError = err3
            }
          }

          if (!readSuccess) {
            const reason = lastReadError
              ? lastReadError.message || String(lastReadError)
              : 'leitor de arquivo indisponível'
            console.log(
              `[extract_file] Falha ao ler arquivo de texto diretamente. Arquivo: "${originalName}" | Extensão: "${ext}" | Motivo: ${reason}`,
            )
            return e.json(400, {
              error: `Falha ao ler arquivo de texto "${originalName}": ${reason}`,
            })
          }

          console.log(
            `[extract_file] Sucesso na leitura direta de texto. Arquivo: "${originalName}" | Extensão: "${ext}" | Caracteres lidos: ${text.length}`,
          )
        } catch (textErr) {
          const reason = textErr.message || String(textErr)
          console.log(
            `[extract_file] Erro inesperado ao ler arquivo de texto. Arquivo: "${originalName}" | Extensão: "${ext}" | Erro: ${reason}`,
          )
          return e.json(400, {
            error: `Erro ao extrair conteúdo de texto de "${originalName}": ${reason}`,
          })
        }
      }

      // Limitar a 50.000 caracteres para não sobrecarregar
      if (text.length > 50000) {
        text = text.substring(0, 50000)
        isTruncated = true
      }

      console.log(
        `[extract_file] Concluído com sucesso para "${originalName}". Tamanho final: ${text.length} caracteres | Truncado: ${isTruncated}`,
      )

      return e.json(200, {
        success: true,
        filename: originalName,
        text: text,
        truncated: isTruncated,
        length: text.length,
      })
    } catch (globalErr) {
      console.log(`[extract_file] Erro geral não tratado: ${globalErr.message}`)
      return e.json(500, {
        error: globalErr.message || 'Erro interno ao extrair texto do arquivo.',
      })
    }
  },
  $apis.requireAuth(),
)
