// Endpoint seguro para concluir uma tarefa:
// 1. Exige descrição obrigatória do que foi feito e do resultado obtido (mínimo de caracteres).
// 2. Registra o histórico da conclusão (autor, data, descrição, versão).
// 3. Executa o Agente de IA para avaliar complexidade (pontos de 1 a 10), ponderação justa e regras anti-inchaço.
// 4. Se a IA detectar fragmento de outra tarefa, tempo irreal ou trivialidade excessiva,
//    marca como suspeita (is_suspicious = true) e alerta os gestores em tempo real.
// 5. Se o usuário for gestor, aprova diretamente ou ajusta sem bloqueio.

routerAdd(
  'POST',
  '/backend/v1/tasks/complete',
  (e) => {
    try {
      const auth = e.auth
      if (!auth) {
        return e.json(401, { error: 'Autenticação necessária.' })
      }

      const body = e.requestInfo().body || {}
      const taskId = (body.taskId || '').trim()
      const completionDescription = (body.completionDescription || '').trim()

      if (!taskId) {
        return e.badRequestError('ID da tarefa é obrigatório.')
      }

      // Regra 1: Descrição obrigatória com tamanho mínimo consistente (ex: 20 caracteres)
      if (!completionDescription || completionDescription.length < 20) {
        return e.badRequestError(
          'A descrição do que foi feito e o resultado obtido é obrigatória e deve conter pelo menos 20 caracteres.',
        )
      }

      const task = $app.findRecordById('tasks', taskId)
      const currentUserId = auth.id
      const currentUserName = auth.getString('name') || 'Colaborador'
      const isGestor = auth.getString('role') === 'gestor'
      const assigneeId = task.getString('assignee') || ''

      // Permissão: Apenas o responsável atribuído ou um gestor pode concluir
      if (!isGestor && assigneeId && assigneeId !== currentUserId) {
        return e.json(403, {
          error: 'Você só pode concluir tarefas atribuídas a você.',
        })
      }

      const taskTitle = task.getString('title') || 'Tarefa'
      const taskInitialDesc = task.getString('description') || ''
      const taskSector = task.getString('sector') || 'Geral'
      const createdIso = task.getString('created') || new Date().toISOString()
      const nowIso = new Date().toISOString()

      // Calcular tempo decorrido desde a criação da tarefa
      let elapsedMinutes = 0
      try {
        const createdMs = new Date(createdIso.replace(' ', 'T')).getTime()
        const nowMs = new Date().getTime()
        elapsedMinutes = Math.max(0, Math.round((nowMs - createdMs) / (1000 * 60)))
      } catch (_) {}

      // =========================================================================
      // REGRAS ANTI-INCHAÇO: Detectar tarefas com títulos/descrições parecidos
      // criadas pelo mesmo colaborador na mesma área (fragmentação / quebra em pedaços)
      // =========================================================================
      const normalize = (str) => {
        return (str || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      }

      const stopWords = {
        de: true,
        da: true,
        do: true,
        das: true,
        dos: true,
        em: true,
        na: true,
        no: true,
        nas: true,
        nos: true,
        a: true,
        o: true,
        as: true,
        os: true,
        e: true,
        ou: true,
        para: true,
        pra: true,
        com: true,
        sem: true,
        por: true,
        que: true,
        se: true,
        um: true,
        uma: true,
        uns: true,
        umas: true,
        ao: true,
        aos: true,
        nao: true,
        sim: true,
        sua: true,
        seu: true,
        ter: true,
        fazer: true,
        dar: true,
        ver: true,
        novo: true,
        nova: true,
        sobre: true,
        pelo: true,
        pela: true,
        pelos: true,
        pelas: true,
        tarefa: true,
        atividade: true,
        etapa: true,
        parte: true,
        item: true,
        rotina: true,
      }

      const getSignificantTokens = (text) => {
        const raw = normalize(text).split(' ')
        const set = {}
        for (let i = 0; i < raw.length; i++) {
          const w = raw[i]
          if (w.length >= 3 && !stopWords[w]) {
            set[w] = true
          }
        }
        return Object.keys(set)
      }

      const normNewTitle = normalize(taskTitle)
      const currentTokens = getSignificantTokens(
        `${taskTitle} ${taskInitialDesc} ${completionDescription}`,
      )

      // Buscar tarefas do mesmo colaborador no mesmo setor
      let similarTasksOfSameCollab = []
      try {
        const collabFilter = assigneeId ? `assignee = "${assigneeId}"` : `sector = "${taskSector}"`
        const collabTasks = $app.findRecordsByFilter('tasks', collabFilter, '-created', 100, 0)

        for (let i = 0; i < collabTasks.length; i++) {
          const other = collabTasks[i]
          if (other.id === taskId) continue

          const otherTitle = other.getString('title') || ''
          const otherDesc = other.getString('description') || ''
          const normOther = normalize(otherTitle)
          if (!normOther) continue

          const otherTokens = getSignificantTokens(`${otherTitle} ${otherDesc}`)
          let common = 0
          for (let j = 0; j < currentTokens.length; j++) {
            if (otherTokens.indexOf(currentTokens[j]) >= 0) {
              common++
            }
          }

          const unionSize = currentTokens.length + otherTokens.length - common
          const jaccard = unionSize > 0 ? common / unionSize : 0

          if (
            (normNewTitle.length >= 6 &&
              (normNewTitle.indexOf(normOther) >= 0 || normOther.indexOf(normNewTitle) >= 0)) ||
            jaccard >= 0.4 ||
            (common >= 3 && jaccard >= 0.3)
          ) {
            similarTasksOfSameCollab.push({
              id: other.id,
              title: otherTitle,
              status: other.getString('status'),
              created: other.getString('created'),
              similarity: Math.round(jaccard * 100),
            })
          }
        }
      } catch (errSimilar) {
        console.warn('Erro ao checar similaridade anti-inchaço:', errSimilar)
      }

      // =========================================================================
      // AGENTE DE IA: Avaliação de Complexidade e Auditoria de Inchaço ($ai.chat)
      // =========================================================================
      let aiScore = 3
      let aiLevel = 'baixa'
      let aiReason = 'Tarefa rotineira padrão.'
      let isSuspicious = false
      let suspicionFlags = []
      let suspicionReason = ''

      // Heurística de base para tempo irreal (ex: tarefa concluída em menos de 2 minutos)
      if (elapsedMinutes < 2) {
        suspicionFlags.push('tempo_irreal')
      }

      if (similarTasksOfSameCollab.length >= 2) {
        suspicionFlags.push('fragmento_suspeito')
      }

      try {
        const promptSimilar =
          similarTasksOfSameCollab.length > 0
            ? similarTasksOfSameCollab
                .slice(0, 4)
                .map((t) => `- "${t.title}" (${t.status || 'sem status'})`)
                .join('\n')
            : 'Nenhuma outra tarefa similar do mesmo colaborador.'

        const aiResponse = $ai.chat({
          model: 'fast',
          messages: [
            {
              role: 'system',
              content:
                'Você é um Agente Auditor de Produtividade e Complexidade de Tarefas em um sistema corporativo (Inflow).\n' +
                'Sua função é avaliar tarefas concluídas para garantir uma pontuação justa e combater o "inchaço" (quando tarefas são picotadas ou criadas de forma trivial apenas para inflar métricas).\n\n' +
                'DIRETRIZES DE PONTUAÇÃO (1 a 10 pontos):\n' +
                '- Complexidade Baixa (1 a 3 pontos): Tarefas simples, rotineiras, cadastros rápidos, envios padrão, checklists básicos, atendimentos pontuais.\n' +
                '- Complexidade Média (4 a 6 pontos): Atividades com múltiplas etapas, elaboração de documentos/relatórios, conciliações, resolução de dúvidas com pesquisa, prospecções qualificadas.\n' +
                '- Complexidade Alta (7 a 8 pontos): Tarefas com análise crítica profunda, negociações estratégicas, correções de processos fiscais/contábeis/jurídicos, integrações complexas.\n' +
                '- Complexidade Muito Alta (9 a 10 pontos): Fechamentos de projetos grandes, implantações estruturantes, resolução de crises graves de alto impacto.\n\n' +
                'CRITÉRIOS ANTI-INCHAÇO E SUSPEITAS:\n' +
                '1. Fragmento de outra tarefa: título ou descrição que parece apenas um "pedaço" de uma entrega maior (ex: "Enviar email", "Abrir arquivo", "Preencher linha 1").\n' +
                '2. Tarefa trivial demais: esforço irrisório, apenas cliques superficiais.\n' +
                '3. Tempo irreal: tempo decorrido muito pequeno para a complexidade alegada.\n' +
                '4. Duplicação de escopo com tarefas vizinhas.\n\n' +
                'Responda estritamente em formato JSON válido:\n' +
                '{\n' +
                '  "level": "baixa"|"media"|"alta"|"muito_alta",\n' +
                '  "score": <número inteiro de 1 a 10>,\n' +
                '  "reason": "<justificativa transparente e clara em português do porquê valeu esses pontos>",\n' +
                '  "isSuspicious": true|false,\n' +
                '  "flags": ["fragmento_suspeito"|"tempo_irreal"|"trivial_excessiva"|"escopo_duplicado"],\n' +
                '  "suspicionReason": "<detalhe do motivo de suspeita ou vazio se não for suspeita>"\n' +
                '}',
            },
            {
              role: 'user',
              content:
                `DADOS DA TAREFA:\n` +
                `- Título: "${taskTitle}"\n` +
                `- Setor: ${taskSector}\n` +
                `- Descrição original: "${taskInitialDesc || '(sem descrição)'}"\n` +
                `- O que foi feito e resultado obtido: "${completionDescription}"\n` +
                `- Tempo decorrido desde a criação: ${elapsedMinutes} minutos\n` +
                `- Tarefas similares recentes do mesmo colaborador:\n${promptSimilar}\n\n` +
                'Avalie a complexidade e suspeita de inchaço:',
            },
          ],
        })

        const content = aiResponse?.choices?.[0]?.message?.content || ''
        const jsonMatch = content.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0])
          if (parsed && typeof parsed.score === 'number') {
            aiScore = Math.max(1, Math.min(10, Math.round(parsed.score)))
            aiLevel = parsed.level || (aiScore <= 3 ? 'baixa' : aiScore <= 6 ? 'media' : 'alta')
            aiReason = parsed.reason || 'Avaliação automática de complexidade.'
            if (parsed.isSuspicious) {
              isSuspicious = true
            }
            if (Array.isArray(parsed.flags)) {
              for (let f = 0; f < parsed.flags.length; f++) {
                if (suspicionFlags.indexOf(parsed.flags[f]) === -1) {
                  suspicionFlags.push(parsed.flags[f])
                }
              }
            }
            if (parsed.suspicionReason) {
              suspicionReason = parsed.suspicionReason
            }
          }
        }
      } catch (aiErr) {
        console.warn('Fallback da IA de complexidade:', aiErr)
        // Fallback robusto baseado no tamanho da descrição e tempo
        if (completionDescription.length > 200 && elapsedMinutes > 60) {
          aiScore = 6
          aiLevel = 'media'
          aiReason = 'Avaliação padrão com base no escopo detalhado e tempo investido.'
        } else if (completionDescription.length > 80) {
          aiScore = 4
          aiLevel = 'media'
          aiReason = 'Avaliação padrão de complexidade média.'
        } else {
          aiScore = 2
          aiLevel = 'baixa'
          aiReason = 'Tarefa operacional direta de rotina.'
        }
      }

      // Se houver flags acumuladas, assegurar isSuspicious
      if (suspicionFlags.length > 0 && !isSuspicious) {
        isSuspicious = true
        if (!suspicionReason) {
          suspicionReason = 'Identificados indícios de tempo curto ou similaridade de fragmentação.'
        }
      }

      // Se for gestor concluindo a própria tarefa, desarmar flag automática de suspeita
      if (isGestor) {
        isSuspicious = false
        suspicionFlags = []
        suspicionReason = ''
      }

      // =========================================================================
      // REGISTRAR HISTÓRICO DE CONCLUSÃO
      // =========================================================================
      let existingHistory = []
      try {
        const histRaw = task.get('completion_history')
        if (Array.isArray(histRaw)) {
          existingHistory = histRaw
        } else if (typeof histRaw === 'string' && histRaw.trim()) {
          const parsed = JSON.parse(histRaw)
          if (Array.isArray(parsed)) {
            existingHistory = parsed
          } else if (parsed && typeof parsed === 'object') {
            existingHistory = [parsed]
          }
        }
      } catch (_) {
        existingHistory = []
      }

      if (!Array.isArray(existingHistory)) {
        existingHistory = []
      }

      const historyEntry = {
        action: 'completed',
        timestamp: nowIso,
        user_id: currentUserId,
        user_name: currentUserName,
        user_role: auth.getString('role') || 'colaborador',
        completion_description: completionDescription,
        complexity_score: aiScore,
        complexity_level: aiLevel,
        complexity_reason: aiReason,
        is_suspicious: isSuspicious,
        suspicion_flags: Array.isArray(suspicionFlags) ? suspicionFlags : [],
      }

      existingHistory.unshift(historyEntry)

      // =========================================================================
      // SALVAR CAMPOS NA COLEÇÃO tasks
      // No PocketBase v0.36 JSVM (goja), campos do tipo JSONField aceitam
      // tanto array nativo quanto JSON serializado em string.
      // Serializar explicitamente com JSON.stringify garante 100% de conformidade com
      // a validação 'Must be a valid json value' independentemente da ponte Go/JS.
      // =========================================================================
      task.set('status', 'Concluído')
      task.set('completion_description', completionDescription)
      task.set('completed_at', nowIso)
      task.set('completed_by', currentUserId)
      task.set('completion_history', JSON.stringify(existingHistory))
      task.set('complexity_score', aiScore)
      task.set('complexity_level', aiLevel)
      task.set('complexity_reason', aiReason)
      task.set('is_suspicious', isSuspicious)
      task.set(
        'suspicion_flags',
        JSON.stringify(Array.isArray(suspicionFlags) ? suspicionFlags : []),
      )
      task.set('suspicion_reason', suspicionReason)

      // Se foi sinalizada como suspeita, marca como pendente de análise do gestor
      if (isSuspicious) {
        task.set('manager_review_status', 'pendente')
      } else {
        task.set('manager_review_status', 'mantido')
      }

      $app.save(task)

      // =========================================================================
      // NOTIFICAÇÃO EM TEMPO REAL AO GESTOR SE FOR SUSPEITA
      // =========================================================================
      if (isSuspicious) {
        try {
          const gestores = $app.findRecordsByFilter('users', 'role = "gestor"', '', 50, 0)
          const targetUserIds = []
          for (let i = 0; i < gestores.length; i++) {
            if (gestores[i].id !== currentUserId) {
              targetUserIds.push(gestores[i].id)
            }
          }

          if (targetUserIds.length > 0) {
            const radarCol = $app.findCollectionByNameOrId('task_radar_alerts')
            const alertRec = new Record(radarCol)
            alertRec.set('new_task', task.id)
            alertRec.set('new_task_title', taskTitle)
            alertRec.set('new_task_sector', taskSector)
            alertRec.set('created_by', currentUserId)
            alertRec.set('creator_name', currentUserName)
            alertRec.set('target_users', targetUserIds)
            alertRec.set(
              'message',
              `Atenção: A tarefa "${taskTitle}" concluída por ${currentUserName} foi sinalizada pela IA como suspeita de inchaço/fragmentação para revisão (${suspicionReason || 'pontuação requer validação'}).`,
            )
            alertRec.set('action_type', 'task_suspicious')
            $app.save(alertRec)
          }
        } catch (alertErr) {
          console.warn('Erro ao disparar alerta de tarefa suspeita:', alertErr)
        }
      }

      return e.json(200, {
        success: true,
        task: {
          id: task.id,
          title: task.getString('title'),
          status: task.getString('status'),
          complexity_score: aiScore,
          complexity_level: aiLevel,
          complexity_reason: aiReason,
          is_suspicious: isSuspicious,
          suspicion_flags: suspicionFlags,
          suspicion_reason: suspicionReason,
          completion_description: completionDescription,
        },
      })
    } catch (err) {
      console.error('Erro no endpoint de conclusão de tarefa:', err)
      return e.json(500, {
        error: err.message || 'Erro ao processar conclusão e avaliação da tarefa.',
      })
    }
  },
  $apis.requireAuth(),
)
