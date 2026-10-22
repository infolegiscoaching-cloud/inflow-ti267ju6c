// ============================================================
// INFLOW AI CONTEXT BUILDER (pb_hooks)
// Módulo de enriquecimento de contexto para o cérebro da Íris
// Consulta o banco do Inflow conforme intenções detectadas
// ============================================================

/**
 * Normaliza string removendo acentos e pontuações para análise de palavras-chave
 */
function normalizeText(text) {
  if (!text) return ''
  let normalized = String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

  // Normalização de grafias e variações do nome da empresa para 'infolegis'
  normalized = normalized
    .replace(/\binfo\s*legis\b/g, 'infolegis')
    .replace(/\binfologis\b/g, 'infolegis')
    .replace(/\binfo\s*logis\b/g, 'infolegis')
    .replace(/\binfoleges\b/g, 'infolegis')
    .replace(/\binfologes\b/g, 'infolegis')

  return normalized
}

/**
 * Extrai candidatos a nomes próprios ou termos de busca citados na pergunta
 */
function extractNameCandidates(rawText) {
  if (!rawText) return []
  const candidates = []
  const norm = normalizeText(rawText)

  // 1. Padrões comuns: "quem é a/o X", "sobre o/a X", "contato do/da X", "falar com X"
  const patterns = [
    /(?:quem\s+(?:e|eh)\s+(?:o|a|os|as)?\s*)([a-z0-9à-ú\s]{2,40})/gi,
    /(?:sobre\s+(?:o|a|os|as)?\s*)([a-z0-9à-ú\s]{2,40})/gi,
    /(?:contato\s+(?:de|do|da|dos|das)?\s*)([a-z0-9à-ú\s]{2,40})/gi,
    /(?:falar\s+com\s+)([a-z0-9à-ú\s]{2,40})/gi,
    /(?:cliente\s+)([a-z0-9à-ú\s]{2,40})/gi,
    /(?:lead\s+)([a-z0-9à-ú\s]{2,40})/gi,
    /(?:conversa\s+com\s+)([a-z0-9à-ú\s]{2,40})/gi,
  ]

  for (let i = 0; i < patterns.length; i++) {
    const match = patterns[i].exec(rawText)
    if (match && match[1]) {
      const candidate = match[1].replace(/[?!.,;:]/g, '').trim()
      // Pega primeiras 1-3 palavras
      const words = candidate.split(/\s+/).filter(Boolean)
      if (words.length > 0) {
        const candidateName = words.slice(0, 3).join(' ')
        if (candidateName.length >= 3 && !candidates.includes(candidateName)) {
          candidates.push(candidateName)
        }
      }
    }
  }

  // 2. Extrai palavras com inicial maiúscula no texto original (exclui inícios de frases comuns)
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

  const capitalWords = rawText.match(/\b[A-ZÀ-Ú][a-zà-ú]{2,}\b/g) || []
  for (let i = 0; i < capitalWords.length; i++) {
    const word = capitalWords[i].trim()
    const wNorm = normalizeText(word)
    if (!stopWords.includes(wNorm) && word.length >= 3 && !candidates.includes(word)) {
      candidates.push(word)
    }
  }

  // Se o texto for curto (ex: "Thalyta" ou "Cleiton"), adicione o próprio texto
  const cleanFull = rawText.replace(/[?!.,;:]/g, '').trim()
  if (cleanFull.length >= 3 && cleanFull.length <= 40 && !candidates.includes(cleanFull)) {
    const wNorm = normalizeText(cleanFull)
    if (!stopWords.includes(wNorm)) {
      candidates.push(cleanFull)
    }
  }

  return candidates
}

/**
 * Escapa strings para uso em filtros PocketBase
 */
