migrate(
  (app) => {
    const convCol = app.findCollectionByNameOrId('chat_conversations')
    const msgCol = app.findCollectionByNameOrId('chat_messages')

    // Find users
    let ricardo, ana, bruno, carla, mariana, gabriel, fernando, juliana, patricia, lucas
    try {
      ricardo = app.findFirstRecordByData('users', 'email', 'infolegis.coaching@gmail.com')
    } catch (_) {}
    try {
      ana = app.findFirstRecordByData('users', 'email', 'ana.marketing@example.com')
    } catch (_) {}
    try {
      bruno = app.findFirstRecordByData('users', 'email', 'bruno.marketing@example.com')
    } catch (_) {}
    try {
      carla = app.findFirstRecordByData('users', 'email', 'carla.ti@example.com')
    } catch (_) {}
    try {
      mariana = app.findFirstRecordByData('users', 'email', 'mariana.fiscal@example.com')
    } catch (_) {}
    try {
      gabriel = app.findFirstRecordByData('users', 'email', 'gabriel.fiscal@example.com')
    } catch (_) {}
    try {
      fernando = app.findFirstRecordByData('users', 'email', 'fernando.contabil@example.com')
    } catch (_) {}
    try {
      juliana = app.findFirstRecordByData('users', 'email', 'juliana.contabil@example.com')
    } catch (_) {}
    try {
      patricia = app.findFirstRecordByData('users', 'email', 'patricia.rh@example.com')
    } catch (_) {}
    try {
      lucas = app.findFirstRecordByData('users', 'email', 'lucas.rh@example.com')
    } catch (_) {}

    const now = new Date()

    // Helper to create channel
    const createChannel = (sector, title, description, initialMsg, senderUser) => {
      try {
        const conv = new Record(convCol)
        conv.set('type', 'channel')
        conv.set('title', title)
        conv.set('description', description)
        conv.set('sector', sector)
        conv.set('last_message_text', initialMsg)
        conv.set('last_message_time', now.toISOString())
        if (senderUser) {
          conv.set('last_message_sender', senderUser.id)
        }
        app.save(conv)

        if (senderUser && initialMsg) {
          const msg = new Record(msgCol)
          msg.set('conversation', conv.id)
          msg.set('sender', senderUser.id)
          msg.set('text', initialMsg)
          app.save(msg)
        }
        return conv
      } catch (err) {
        console.log('Error creating channel ' + title + ':', err)
      }
    }

    // Helper to create direct chat
    const createDirect = (user1, user2, messagesList) => {
      if (!user1 || !user2) return
      try {
        const conv = new Record(convCol)
        conv.set('type', 'direct')
        conv.set('participants', [user1.id, user2.id])
        conv.set('title', '')
        conv.set('sector', '')

        const lastMsg = messagesList[messagesList.length - 1]
        if (lastMsg) {
          conv.set('last_message_text', lastMsg.text)
          conv.set('last_message_time', now.toISOString())
          conv.set('last_message_sender', lastMsg.sender.id)
        }
        app.save(conv)

        for (const item of messagesList) {
          const msg = new Record(msgCol)
          msg.set('conversation', conv.id)
          msg.set('sender', item.sender.id)
          msg.set('text', item.text)
          app.save(msg)
        }
      } catch (err) {
        console.log('Error creating direct chat:', err)
      }
    }

    // 1. Sector Channels
    const mktChannel = createChannel(
      'Marketing',
      'Canal Marketing & Mídias',
      'Alinhamentos de campanhas, criativos e métricas de conversão do setor.',
      'Olá equipe de Marketing! Os criativos da nova campanha do Inflow foram atualizados.',
      ana,
    )
    if (mktChannel && bruno) {
      const msg2 = new Record(msgCol)
      msg2.set('conversation', mktChannel.id)
      msg2.set('sender', bruno.id)
      msg2.set(
        'text',
        'Excelente Ana! Já validei as métricas de conversão e estamos com ótimo alcance 🚀📈',
      )
      app.save(msg2)
    }

    const fiscalChannel = createChannel(
      'Fiscal',
      'Canal Fiscal & Tributário',
      'Acompanhamento de apurações mensais, fechamentos de SPED, DCTFWeb e emissões de guias.',
      'Atenção time: apuração do SPED Fiscal já está em andamento para o fechamento deste mês 📄',
      mariana,
    )
    if (fiscalChannel && gabriel) {
      const msg2 = new Record(msgCol)
      msg2.set('conversation', fiscalChannel.id)
      msg2.set('sender', gabriel.id)
      msg2.set('text', 'Conferi as notas de entrada e saída. Tudo conciliado até o momento! ✅')
      app.save(msg2)
    }

    const contabilChannel = createChannel(
      'Contábil',
      'Canal Contábil & Balanços',
      'Conciliações bancárias, balancetes mensais e fechamentos contábeis.',
      'Balancete preliminar gerado. Por favor, revisem os lançamentos de depreciação 📊',
      fernando,
    )
    if (contabilChannel && juliana) {
      const msg2 = new Record(msgCol)
      msg2.set('conversation', contabilChannel.id)
      msg2.set('sender', juliana.id)
      msg2.set('text', 'Feito! Lancei os ajustes de provisões também. Prontos para emissão.')
      app.save(msg2)
    }

    const rhChannel = createChannel(
      'RH',
      'Canal RH & Gestão de Pessoas',
      'Folha de pagamento, férias, eSocial e comunicados de benefícios e admissões.',
      'Folha de pagamento do mês fechada e transmitida ao eSocial com sucesso! 🎉',
      patricia,
    )
    if (rhChannel && lucas) {
      const msg2 = new Record(msgCol)
      msg2.set('conversation', rhChannel.id)
      msg2.set('sender', lucas.id)
      msg2.set('text', 'Espelhos de ponto assinados e holerites já liberados para a equipe.')
      app.save(msg2)
    }

    createChannel(
      'TI',
      'Canal TI & Infraestrutura',
      'Infraestrutura em nuvem, chamados técnicos, segurança e atualizações do sistema Inflow.',
      'Backups diários e sincronizações de tempo real operando em 100% de estabilidade 💻⚡',
      carla,
    )

    createChannel(
      'Gestão',
      'Canal Estratégico & Liderança',
      'Alinhamento com a diretoria, metas trimestrais e monitoramento dos indicadores de produtividade.',
      'Parabéns a todos os setores pelos prazos cumpridos esta semana! Reunião de resultados na sexta-feira.',
      ricardo,
    )

    // 2. Direct Conversations
    // Ana & Bruno (Marketing)
    if (ana && bruno) {
      createDirect(ana, bruno, [
        { sender: ana, text: 'Oi Bruno, você conseguiu revisar os banners do lançamento?' },
        {
          sender: bruno,
          text: 'Oi Ana! Sim, ficaram ótimos. Só ajustei o contraste da CTA principal 🎨',
        },
        { sender: ana, text: 'Perfeito, vou subir para a fila de publicação agora mesmo!' },
      ])
    }

    // Ricardo (Gestor) & Ana (Marketing)
    if (ricardo && ana) {
      createDirect(ricardo, ana, [
        { sender: ricardo, text: 'Ana, bom dia! Como estão os números da campanha institucional?' },
        {
          sender: ana,
          text: 'Bom dia Ricardo! Superamos a meta de leads em 18% nesta primeira quinzena 🚀',
        },
        { sender: ricardo, text: 'Excelente trabalho da equipe de Marketing! Mantenham o foco.' },
      ])
    }

    // Mariana & Gabriel (Fiscal)
    if (mariana && gabriel) {
      createDirect(mariana, gabriel, [
        { sender: mariana, text: 'Gabriel, a DCTFWeb já foi gerada com a guia DARF consolidada?' },
        {
          sender: gabriel,
          text: 'Sim Mariana, tudo conferido e guia enviada para a contabilidade ✅',
        },
      ])
    }

    // Fernando & Juliana (Contábil)
    if (fernando && juliana) {
      createDirect(fernando, juliana, [
        {
          sender: fernando,
          text: 'Juliana, você pode validar a conciliação do extrato bancário principal?',
        },
        {
          sender: juliana,
          text: 'Claro Fernando! Conferindo agora mesmo, em 10 min te dou o feedback.',
        },
      ])
    }

    // Patrícia & Lucas (RH)
    if (patricia && lucas) {
      createDirect(patricia, lucas, [
        {
          sender: patricia,
          text: 'Lucas, os novos colaboradores do TI já receberam o kit de boas-vindas?',
        },
        {
          sender: lucas,
          text: 'Sim Patrícia, acessos configurados e integração agendada para as 14h! 👋',
        },
      ])
    }

    // Ricardo & Carla (TI)
    if (ricardo && carla) {
      createDirect(ricardo, carla, [
        { sender: ricardo, text: 'Carla, como está a performance das rotinas no banco de dados?' },
        {
          sender: carla,
          text: 'Tudo rodando abaixo de 80ms de latência média, Ricardo. Sistema 100% estável ⚡',
        },
      ])
    }
  },
  (app) => {
    try {
      const msgs = app.findCollectionByNameOrId('chat_messages')
      app.truncateCollection(msgs)
    } catch (_) {}

    try {
      const convs = app.findCollectionByNameOrId('chat_conversations')
      app.truncateCollection(convs)
    } catch (_) {}
  },
)
