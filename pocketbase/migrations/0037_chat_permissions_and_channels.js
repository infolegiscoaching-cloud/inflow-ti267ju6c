migrate(
  (app) => {
    // 1. Atualizar API rules de chat_conversations e chat_messages
    const convCol = app.findCollectionByNameOrId('chat_conversations')
    const msgCol = app.findCollectionByNameOrId('chat_messages')

    // Regras de visibilidade para chat_conversations:
    // - Usuário autenticado
    // - Gestor pode ver tudo (@request.auth.role = "gestor")
    // - Conversa geral pode ser vista por todos (sector = "Geral" || sector = "" || title ~ "Geral")
    // - Conversa em grupo do setor do usuário (type = "channel" && sector = @request.auth.sector)
    // - Conversa direta em que o usuário é participante (type = "direct" && participants ~ @request.auth.id)
    const convViewRule =
      '@request.auth.id != "" && (' +
      '@request.auth.role = "gestor" || ' +
      'sector = "Geral" || ' +
      'sector = "" || ' +
      '(type = "channel" && sector = @request.auth.sector) || ' +
      '(type = "direct" && participants ?= @request.auth.id)' +
      ')'

    convCol.listRule = convViewRule
    convCol.viewRule = convViewRule

    // Criação de conversas:
    // - Usuário autenticado pode criar conversa direta ou canal
    convCol.createRule = '@request.auth.id != ""'

    // Atualização de conversas (ex: atualizar last_message_text, last_message_time, ou dados do canal):
    // - Gestor pode atualizar qualquer conversa
    // - Em direct: se for participante
    // - Em channel: se for do setor ou canal Geral
    convCol.updateRule =
      '@request.auth.id != "" && (' +
      '@request.auth.role = "gestor" || ' +
      'sector = "Geral" || ' +
      'sector = "" || ' +
      '(type = "channel" && sector = @request.auth.sector) || ' +
      '(type = "direct" && participants ?= @request.auth.id)' +
      ')'

    // Exclusão de conversas:
    // - Apenas gestores podem excluir conversas ou canais
    convCol.deleteRule = '@request.auth.id != "" && @request.auth.role = "gestor"'

    app.save(convCol)

    // Regras de visibilidade para chat_messages:
    // - Usuário autenticado
    // - Gestor pode ver todas as mensagens
    // - Colaborador vê mensagens da conversa se tiver acesso à conversa:
    //   conversation.sector = "Geral" || conversation.sector = "" ||
    //   (conversation.type = "channel" && conversation.sector = @request.auth.sector) ||
    //   (conversation.type = "direct" && conversation.participants ?= @request.auth.id)
    const msgViewRule =
      '@request.auth.id != "" && (' +
      '@request.auth.role = "gestor" || ' +
      'conversation.sector = "Geral" || ' +
      'conversation.sector = "" || ' +
      '(conversation.type = "channel" && conversation.sector = @request.auth.sector) || ' +
      '(conversation.type = "direct" && conversation.participants ?= @request.auth.id)' +
      ')'

    msgCol.listRule = msgViewRule
    msgCol.viewRule = msgViewRule

    // Envio de mensagem:
    // - Usuário autenticado que seja o remetente (sender = @request.auth.id)
    // - Deve ter permissão para enviar naquela conversa:
    //   Gestor pode enviar em qualquer uma
    //   Colaborador pode enviar se a conversa for do setor dele, canal Geral, ou conversa direta que participa
    msgCol.createRule =
      '@request.auth.id != "" && sender = @request.auth.id && (' +
      '@request.auth.role = "gestor" || ' +
      'conversation.sector = "Geral" || ' +
      'conversation.sector = "" || ' +
      '(conversation.type = "channel" && conversation.sector = @request.auth.sector) || ' +
      '(conversation.type = "direct" && conversation.participants ?= @request.auth.id)' +
      ')'

    // Edição e exclusão de mensagens:
    // - Usuário autenticado pode editar/excluir sua própria mensagem ou gestor
    msgCol.updateRule =
      '@request.auth.id != "" && (sender = @request.auth.id || @request.auth.role = "gestor")'
    msgCol.deleteRule =
      '@request.auth.id != "" && (sender = @request.auth.id || @request.auth.role = "gestor")'

    app.save(msgCol)

    // 2. Garantir canais de comunicação padrão no banco:
    // - Conversa geral que inclui todos os setores
    // - Conversa em grupo para cada setor cadastrado
    const nowIso = new Date().toISOString()

    // 2.1 Canal Geral
    try {
      app.findFirstRecordByData('chat_conversations', 'sector', 'Geral')
    } catch (_) {
      const geralChannel = new Record(convCol)
      geralChannel.set('type', 'channel')
      geralChannel.set('title', 'Geral - Todos os Setores')
      geralChannel.set(
        'description',
        'Canal de comunicação global aberto para todos os setores e colaboradores do Inflow.',
      )
      geralChannel.set('sector', 'Geral')
      geralChannel.set(
        'last_message_text',
        'Canal geral criado para alinhamentos e comunicados de toda a equipe.',
      )
      geralChannel.set('last_message_time', nowIso)
      app.save(geralChannel)
    }

    // 2.2 Canais de setor para todos os setores existentes
    const allSectors = app.findRecordsByFilter('sectors', '1 = 1', 'name', 100, 0)
    for (const sec of allSectors) {
      const secName = sec.getString('name')
      if (!secName || secName.toLowerCase() === 'geral') continue

      let existing = null
      try {
        const found = app.findRecordsByFilter(
          'chat_conversations',
          `type = "channel" && sector = "${secName}"`,
          '-created',
          1,
          0,
        )
        if (found && found.length > 0) {
          existing = found[0]
        }
      } catch (_) {}

      if (!existing) {
        const secChannel = new Record(convCol)
        secChannel.set('type', 'channel')
        secChannel.set('title', `Setor ${secName}`)
        secChannel.set(
          'description',
          `Canal interno do setor ${secName} para alinhamentos, dúvidas e avisos da equipe.`,
        )
        secChannel.set('sector', secName)
        secChannel.set(
          'last_message_text',
          `Canal do setor ${secName} pronto para comunicação da equipe.`,
        )
        secChannel.set('last_message_time', nowIso)
        app.save(secChannel)
      }
    }
  },
  (app) => {
    try {
      const convCol = app.findCollectionByNameOrId('chat_conversations')
      convCol.listRule = ''
      convCol.viewRule = ''
      convCol.createRule = ''
      convCol.updateRule = ''
      convCol.deleteRule = ''
      app.save(convCol)

      const msgCol = app.findCollectionByNameOrId('chat_messages')
      msgCol.listRule = ''
      msgCol.viewRule = ''
      msgCol.createRule = ''
      msgCol.updateRule = ''
      msgCol.deleteRule = ''
      app.save(msgCol)
    } catch (_) {}
  },
)