function sanitizeFilterValue(val) {
  if (!val) return ''
  return String(val).replace(/["\\]/g, '').trim()
}

/**
 * Resolve o nome de um usuário a partir do ID
 */
function resolveUserName(userId, userCache) {
  if (!userId) return 'Não atribuído'
  if (userCache && userCache[userId]) return userCache[userId]
  try {
    const u = $app.findRecordById('_pb_users_auth_', userId)
    if (u) {
      const nm = u.getString('name') || u.getString('email') || 'Operador'
      if (userCache) userCache[userId] = nm
      return nm
    }
  } catch (_) {}
  return 'Operador'
}

/**
 * Constrói o contexto dinâmico do banco do Inflow para a Íris
 * @param {string} userMessage - Pergunta ou mensagem do usuário
 * @param {object} options - { currentUser, sector, maxRecords, external, senderPhone, senderName, targetNumberId }
 * @returns {string} Texto formatado para inserção no system prompt
 */
function buildInflowDatabaseContext(userMessage, options) {
  try {
    const opts = options || {}
    const isExternal = Boolean(opts.external)
    const currentUser = opts.currentUser || null
    const currentUserId = currentUser ? currentUser.id : ''
    const currentUserSector = currentUser
      ? currentUser.getString('sector') || ''
      : opts.sector || ''
    const currentUserName = currentUser ? currentUser.getString('name') || '' : ''

    const message = String(userMessage || '').trim()
    if (!message) return ''

    console.log(`[inflow_ai_context] Contexto solicitado para: "${message.substring(0, 100)}"`)

    const norm = normalizeText(message)
    const contextSections = []
    const queriesLogged = []

    const userCache = {}
    if (currentUser && currentUserId) {
      userCache[currentUserId] = currentUserName || 'Você'
    }

    // =============================================================
    // MODO EXTERNO (WHATSAPP / INSTAGRAM DE CONTATOS EXTERNOS)
    // REGRA PERMANENTE DO PRODUTO:
    // Nenhum número externo pode acessar o banco de dados.
    // Zero consultas ao banco (nem infolegis_knowledge, nem clients,
    // nem leads, nem histórico no banco).
    // A Íris externa responde 100% pelo prompt fixo + texto da conversa em andamento.
    // =============================================================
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

    // -------------------------------------------------------------
    // 0. VERIFICAÇÃO FINANCEIRA (SISTEMA FINANCEIRO EXTERNO)
    // Se a pergunta tratar de financeiro, contas a pagar/receber, devedores,
    // honorários de clientes, boletos no financeiro:
    // O Inflow NÃO possui controle financeiro nem cadastro de inadimplentes.
    // -------------------------------------------------------------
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

    // -------------------------------------------------------------
    // 1. DETECÇÃO DE PESSOAS / NOMES CITADOS
    // Busca em: users, clients, leads, whatsapp_conversations
    // -------------------------------------------------------------
    const nameCandidates = extractNameCandidates(message)
    if (nameCandidates.length > 0) {
      for (let i = 0; i < nameCandidates.length; i++) {
        const rawName = nameCandidates[i]
        const cleanName = sanitizeFilterValue(rawName)
        if (!cleanName || cleanName.length < 3) continue

        // 1.1 Busca em USERS (Equipe / Operadores)
        try {
          const filter = `name ~ "${cleanName}" || email ~ "${cleanName}"`
          const foundUsers = $app.findRecordsByFilter('_pb_users_auth_', filter, '-created', 5, 0)
          queriesLogged.push({ collection: 'users', filter: filter, count: foundUsers.length })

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
        } catch (uErr) {
          console.log('[inflow_ai_context] Erro ao buscar users:', uErr.message)
        }

        // 1.2 Busca em CLIENTS (Carteira de Clientes)
        try {
          const filter = `name ~ "${cleanName}" || contact_name ~ "${cleanName}"`
          const foundClients = $app.findRecordsByFilter('clients', filter, '-created', 5, 0)
          queriesLogged.push({ collection: 'clients', filter: filter, count: foundClients.length })

          if (foundClients && foundClients.length > 0) {
            const clientLines = []
            for (let c = 0; c < foundClients.length; c++) {
              const rec = foundClients[c]
              const cName = rec.getString('name') || 'Cliente'
              const cContact = rec.getString('contact_name') || ''
              const cPhone = rec.getString('phone') || ''
              const cStatus = rec.getString('status') || 'prospect'
              const cSector = rec.getString('sector') || 'Geral'
              const cNotes = rec.getString('notes') || ''
              clientLines.push(
                `- Cliente: ${cName}${cContact ? ' (Contato: ' + cContact + ')' : ''} | Status: ${cStatus} | Setor: ${cSector}${cPhone ? ' | Tel: ' + cPhone : ''}${cNotes ? ' | Obs: ' + cNotes.substring(0, 80) : ''}`,
              )
            }
            contextSections.push(
              `[CLIENTES DO INFLOW ENCONTRADOS PARA "${cleanName}"]\n` + clientLines.join('\n'),
            )
          }
        } catch (cErr) {
          console.log('[inflow_ai_context] Erro ao buscar clients:', cErr.message)
        }

        // 1.3 Busca em LEADS (CRM Comercial)
        try {
          const filter = `name ~ "${cleanName}" || company ~ "${cleanName}" || contact ~ "${cleanName}"`
          const foundLeads = $app.findRecordsByFilter('leads', filter, '-created', 5, 0)
          queriesLogged.push({ collection: 'leads', filter: filter, count: foundLeads.length })

          if (foundLeads && foundLeads.length > 0) {
            const leadLines = []
            for (let l = 0; l < foundLeads.length; l++) {
              const rec = foundLeads[l]
              const lName = rec.getString('name') || 'Lead'
              const lStage = rec.getString('stage') || 'Novo Lead'
              const lStatus = rec.getString('status') || 'Novo'
              const lSector = rec.getString('sector') || 'Geral'
              const lContact = rec.getString('contact') || ''
              const lNotes = rec.getString('notes') || ''
              leadLines.push(
                `- Lead: ${lName} | Etapa: ${lStage} | Status: ${lStatus} | Setor: ${lSector}${lContact ? ' | Contato: ' + lContact : ''}${lNotes ? ' | Notas: ' + lNotes.substring(0, 80) : ''}`,
              )
            }
            contextSections.push(
              `[LEADS DO CRM ENCONTRADOS PARA "${cleanName}"]\n` + leadLines.join('\n'),
            )
          }
        } catch (lErr) {
          console.log('[inflow_ai_context] Erro ao buscar leads:', lErr.message)
        }

        // 1.4 Busca em WHATSAPP_CONVERSATIONS
        try {
          const filter = `contact_name ~ "${cleanName}" || contact_number ~ "${cleanName}"`
          const foundConvs = $app.findRecordsByFilter(
            'whatsapp_conversations',
            filter,
            '-last_message_at',
            5,
            0,
          )
          queriesLogged.push({
            collection: 'whatsapp_conversations',
            filter: filter,
            count: foundConvs.length,
          })

          if (foundConvs && foundConvs.length > 0) {
            const convLines = []
            for (let w = 0; w < foundConvs.length; w++) {
              const rec = foundConvs[w]
              const cName = rec.getString('contact_name') || 'Contato'
              const cNum = rec.getString('contact_number') || ''
              const cSec = rec.getString('sector') || 'Geral'
              const cOp = rec.getString('current_operator_name') || 'Não atribuído'
              const cStatus = rec.getString('status') || 'aberta'
              const cLastMsg = rec.getString('last_message_text') || ''
              convLines.push(
                `- Conversa: ${cName} (${cNum}) | Setor: ${cSec} | Atendente: ${cOp} | Status: ${cStatus}${cLastMsg ? ' | Última msg: "' + cLastMsg.substring(0, 70) + '"' : ''}`,
              )
            }
            contextSections.push(
              `[CONVERSAS DO WHATSAPP ENCONTRADAS PARA "${cleanName}"]\n` + convLines.join('\n'),
            )
          }
        } catch (wErr) {
          console.log('[inflow_ai_context] Erro ao buscar whatsapp_conversations:', wErr.message)
        }
      }
    }

    // -------------------------------------------------------------
    // 2. DETECÇÃO DE TAREFAS / PRAZOS / KANBAN
    // Palavras: "tarefa", "tarefas", "prazo", "prazos", "hoje", "pendente",
    // "a fazer", "em andamento", "concluido", "concluida", "kanban", "atrasad"
    // -------------------------------------------------------------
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
        // Se usuário pediu tarefas específicas dele e temos o ID:
        if (
          (norm.includes('minha') ||
            norm.includes('tenho') ||
            norm.includes('para mim') ||
            norm.includes('meu')) &&
          currentUserId
        ) {
          taskFilter = `assignee = "${currentUserId}" && status != "Concluído"`
        } else if (currentUserSector && !norm.includes('todas') && !norm.includes('sistema')) {
          // Filtrar preferencialmente pelo setor do usuário ou abertas
          taskFilter = `(sector = "${sanitizeFilterValue(currentUserSector)}" || status = "Disponível") && status != "Concluído"`
        }

        // Se pediu concluídas expressamente
        if (norm.includes('concluid')) {
          taskFilter = currentUserId
            ? `assignee = "${currentUserId}" && status = "Concluído"`
            : 'status = "Concluído"'
        }

        const foundTasks = $app.findRecordsByFilter('tasks', taskFilter, 'deadline,-created', 10, 0)
        queriesLogged.push({ collection: 'tasks', filter: taskFilter, count: foundTasks.length })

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
            const assigneeName = resolveUserName(assigneeId, userCache)
            const desc = rec.getString('description')
              ? rec.getString('description').substring(0, 80)
              : ''
            taskLines.push(
              `- [${status}] "${title}" | Prazo: ${deadline} | Responsável: ${assigneeName} | Setor: ${sector}${desc ? ' | Desc: ' + desc : ''}`,
            )
          }
          contextSections.push(`[TAREFAS REAIS NO INFLOW]\n` + taskLines.join('\n'))
        } else {
          contextSections.push(
            `[TAREFAS NO INFLOW]\nNenhuma tarefa pendente encontrada para o filtro atual.`,
          )
        }
      } catch (tErr) {
        console.log('[inflow_ai_context] Erro ao buscar tasks:', tErr.message)
      }
    }

    // -------------------------------------------------------------
    // 3. DETECÇÃO DE COMPROMISSOS / AGENDA / REUNIÕES
    // Palavras: "agenda", "compromisso", "reuniao", "lembrete", "agendamento"
    // -------------------------------------------------------------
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

        const foundApps = $app.findRecordsByFilter('appointments', appFilter, 'date,time', 8, 0)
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
            const assigneeId = rec.getString('assignee') || ''
            const assigneeName = resolveUserName(assigneeId, userCache)
            const desc = rec.getString('description')
              ? rec.getString('description').substring(0, 70)
              : ''
            appLines.push(
              `- [${itemType.toUpperCase()}] "${title}" | Data/Hora: ${d} ${tm} | Urgência: ${urg} | Status: ${st} | Responsável: ${assigneeName}${desc ? ' | Desc: ' + desc : ''}`,
            )
          }
          contextSections.push(`[AGENDA E COMPROMISSOS NO INFLOW]\n` + appLines.join('\n'))
        } else {
          contextSections.push(
            `[AGENDA NO INFLOW]\nNenhum compromisso pendente encontrado no momento.`,
          )
        }
      } catch (aErr) {
        console.log('[inflow_ai_context] Erro ao buscar appointments:', aErr.message)
      }
    }

    // -------------------------------------------------------------
    // 4. DETECÇÃO DE CHECKLISTS E ROTINAS MENSAIS
    // Palavras: "checklist", "rotina", "rotinas", "item mensal"
    // -------------------------------------------------------------
    const isChecklistQuery =
      norm.includes('checklist') ||
      norm.includes('rotina') ||
      norm.includes('rotinas') ||
      norm.includes('itens do mes')

    if (isChecklistQuery) {
      try {
        let chkFilter = ''
        if (currentUserSector) {
          chkFilter = `sector = "${sanitizeFilterValue(currentUserSector)}"`
        }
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
            const completedById = rec.getString('completed_by') || ''
            const completedBy = completedById ? resolveUserName(completedById, userCache) : ''
            chkLines.push(
              `- [${completed}] "${title}" (${ym}) | Setor: ${sec}${completedBy ? ' | Feito por: ' + completedBy : ''}`,
            )
          }
          contextSections.push(`[CHECKLISTS E ROTINAS MENSAIS DO INFLOW]\n` + chkLines.join('\n'))
        }
      } catch (cErr) {
        console.log('[inflow_ai_context] Erro ao buscar checklist_items:', cErr.message)
      }
    }

    // -------------------------------------------------------------
    // 5. DETECÇÃO DE VENDAS / NEGÓCIOS / FUNIL COMERCIAL
    // Palavras: "negocio", "negocios", "venda", "vendas", "proposta", "funil"
    // -------------------------------------------------------------
    const isDealQuery =
      norm.includes('negocio') ||
      norm.includes('negocios') ||
      norm.includes('proposta') ||
      norm.includes('funil') ||
      (norm.includes('venda') && !norm.includes('script'))

    if (isDealQuery) {
      try {
        const foundDeals = $app.findRecordsByFilter('comercial_deals', '', '-created', 6, 0)
        queriesLogged.push({ collection: 'comercial_deals', filter: '', count: foundDeals.length })

        if (foundDeals && foundDeals.length > 0) {
          const dealLines = []
          for (let d = 0; d < foundDeals.length; d++) {
            const rec = foundDeals[d]
            const title = rec.getString('title') || 'Oportunidade'
            const cust = rec.getString('customer_name') || ''
            const stage = rec.getString('stage') || 'Prospecção'
            const val = rec.getInt('value') || 0
            const sec = rec.getString('sector') || 'Geral'
            dealLines.push(
              `- "${title}" | Cliente: ${cust} | Etapa: ${stage} | Valor: R$ ${val} | Setor: ${sec}`,
            )
          }
          contextSections.push(`[OPORTUNIDADES E VENDAS NO INFLOW]\n` + dealLines.join('\n'))
        }
      } catch (dErr) {
        console.log('[inflow_ai_context] Erro ao buscar comercial_deals:', dErr.message)
      }
    }

    // -------------------------------------------------------------
    // 6. BASE INSTITUCIONAL INFOLEGIS (infolegis_knowledge)
    // Filtrada por agente (iris, secretaria ou ambas)
    // Perguntas sobre a empresa, cursos, serviços, endereço, contato, telefone, etc.
    // -------------------------------------------------------------
    const requestedAgent = opts.agent || (opts.persona === 'comercial' ? 'iris' : 'secretaria')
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

    // Sempre buscar pelo menos os tópicos mais relevantes da base de conhecimento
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
        // Stopwords comuns em perguntas institucionais para não pontuar falso positivo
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
          const fullText = normalizeText(`${title} ${content} ${cat}`)
          let score = 0

          // Bonus semântico direto para intenções óbvias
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
            (norm.includes('curso') || norm.includes('cursos') || norm.includes('capacitac')) &&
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
            (norm.includes('infolegis') || norm.includes('empresa') || norm.includes('o que')) &&
            (title.toLowerCase().includes('o que a infolegis faz') || cat.includes('sobre_empresa'))
          ) {
            score += 10
          }

          // Pontuação lexical refinada (título tem peso maior que corpo)
          const normTitle = normalizeText(title)
          for (let w = 0; w < effectiveWords.length; w++) {
            const word = effectiveWords[w]
            if (normTitle.includes(word)) score += 3
            else if (fullText.includes(word)) score += 1
          }

          scored.push({ rec, cat, title, content, score, order: rec.getInt('order') || 999 })
        }

        // Ordena por score decrescente e desempatar pela ordem configurada
        scored.sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score
          return a.order - b.order
        })

        const kLines = []
        // Se for institucional ou sobre a Infolegis, trazer com conteúdo COMPLETO
        const takeCount = Math.min(scored.length, isInstitutionalQuery ? 12 : 5)
        for (let k = 0; k < takeCount; k++) {
          const item = scored[k]
          // Para perguntas institucionais ou tópicos de contato/endereço/serviços/cursos, NÃO truncar
          let formattedContent = item.content
          if (!isInstitutionalQuery && item.content.length > 500) {
            formattedContent = item.content.substring(0, 500) + '...'
          }
          kLines.push(`- [${item.cat.toUpperCase()}] ${item.title}: ${formattedContent}`)
        }

        if (kLines.length > 0) {
          contextSections.push(`[BASE DE CONHECIMENTO OFICIAL DA INFOLEGIS]\n` + kLines.join('\n'))
        } else {
          console.log(
            `[inflow_ai_context] infolegis_knowledge retornou ${foundKnow.length} registros mas nenhum foi selecionado para as linhas de contexto.`,
          )
        }
      } else {
        console.log(
          `[inflow_ai_context] infolegis_knowledge retornou ZERO registros. Motivo: filtro "${kFilter}" não encontrou tópicos ativos para o agente "${requestedAgent}".`,
        )
      }
    } catch (kErr) {
      console.log(
        `[inflow_ai_context] FALHA ao consultar infolegis_knowledge com filtro "${kFilter || 'indefinido'}": ${kErr.message}`,
      )
    }

    // -------------------------------------------------------------
    // 7. MENSAGENS RECENTES DE WHATSAPP / INSTAGRAM
    // Se usuário perguntar sobre "mensagem de X", "conversas", "última mensagem"
    // -------------------------------------------------------------
    const isMessagesQuery =
      norm.includes('mensagem') ||
      norm.includes('mensagens') ||
      norm.includes('disse') ||
      norm.includes('falou') ||
      norm.includes('mandou')

    if (isMessagesQuery && nameCandidates.length > 0) {
      for (let n = 0; n < nameCandidates.length; n++) {
        const candidate = sanitizeFilterValue(nameCandidates[n])
        try {
          const wFilter = `contact_name ~ "${candidate}" || text ~ "${candidate}"`
          const foundWaMsgs = $app.findRecordsByFilter(
            'whatsapp_messages',
            wFilter,
            '-created',
            4,
            0,
          )
          queriesLogged.push({
            collection: 'whatsapp_messages',
            filter: wFilter,
            count: foundWaMsgs.length,
          })

          if (foundWaMsgs && foundWaMsgs.length > 0) {
            const msgLines = []
            for (let m = 0; m < foundWaMsgs.length; m++) {
              const rec = foundWaMsgs[m]
              const dir = rec.getString('direction') === 'inbound' ? 'Cliente' : 'Atendente'
              const cName = rec.getString('contact_name') || 'Contato'
              const txt = rec.getString('text') ? rec.getString('text').substring(0, 100) : ''
              const dt = rec.getString('created') ? rec.getString('created').substring(0, 16) : ''
              msgLines.push(`- [${dt}] ${dir} (${cName}): "${txt}"`)
            }
            contextSections.push(
              `[MENSAGENS RECENTES NO WHATSAPP COM "${candidate}"]\n` + msgLines.join('\n'),
            )
          }
        } catch (mErr) {
          console.log('[inflow_ai_context] Erro ao buscar whatsapp_messages:', mErr.message)
        }

        try {
          const igFilter = `sender_name ~ "${candidate}" || text ~ "${candidate}"`
          const foundIgMsgs = $app.findRecordsByFilter(
            'instagram_messages',
            igFilter,
            '-created',
            3,
            0,
          )
          queriesLogged.push({
            collection: 'instagram_messages',
            filter: igFilter,
            count: foundIgMsgs.length,
          })

          if (foundIgMsgs && foundIgMsgs.length > 0) {
            const igLines = []
            for (let g = 0; g < foundIgMsgs.length; g++) {
              const rec = foundIgMsgs[g]
              const dir = rec.getString('direction') === 'inbound' ? 'Cliente IG' : 'Atendente IG'
              const sName = rec.getString('sender_name') || 'Usuário'
              const txt = rec.getString('text') ? rec.getString('text').substring(0, 90) : ''
              igLines.push(`- ${dir} (${sName}): "${txt}"`)
            }
            contextSections.push(
              `[MENSAGENS RECENTES NO INSTAGRAM COM "${candidate}"]\n` + igLines.join('\n'),
            )
          }
        } catch (_) {}
      }
    }

    // Log detalhado das consultas para diagnóstico
    if (queriesLogged.length > 0) {
      const summaryLog = queriesLogged
        .map((q) => `${q.collection}(${q.filter || 'all'} => ${q.count})`)
        .join(', ')
      console.log(
        `[inflow_ai_context] Consultas realizadas para "${message.substring(0, 40)}": ${summaryLog}`,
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
}

// Exportação CommonJS compatível com require(`${__hooks}/inflow_ai_context.js`)
try {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      buildInflowDatabaseContext: buildInflowDatabaseContext,
      normalizeText: normalizeText,
      extractNameCandidates: extractNameCandidates,
      sanitizeFilterValue: sanitizeFilterValue,
      resolveUserName: resolveUserName,
    }
  }
} catch (_) {}

try {
  if (typeof globalThis !== 'undefined') {
    globalThis.buildInflowDatabaseContext = buildInflowDatabaseContext
    globalThis.normalizeText = normalizeText
  }
} catch (_) {}
