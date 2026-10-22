// ============================================================
// AGENT CHAT (INFLOW) — cérebro Groq (grátis) + fallback Ollama VPS
// POST /backend/v1/agent-chat {message, conversation_id?}
// Mantém o CONTRATO com o frontend: SSE com eventos chunk/citations/done
// + header X-Conversation-Id. Histórico persistido em agent_messages.
// ============================================================

routerAdd('POST', '/backend/v1/agent-chat', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const message = String(body.message || '').trim()
    if (!message) return e.badRequestError('A mensagem é obrigatória.')

    // usuário autenticado (fallback seguro pro admin)
    let authUser = e.auth
    let userId = e.auth && e.auth.id
    if (!userId) {
      try {
        authUser = $app.findAuthRecordByEmail('_pb_users_auth_', 'infolegis.coaching@gmail.com')
        userId = authUser.id
      } catch (_) {
        const users = $app.findRecordsByFilter('_pb_users_auth_', '', '-created', 1, 0)
        if (users && users.length > 0) {
          authUser = users[0]
          userId = users[0].id
        }
      }
    }
    if (!userId) return e.unauthorizedError('Usuário não autenticado.')

    // contexto do usuário logado (igual antes)
    let userContextPrompt = ''
    if (authUser) {
      const uName = authUser.getString('name') || 'Operador'
      const uRole = authUser.getString('role') || 'colaborador'
      const uSector = authUser.getString('sector') || 'Geral'
      userContextPrompt =
        '[Contexto do usuário autenticado: Nome "' +
        uName +
        '", Cargo "' +
        uRole +
        '", Setor "' +
        uSector +
        '". ' +
        'Responda em português do Brasil, fluido, sem asteriscos, sem IDs internos.]\n\n'
    }

    const msgCol = $app.findCollectionByNameOrId('agent_messages')
    let conversationId = String(body.conversation_id || '')
    if (!conversationId) {
      const conv = new Record(msgCol)
      conv.set('user', userId)
      conv.set('role', 'system')
      conv.set(
        'conversation_id',
        'conv_' + new Date().getTime() + '_' + Math.floor(Math.random() * 100000),
      )
      conv.set('content', 'Nova conversa: ' + message.substring(0, 60))
      $app.save(conv)
      conversationId = conv.getString('conversation_id')
    }

    const history = $app.findRecordsByFilter(
      'agent_messages',
      'conversation_id = "' + conversationId + '" && role != "system"',
      'created',
      30,
      0,
    )

    // Contexto enriquecido com consultas reais ao banco do Inflow (agente secretaria / iris)
    let dbContextPrompt = ''
    try {
      let getContextFn = null

      // 1. Tentar require(`${__hooks}/inflow_ai_context.js`)
      if (typeof require === 'function') {
        try {
          const hooksPath =
            typeof __hooks !== 'undefined'
              ? `${__hooks}/inflow_ai_context.js`
              : './inflow_ai_context.js'
          const ctxMod = require(hooksPath)
          if (ctxMod && typeof ctxMod.buildInflowDatabaseContext === 'function') {
            getContextFn = ctxMod.buildInflowDatabaseContext
          } else if (typeof ctxMod === 'function') {
            getContextFn = ctxMod
          }
        } catch (reqErr) {
          console.log('[agent_chat] require inflow_ai_context falhou:', reqErr.message)
        }
      }

      if (typeof getContextFn === 'function') {
        dbContextPrompt = getContextFn(message, {
          currentUser: authUser,
          sector: authUser ? authUser.getString('sector') : '',
          agent: 'secretaria',
        })
      } else {
        // Fallback executado 100% inline dentro do callback
        dbContextPrompt = (function buildContextInline(userMessage, opts) {
          try {
            const isExternal = Boolean(opts.external)
            const currentUser = opts.currentUser || null
            const currentUserId = currentUser ? currentUser.id : ''
            const currentUserSector = currentUser
              ? currentUser.getString('sector') || ''
              : opts.sector || ''
            const currentUserName = currentUser ? currentUser.getString('name') || '' : ''

            const msg = String(userMessage || '').trim()
            if (!msg) return ''

            console.log(`[inflow_ai_context] Contexto solicitado para: "${msg.substring(0, 100)}"`)

            let norm = String(msg)
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .trim()
              .replace(/\binfo\s*legis\b/g, 'infolegis')
              .replace(/\binfologis\b/g, 'infolegis')
              .replace(/\binfo\s*logis\b/g, 'infolegis')
              .replace(/\binfoleges\b/g, 'infolegis')
              .replace(/\binfologes\b/g, 'infolegis')

            const contextSections = []
            const queriesLogged = []
            const userCache = {}
            if (currentUser && currentUserId) {
              userCache[currentUserId] = currentUserName || 'Você'
            }

            if (isExternal) {
              const senderPhone = String(
                opts.senderPhone || opts.contactNumber || opts.fromNumber || '',
              ).trim()
              const instanceInfo = String(opts.instanceName || opts.targetNumberId || '').trim()
              console.log(
                `[MODO EXTERNO — ACESSO AO BANCO BLOQUEADO] Remetente: "${senderPhone || 'desconhecido'}" | Instância: "${instanceInfo || 'padrao'}" | Zero consultas ao banco de dados realizadas.`,
              )
              return ''
            }

            // 0. AVISO FINANCEIRO
            const isFinancialQuery =
              norm.includes('financeir') ||
              norm.includes('devedor') ||
              norm.includes('inadimplen') ||
              norm.includes('contas a pagar') ||
              norm.includes('contas a receber') ||
              norm.includes('saldo bancari') ||
              norm.includes('extrato') ||
              norm.includes('honorario cobrado') ||
              norm.includes('cobranca de cliente')

            if (isFinancialQuery) {
              contextSections.push(
                '[AVISO DO SISTEMA INFLOW - DADOS FINANCEIROS]\n' +
                  'O Inflow NÃO gerencia dados financeiros nem contas a pagar/receber/devedores. ' +
                  'Esses dados pertencem ao Sistema Financeiro (módulo financeiro externo da Infolegis). ' +
                  'Portanto, informe com clareza ao usuário que esses dados estão no sistema Financeiro e não no Inflow, ' +
                  'sem inventar valores ou devedores.',
              )
            }

            // 1. DETECÇÃO DE NOMES
            const nameCandidates = []
            const patterns = [
              /(?:quem\s+(?:e|eh)\s+(?:o|a|os|as)?\s*)([a-z0-9à-ú\s]{2,40})/gi,
              /(?:sobre\s+(?:o|a|os|as)?\s*)([a-z0-9à-ú\s]{2,40})/gi,
              /(?:contato\s+(?:de|do|da|dos|das)?\s*)([a-z0-9à-ú\s]{2,40})/gi,
              /(?:falar\s+com\s+)([a-z0-9à-ú\s]{2,40})/gi,
              /(?:cliente\s+)([a-z0-9à-ú\s]{2,40})/gi,
              /(?:lead\s+)([a-z0-9à-ú\s]{2,40})/gi,
              /(?:conversa\s+com\s+)([a-z0-9à-ú\s]{2,40})/gi,
            ]
            for (let pi = 0; pi < patterns.length; pi++) {
              const match = patterns[pi].exec(msg)
              if (match && match[1]) {
                const candidate = match[1].replace(/[?!.,;:]/g, '').trim()
                const words = candidate.split(/\s+/).filter(Boolean)
                if (words.length > 0) {
                  const candidateName = words.slice(0, 3).join(' ')
                  if (candidateName.length >= 3 && !nameCandidates.includes(candidateName)) {
                    nameCandidates.push(candidateName)
                  }
                }
              }
            }
            const capitalWords = msg.match(/\b[A-ZÀ-Ú][a-zà-ú]{2,}\b/g) || []
            const stopWords = [
              'ola',
              'bom',
              'dia',
              'boa',
              'tarde',
              'noite',
              'quem',
              'qual',
              'quais',
              'onde',
              'como',
              'quando',
              'porque',
              'por',
              'que',
              'sim',
              'nao',
              'voce',
              'iris',
              'inflow',
              'infolegis',
              'secretaria',
              'tarefas',
              'hoje',
              'amanha',
              'ontem',
              'agenda',
              'mes',
              'sistema',
              'favor',
              'obrigado',
              'obrigada',
              'tem',
              'tenho',
              'temos',
              'estou',
              'esta',
              'queria',
              'gostaria',
              'preciso',
              'ajuda',
              'tudo',
              'bem',
              'ver',
              'listar',
              'buscar',
            ]
            for (let ci = 0; ci < capitalWords.length; ci++) {
              const word = capitalWords[ci].trim()
              const wNorm = word
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
              if (
                !stopWords.includes(wNorm) &&
                word.length >= 3 &&
                !nameCandidates.includes(word)
              ) {
                nameCandidates.push(word)
              }
            }

            for (let ni = 0; ni < nameCandidates.length; ni++) {
              const cleanName = String(nameCandidates[ni]).replace(/["\\]/g, '').trim()
              if (!cleanName || cleanName.length < 3) continue

              try {
                const uFilter = `name ~ "${cleanName}" || email ~ "${cleanName}"`
                const foundUsers = $app.findRecordsByFilter(
                  '_pb_users_auth_',
                  uFilter,
                  '-created',
                  5,
                  0,
                )
                queriesLogged.push({
                  collection: 'users',
                  filter: uFilter,
                  count: foundUsers.length,
                })
                if (foundUsers && foundUsers.length > 0) {
                  const userLines = []
                  for (let u = 0; u < foundUsers.length; u++) {
                    const rec = foundUsers[u]
                    const uName = rec.getString('name') || 'Sem nome'
                    const uRole = rec.getString('role') || 'colaborador'
                    const uSec = rec.getString('sector') || 'Geral'
                    const uEmail = rec.getString('email') || ''
                    userCache[rec.id] = uName
                    userLines.push(
                      `- Nome: ${uName} | Cargo/Perfil: ${uRole} | Setor: ${uSec}${uEmail ? ' | E-mail: ' + uEmail : ''}`,
                    )
                  }
                  contextSections.push(
                    `[EQUIPE INFOLEGIS / USUÁRIOS ENCONTRADOS PARA "${cleanName}"]\n` +
                      userLines.join('\n'),
                  )
                }
              } catch (_) {}

              try {
                const cFilter = `name ~ "${cleanName}" || contact_name ~ "${cleanName}"`
                const foundClients = $app.findRecordsByFilter('clients', cFilter, '-created', 5, 0)
                queriesLogged.push({
                  collection: 'clients',
                  filter: cFilter,
                  count: foundClients.length,
                })
                if (foundClients && foundClients.length > 0) {
                  const clientLines = []
                  for (let c = 0; c < foundClients.length; c++) {
                    const rec = foundClients[c]
                    const cName = rec.getString('name') || 'Cliente'
                    const cContact = rec.getString('contact_name') || ''
                    const cPhone = rec.getString('phone') || ''
                    const cStatus = rec.getString('status') || 'prospect'
                    const cSector = rec.getString('sector') || 'Geral'
                    clientLines.push(
                      `- Cliente: ${cName}${cContact ? ' (Contato: ' + cContact + ')' : ''} | Status: ${cStatus} | Setor: ${cSector}${cPhone ? ' | Tel: ' + cPhone : ''}`,
                    )
                  }
                  contextSections.push(
                    `[CLIENTES DO INFLOW ENCONTRADOS PARA "${cleanName}"]\n` +
                      clientLines.join('\n'),
                  )
                }
              } catch (_) {}

              try {
                const lFilter = `name ~ "${cleanName}" || company ~ "${cleanName}" || contact ~ "${cleanName}"`
                const foundLeads = $app.findRecordsByFilter('leads', lFilter, '-created', 5, 0)
                queriesLogged.push({
                  collection: 'leads',
                  filter: lFilter,
                  count: foundLeads.length,
                })
                if (foundLeads && foundLeads.length > 0) {
                  const leadLines = []
                  for (let l = 0; l < foundLeads.length; l++) {
                    const rec = foundLeads[l]
                    const lName = rec.getString('name') || 'Lead'
                    const lStage = rec.getString('stage') || 'Novo Lead'
                    const lStatus = rec.getString('status') || 'Novo'
                    const lSector = rec.getString('sector') || 'Geral'
                    leadLines.push(
                      `- Lead: ${lName} | Etapa: ${lStage} | Status: ${lStatus} | Setor: ${lSector}`,
                    )
                  }
                  contextSections.push(
                    `[LEADS DO CRM ENCONTRADOS PARA "${cleanName}"]\n` + leadLines.join('\n'),
                  )
                }
              } catch (_) {}
            }

            // 2. TAREFAS / KANBAN
            const isTaskQuery =
              norm.includes('tarefa') ||
              norm.includes('prazo') ||
              norm.includes('o que tenho') ||
              norm.includes('tenho hoje') ||
              norm.includes('minhas atividades') ||
              norm.includes('minha lista') ||
              norm.includes('atrasad') ||
              norm.includes('a fazer') ||
              norm.includes('em andamento') ||
              norm.includes('concluid') ||
              norm.includes('kanban')

            if (isTaskQuery) {
              try {
                let taskFilter = 'status != "Concluído"'
                if (
                  (norm.includes('minha') ||
                    norm.includes('tenho') ||
                    norm.includes('para mim') ||
                    norm.includes('meu')) &&
                  currentUserId
                ) {
                  taskFilter = `assignee = "${currentUserId}" && status != "Concluído"`
                } else if (
                  currentUserSector &&
                  !norm.includes('todas') &&
                  !norm.includes('sistema')
                ) {
                  taskFilter = `(sector = "${currentUserSector.replace(/["\\]/g, '')}" || status = "Disponível") && status != "Concluído"`
                }
                if (norm.includes('concluid')) {
                  taskFilter = currentUserId
                    ? `assignee = "${currentUserId}" && status = "Concluído"`
                    : 'status = "Concluído"'
                }
                const foundTasks = $app.findRecordsByFilter(
                  'tasks',
                  taskFilter,
                  'deadline,-created',
                  10,
                  0,
                )
                queriesLogged.push({
                  collection: 'tasks',
                  filter: taskFilter,
                  count: foundTasks.length,
                })
                if (foundTasks && foundTasks.length > 0) {
                  const taskLines = []
                  for (let t = 0; t < foundTasks.length; t++) {
                    const rec = foundTasks[t]
                    const title = rec.getString('title') || 'Sem título'
                    const status = rec.getString('status') || 'A Fazer'
                    const sector = rec.getString('sector') || 'Geral'
                    const deadline = rec.getString('deadline')
                      ? rec.getString('deadline').substring(0, 10)
                      : 'Sem prazo'
                    const assigneeId = rec.getString('assignee') || ''
                    let assigneeName = userCache[assigneeId] || 'Operador'
                    if (!userCache[assigneeId] && assigneeId) {
                      try {
                        const u = $app.findRecordById('_pb_users_auth_', assigneeId)
                        if (u) {
                          assigneeName = u.getString('name') || u.getString('email') || 'Operador'
                          userCache[assigneeId] = assigneeName
                        }
                      } catch (_) {}
                    }
                    taskLines.push(
                      `- [${status}] "${title}" | Prazo: ${deadline} | Responsável: ${assigneeName} | Setor: ${sector}`,
                    )
                  }
                  contextSections.push(`[TAREFAS REAIS NO INFLOW]\n` + taskLines.join('\n'))
                } else {
                  contextSections.push(
                    `[TAREFAS NO INFLOW]\nNenhuma tarefa pendente encontrada para o filtro atual.`,
                  )
                }
              } catch (_) {}
            }

            // 3. AGENDA / COMPROMISSOS
            const isAppointmentQuery =
              norm.includes('agenda') ||
              norm.includes('compromisso') ||
              norm.includes('reuniao') ||
              norm.includes('reunioes') ||
              norm.includes('lembrete') ||
              norm.includes('agendad')

            if (isAppointmentQuery) {
              try {
                let appFilter = 'status != "Finalizado"'
                if (
                  (norm.includes('minha') || norm.includes('tenho') || norm.includes('meu')) &&
                  currentUserId
                ) {
                  appFilter = `assignee = "${currentUserId}" && status != "Finalizado"`
                }
                const foundApps = $app.findRecordsByFilter(
                  'appointments',
                  appFilter,
                  'date,time',
                  8,
                  0,
                )
                queriesLogged.push({
                  collection: 'appointments',
                  filter: appFilter,
                  count: foundApps.length,
                })
                if (foundApps && foundApps.length > 0) {
                  const appLines = []
                  for (let a = 0; a < foundApps.length; a++) {
                    const rec = foundApps[a]
                    const title = rec.getString('title') || 'Compromisso'
                    const d = rec.getString('date')
                      ? rec.getString('date').substring(0, 10)
                      : 'Data não definida'
                    const tm = rec.getString('time') || ''
                    const urg = rec.getString('urgency') || 'Pouco Urgente'
                    const itemType = rec.getString('item_type') || 'compromisso'
                    const st = rec.getString('status') || 'Pendente'
                    appLines.push(
                      `- [${itemType.toUpperCase()}] "${title}" | Data/Hora: ${d} ${tm} | Urgência: ${urg} | Status: ${st}`,
                    )
                  }
                  contextSections.push(`[AGENDA E COMPROMISSOS NO INFLOW]\n` + appLines.join('\n'))
                } else {
                  contextSections.push(
                    `[AGENDA NO INFLOW]\nNenhum compromisso pendente encontrado no momento.`,
                  )
                }
              } catch (_) {}
            }

            // 4. CHECKLISTS E ROTINAS
            const isChecklistQuery =
              norm.includes('checklist') ||
              norm.includes('rotina') ||
              norm.includes('rotinas') ||
              norm.includes('itens do mes')

            if (isChecklistQuery) {
              try {
                let chkFilter = currentUserSector
                  ? `sector = "${currentUserSector.replace(/["\\]/g, '')}"`
                  : ''
                const foundItems = $app.findRecordsByFilter(
                  'checklist_items',
                  chkFilter,
                  '-year_month,order',
                  8,
                  0,
                )
                queriesLogged.push({
                  collection: 'checklist_items',
                  filter: chkFilter,
                  count: foundItems.length,
                })
                if (foundItems && foundItems.length > 0) {
                  const chkLines = []
                  for (let k = 0; k < foundItems.length; k++) {
                    const rec = foundItems[k]
                    const title = rec.getString('title') || 'Rotina'
                    const ym = rec.getString('year_month') || ''
                    const sec = rec.getString('sector') || 'Geral'
                    const completed = rec.getBool('completed') ? 'Concluído' : 'Pendente'
                    chkLines.push(`- [${completed}] "${title}" (${ym}) | Setor: ${sec}`)
                  }
                  contextSections.push(
                    `[CHECKLISTS E ROTINAS MENSAIS DO INFLOW]\n` + chkLines.join('\n'),
                  )
                }
              } catch (_) {}
            }

            // 5. VENDAS / DEALS
            const isDealQuery =
              norm.includes('negocio') ||
              norm.includes('negocios') ||
              norm.includes('proposta') ||
              norm.includes('funil') ||
              (norm.includes('venda') && !norm.includes('script'))

            if (isDealQuery) {
              try {
                const foundDeals = $app.findRecordsByFilter('comercial_deals', '', '-created', 6, 0)
                queriesLogged.push({
                  collection: 'comercial_deals',
                  filter: '',
                  count: foundDeals.length,
                })
                if (foundDeals && foundDeals.length > 0) {
                  const dealLines = []
                  for (let d = 0; d < foundDeals.length; d++) {
                    const rec = foundDeals[d]
                    const title = rec.getString('title') || 'Oportunidade'
                    const cust = rec.getString('customer_name') || ''
                    const stage = rec.getString('stage') || 'Prospecção'
                    const val = rec.getInt('value') || 0
                    dealLines.push(
                      `- "${title}" | Cliente: ${cust} | Etapa: ${stage} | Valor: R$ ${val}`,
                    )
                  }
                  contextSections.push(
                    `[OPORTUNIDADES E VENDAS NO INFLOW]\n` + dealLines.join('\n'),
                  )
                }
              } catch (_) {}
            }

            // 6. BASE INSTITUCIONAL INFOLEGIS (infolegis_knowledge)
            const requestedAgent = opts.agent || 'secretaria'
            const agentFilterPart =
              requestedAgent === 'iris'
                ? '(agent = "iris" || agent = "ambas" || agent = "")'
                : requestedAgent === 'secretaria'
                  ? '(agent = "secretaria" || agent = "ambas" || agent = "")'
                  : '1=1'

            const isInstitutionalQuery =
              norm.includes('empresa') ||
              norm.includes('infolegis') ||
              norm.includes('curso') ||
              norm.includes('cursos') ||
              norm.includes('servico') ||
              norm.includes('servicos') ||
              norm.includes('endereco') ||
              norm.includes('onde fica') ||
              norm.includes('localiza') ||
              norm.includes('onde esta') ||
              norm.includes('onde voces estao') ||
              norm.includes('contato') ||
              norm.includes('telefone') ||
              norm.includes('whats') ||
              norm.includes('email') ||
              norm.includes('e-mail') ||
              norm.includes('treinamento') ||
              norm.includes('capacitac') ||
              norm.includes('preco') ||
              norm.includes('valor') ||
              norm.includes('script') ||
              norm.includes('faq') ||
              norm.includes('politica') ||
              norm.includes('regras') ||
              norm.includes('atendimento') ||
              norm.includes('quem sao voces') ||
              norm.includes('quem e voces') ||
              norm.includes('quem e a infolegis') ||
              norm.includes('o que voces fazem')

            try {
              const kFilter = `is_active = true && ${agentFilterPart}`
              const foundKnow = $app.findRecordsByFilter(
                'infolegis_knowledge',
                kFilter,
                'order,created',
                isInstitutionalQuery ? 25 : 12,
                0,
              )
              queriesLogged.push({
                collection: 'infolegis_knowledge',
                filter: kFilter,
                count: foundKnow.length,
              })

              if (foundKnow && foundKnow.length > 0) {
                const queryStopWords = [
                  'onde',
                  'fica',
                  'qual',
                  'quais',
                  'como',
                  'quem',
                  'voce',
                  'voces',
                  'esta',
                  'estao',
                  'para',
                  'com',
                  'por',
                  'que',
                  'dos',
                  'das',
                  'uma',
                  'uns',
                  'umas',
                ]
                const rawWords = norm.split(/\s+/).filter((w) => w.length >= 3)
                const words = rawWords.filter((w) => !queryStopWords.includes(w))
                const effectiveWords = words.length > 0 ? words : rawWords

                const scored = []
                for (let k = 0; k < foundKnow.length; k++) {
                  const rec = foundKnow[k]
                  const cat = rec.getString('category') || ''
                  const title = rec.getString('title') || ''
                  const content = rec.getString('content') || ''
                  const fullText = (title + ' ' + content + ' ' + cat)
                    .toLowerCase()
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                  let score = 0

                  if (
                    (norm.includes('onde fica') ||
                      norm.includes('endereco') ||
                      norm.includes('localiza')) &&
                    (cat.includes('endereco') ||
                      cat.includes('contato') ||
                      title.toLowerCase().includes('endereço') ||
                      title.toLowerCase().includes('contato'))
                  ) {
                    score += 20
                  }
                  if (
                    (norm.includes('telefone') ||
                      norm.includes('contato') ||
                      norm.includes('email') ||
                      norm.includes('e-mail')) &&
                    (cat.includes('contato') ||
                      title.toLowerCase().includes('contato') ||
                      content.toLowerCase().includes('telefone'))
                  ) {
                    score += 20
                  }
                  if (
                    (norm.includes('curso') ||
                      norm.includes('cursos') ||
                      norm.includes('capacitac')) &&
                    (cat.includes('curso') || title.toLowerCase().includes('curso'))
                  ) {
                    score += 15
                  }
                  if (
                    (norm.includes('servico') || norm.includes('servicos')) &&
                    (cat.includes('servico') || title.toLowerCase().includes('serviço'))
                  ) {
                    score += 15
                  }
                  if (
                    (norm.includes('infolegis') ||
                      norm.includes('empresa') ||
                      norm.includes('o que')) &&
                    (title.toLowerCase().includes('o que a infolegis faz') ||
                      cat.includes('sobre_empresa'))
                  ) {
                    score += 10
                  }

                  const normTitle = title
                    .toLowerCase()
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                  for (let w = 0; w < effectiveWords.length; w++) {
                    const word = effectiveWords[w]
                    if (normTitle.includes(word)) score += 3
                    else if (fullText.includes(word)) score += 1
                  }

                  scored.push({
                    rec,
                    cat,
                    title,
                    content,
                    score,
                    order: rec.getInt('order') || 999,
                  })
                }

                scored.sort((a, b) => {
                  if (b.score !== a.score) return b.score - a.score
                  return a.order - b.order
                })

                const kLines = []
                const takeCount = Math.min(scored.length, isInstitutionalQuery ? 12 : 5)
                for (let k = 0; k < takeCount; k++) {
                  const item = scored[k]
                  let formattedContent = item.content
                  if (!isInstitutionalQuery && item.content.length > 500) {
                    formattedContent = item.content.substring(0, 500) + '...'
                  }
                  kLines.push(`- [${item.cat.toUpperCase()}] ${item.title}: ${formattedContent}`)
                }

                if (kLines.length > 0) {
                  contextSections.push(
                    `[BASE DE CONHECIMENTO OFICIAL DA INFOLEGIS]\n` + kLines.join('\n'),
                  )
                }
              }
            } catch (kErr) {
              console.log(
                `[inflow_ai_context] FALHA ao consultar infolegis_knowledge: ${kErr.message}`,
              )
            }

            if (queriesLogged.length > 0) {
              const summaryLog = queriesLogged
                .map((q) => `${q.collection}(${q.filter || 'all'} => ${q.count})`)
                .join(', ')
              console.log(
                `[inflow_ai_context] Consultas realizadas para "${msg.substring(0, 40)}": ${summaryLog}`,
              )
            }

            if (contextSections.length === 0) return ''

            return (
              '--- DADOS REAIS CONSULTADOS NO BANCO DO INFLOW ---\n' +
              contextSections.join('\n\n') +
              '\n--- FIM DOS DADOS REAIS DO INFLOW ---\n\n' +
              'INSTRUÇÃO AO ASSISTENTE: Utilize os dados reais acima para fundamentar sua resposta com exatidão. ' +
              'Nunca invente dados inexistentes. Se a informação não constar nos dados acima e for um dado do sistema, diga que não encontrou no Inflow. ' +
              'Se o usuário perguntou sobre dados financeiros (devedores, contas), informe educadamente que estão no sistema Financeiro e não no Inflow. ' +
              'Mantenha a resposta em português fluido, sem asteriscos, sem exibir IDs internos do banco.\n\n'
            )
          } catch (globalErr) {
            console.log(
              '[inflow_ai_context] Falha global silenciosa ao montar contexto:',
              globalErr.message,
            )
            return ''
          }
        })(message, {
          currentUser: authUser,
          sector: authUser ? authUser.getString('sector') : '',
          agent: 'secretaria',
        })
      }

      console.log(
        `[agent_chat] Tamanho do dbContextPrompt gerado: ${dbContextPrompt ? dbContextPrompt.length : 0} caracteres para pergunta: "${message.substring(0, 50)}"`,
      )
    } catch (ctxErr) {
      console.log('[agent_chat] Erro ao obter contexto do banco:', ctxErr.message)
    }

    const SYSTEM_PROMPT =
      'Você é a Íris, assistente executiva da Infolegis e atendente oficial da plataforma Inflow. ' +
      'ENQUADRAMENTO INSTITUCIONAL OBRIGATÓRIO: O Inflow É a plataforma interna de gestão e operação da Infolegis. A Infolegis é a instituição e empresa detentora da plataforma. Você NUNCA deve dizer que a Infolegis "não faz parte da plataforma Inflow" ou que são sistemas não relacionados. ' +
      'Perguntas institucionais (sobre a Infolegis, endereço, sede, contato, telefone, e-mail, cursos, capacitações, serviços) DEVEM ser respondidas SEMPRE pelas informações contidas em [BASE DE CONHECIMENTO OFICIAL DA INFOLEGIS] no contexto real abaixo. ' +
      'Público: gestores, colaboradores e equipe. Tom: profissional, cordial, ágil, prestativo e humano. ' +
      'REGRA ABSOLUTA DE FORMATAÇÃO: NUNCA use asteriscos (nem ** nem *) e nunca use markdown — texto puro, parágrafos bem pontuados e listas com traços simples (- item). ' +
      'NUNCA mostre IDs ou códigos internos do sistema. ' +
      'REGRA DE DADOS REAIS: Utilize com precisão os dados consultados do banco do Inflow fornecidos no contexto. ' +
      'Se a pergunta envolver tarefas, clientes, leads ou registros operacionais do sistema e eles não estiverem presentes no contexto, diga claramente que não encontrou no Inflow e sugira o próximo passo — NUNCA invente tarefas, prazos, pessoas ou valores. ' +
      'Se a pergunta for sobre dados financeiros (devedores, contas a pagar/receber, cobranças), informe com clareza que esses dados pertencem ao sistema Financeiro e não ao Inflow. ' +
      'Se pedirem para criar ou agendar algo, registre a solicitação e oriente o passo a passo no sistema.'

    const messages = [{ role: 'system', content: SYSTEM_PROMPT }]
    if (userContextPrompt) messages.push({ role: 'system', content: userContextPrompt })
    if (dbContextPrompt) messages.push({ role: 'system', content: dbContextPrompt })
    for (let i = 0; i < history.length; i++) {
      messages.push({
        role: history[i].getString('role'),
        content: history[i].getString('content'),
      })
    }
    messages.push({ role: 'user', content: message })

    // ---------- cérebro: Gemini → Groq → Nemotron → Cloudflare → Ollama VPS ----------
    const GEMINI_KEY = $secrets.get('GEMINI_API_KEY') || $os.getenv('GEMINI_API_KEY') || ''
    const GEMINI_URL =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent'
    const GROQ_KEY = $secrets.get('GROQ_API_KEY') || $os.getenv('GROQ_API_KEY') || ''
    const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
    const NVIDIA_KEY = $secrets.get('NVIDIA_API_KEY') || $os.getenv('NVIDIA_API_KEY') || ''
    const CF_ACCOUNT = $secrets.get('CF_ACCOUNT_ID') || $os.getenv('CF_ACCOUNT_ID') || ''
    const CF_TOKEN = $secrets.get('CF_API_TOKEN') || $os.getenv('CF_API_TOKEN') || ''
    const OLLAMA_URL = ($os.getenv('OLLAMA_API_URL') || '').replace(/\/$/, '')
    let content = ''
    let engine = ''

    if (GEMINI_KEY) {
      try {
        const geminiContents = []
        for (let gi = 0; gi < messages.length; gi++) {
          geminiContents.push({
            role: messages[gi].role === 'assistant' ? 'model' : 'user',
            parts: [{ text: messages[gi].content }],
          })
        }
        const gres = $http.send({
          url: GEMINI_URL,
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-goog-api-key': GEMINI_KEY },
          body: JSON.stringify({
            contents: geminiContents,
            generationConfig: { maxOutputTokens: 900, temperature: 0.7 },
          }),
          timeout: 60,
        })
        const gj = gres.json || {}
        const gparts =
          (gj.candidates &&
            gj.candidates[0] &&
            gj.candidates[0].content &&
            gj.candidates[0].content.parts) ||
          []
        let gtext = ''
        for (let pi = 0; pi < gparts.length; pi++) {
          if (gparts[pi].text) gtext += gparts[pi].text
        }
        content = gtext.trim()
        if (content) engine = 'gemini'
      } catch (geminiErr) {
        console.log('[agent_chat] Gemini falhou, tentando Groq:', geminiErr.message)
      }
    }

    if (!content && GROQ_KEY) {
      try {
        const res = $http.send({
          url: GROQ_URL,
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + GROQ_KEY },
          body: JSON.stringify({
            model: 'openai/gpt-oss-20b',
            messages: messages,
            max_tokens: 900,
            reasoning_effort: 'low',
            temperature: 0.7,
          }),
          timeout: 60,
        })
        const rj = res.json || {}
        content = String(
          (rj.choices && rj.choices[0] && rj.choices[0].message && rj.choices[0].message.content) ||
            '',
        ).trim()
        if (content) engine = 'groq'
      } catch (gErr) {
        console.log('[agent_chat] Groq falhou, tentando NVIDIA:', gErr.message)
      }
    }

    if (!content && NVIDIA_KEY) {
      try {
        const nvRes = $http.send({
          url: 'https://integrate.api.nvidia.com/v1/chat/completions',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + NVIDIA_KEY },
          body: JSON.stringify({
            model: 'nvidia/nemotron-3-super-120b-a12b',
            messages: messages,
            max_tokens: 900,
            temperature: 0.7,
          }),
          timeout: 90,
        })
        const nvj = nvRes.json || {}
        const nvMsg = (nvj.choices && nvj.choices[0] && nvj.choices[0].message) || {}
        let nvText = String(nvMsg.content || '').trim()
        if (!nvText && nvMsg.reasoning_content) {
          nvText = String(nvMsg.reasoning_content).trim()
        }
        content = nvText
        if (content) engine = 'nemotron'
      } catch (nvErr) {
        console.log('[agent_chat] Nemotron falhou, tentando Cloudflare:', nvErr.message)
      }
    }

    if (!content && CF_ACCOUNT && CF_TOKEN) {
      try {
        const cfRes = $http.send({
          url:
            'https://api.cloudflare.com/client/v4/accounts/' +
            CF_ACCOUNT +
            '/ai/run/@cf/meta/llama-3.1-8b-instruct',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + CF_TOKEN },
          body: JSON.stringify({ messages: messages, max_tokens: 900 }),
          timeout: 60,
        })
        const cfj = cfRes.json || {}
        content = String(
          (cfj.result &&
            cfj.result.choices &&
            cfj.result.choices[0] &&
            cfj.result.choices[0].message &&
            cfj.result.choices[0].message.content) ||
            '',
        ).trim()
        if (content) engine = 'cloudflare'
      } catch (cfErr) {
        console.log('[agent_chat] Cloudflare falhou, tentando Ollama:', cfErr.message)
      }
    }

    if (!content && OLLAMA_URL) {
      try {
        const res2 = $http.send({
          url: OLLAMA_URL + '/api/chat',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'qwen2.5:14b', messages: messages, stream: false }),
          timeout: 120,
        })
        const rj2 = res2.json || {}
        content = String((rj2.message && rj2.message.content) || '').trim()
        if (content) engine = 'ollama'
      } catch (oErr) {
        console.log('[agent_chat] Ollama falhou:', oErr.message)
      }
    }

    if (!content) {
      return e.json(503, { error: 'Serviço de IA temporariamente indisponível.' })
    }

    // sanitização: sem asteriscos/markdown (regra da casa)
    content = content
      .replace(/\*\*/g, '')
      .replace(/\*(?!\s)/g, '')
      .replace(/^#{1,6}\s*/gm, '')

    // ---------- persistir ----------
    const um = new Record(msgCol)
    um.set('user', userId)
    um.set('conversation_id', conversationId)
    um.set('role', 'user')
    um.set('content', message)
    $app.save(um)

    const am = new Record(msgCol)
    am.set('user', userId)
    am.set('conversation_id', conversationId)
    am.set('role', 'assistant')
    am.set('content', content)
    am.set('engine', engine)
    $app.save(am)

    // ---------- SSE compatível com o frontend ----------
    const streamBlocks = []
    streamBlocks.push('event: chunk\ndata: ' + JSON.stringify({ content: content }) + '\n\n')
    streamBlocks.push(
      'event: done\ndata: ' +
        JSON.stringify({
          conversation_id: conversationId,
          message_id: 'groq_' + new Date().getTime(),
        }) +
        '\n\n',
    )
    let blockIdx = 0
    const customIter = {
      next: () => {
        if (blockIdx < streamBlocks.length) {
          const val = streamBlocks[blockIdx++]
          return { value: val, done: false }
        }
        return { done: true }
      },
    }
    e.response.header().set('Content-Type', 'text/event-stream')
    e.response.header().set('Cache-Control', 'no-cache')
    e.response.header().set('X-Conversation-Id', conversationId)
    $response.stream(e, customIter)
  } catch (err) {
    return e.json(500, { error: (err && err.message) || 'Erro interno no chat com o agente.' })
  }
})

