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

      let text = ''
      let isTruncated = false

      if (
        lowerName.endsWith('.pdf') ||
        lowerName.endsWith('.docx') ||
        lowerName.endsWith('.xlsx') ||
        lowerName.endsWith('.pptx')
      ) {
        try {
          const docRes = $documents.toMarkdown({ file: uploadedFile })
          text = (docRes && docRes.markdown) || ''
          isTruncated = Boolean(docRes && docRes.truncated)
        } catch (err) {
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
        // Arquivos TXT, MD, CSV ou semelhantes
        try {
          // No goja/Skip Cloud, tenta converter o arquivo direto
          const docRes = $documents.toMarkdown({ file: uploadedFile })
          text = (docRes && docRes.markdown) || ''
        } catch (_) {
          return e.json(400, {
            error: 'Formato não suportado para extração direta. Use PDF, DOCX, XLSX, TXT ou MD.',
          })
        }
      }

      // Limitar a 50.000 caracteres para não sobrecarregar
      if (text.length > 50000) {
        text = text.substring(0, 50000)
        isTruncated = true
      }

      return e.json(200, {
        success: true,
        filename: originalName,
        text: text,
        truncated: isTruncated,
        length: text.length,
      })
    } catch (globalErr) {
      console.log('[extract_file] Erro geral:', globalErr.message)
      return e.json(500, {
        error: globalErr.message || 'Erro interno ao extrair texto do arquivo.',
      })
    }
  },
  $apis.requireAuth(),
)