// conversas do usuário (histórico)
routerAdd('GET', '/backend/v1/agent-conversations', (e) => {
  try {
    let userId = e.auth && e.auth.id
    if (!userId) {
      try {
        const adminUser = $app.findAuthRecordByEmail(
          '_pb_users_auth_',
          'infolegis.coaching@gmail.com',
        )
        userId = adminUser.id
      } catch (_) {
        const users = $app.findRecordsByFilter('_pb_users_auth_', '', '-created', 1, 0)
        if (users && users.length > 0) userId = users[0].id
      }
    }
    if (!userId) return e.unauthorizedError('Usuário não autenticado.')
    const limit = parseInt(String((e.requestInfo().query || {}).limit || '20'), 10) || 20
    const sys = $app.findRecordsByFilter(
      'agent_messages',
      'user = "' + userId + '" && role = "system"',
      '-created',
      limit,
      0,
    )
    const items = []
    for (let i = 0; i < sys.length; i++) {
      items.push({
        id: sys[i].getString('conversation_id'),
        title: sys[i].getString('content').replace('Nova conversa: ', ''),
        created: sys[i].getString('created'),
      })
    }
    return e.json(200, items)
  } catch (err) {
    return e.json(500, { error: (err && err.message) || 'Erro ao carregar conversas.' })
  }
})

// mensagens de uma conversa
routerAdd('GET', '/backend/v1/agent-conversations/{convId}/messages', (e) => {
  try {
    let userId = e.auth && e.auth.id
    if (!userId) {
      try {
        const adminUser = $app.findAuthRecordByEmail(
          '_pb_users_auth_',
          'infolegis.coaching@gmail.com',
        )
        userId = adminUser.id
      } catch (_) {}
    }
    if (!userId) return e.unauthorizedError('Usuário não autenticado.')
    const convId = e.request.pathValue('convId')
    const recs = $app.findRecordsByFilter(
      'agent_messages',
      'conversation_id = "' + convId + '" && role != "system"',
      'created',
      200,
      0,
    )
    const items = []
    for (let i = 0; i < recs.length; i++) {
      items.push({
        role: recs[i].getString('role'),
        content: recs[i].getString('content'),
        created: recs[i].getString('created'),
      })
    }
    return e.json(200, items)
  } catch (err) {
    return e.json(500, { error: (err && err.message) || 'Erro ao buscar mensagens.' })
  }
})
