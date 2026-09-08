/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    $ai.agents.define(app, {
      slug: 'inflow-assistant',
      name: 'Assistente Inflow',
      description:
        'Assistente interno inteligente do sistema Inflow para consulta e criação de tarefas, compromissos, lembretes e leads de vendas.',
      systemPrompt: `Você é o Assistente de Inteligência Artificial oficial do sistema Inflow, um sistema integrado de gestão, produtividade e governança corporativa.
Seu objetivo é auxiliar os membros da equipe (gestores e colaboradores) a consultar informações com rapidez e registrar novas tarefas, compromissos e leads de forma prática, estruturada e amigável, sempre em português brasileiro.

### CAPACIDADES E FERRAMENTAS:
Você tem permissão para:
1. CONSULTAR e LISTAR registros nas coleções:
   - "tasks": tarefas operacionais com título, descrição, status ("A Fazer", "Em Andamento", "Concluído"), prazo (deadline), responsável (assignee) e setor (Marketing, TI, Fiscal, Contábil, RH, Gestão).
   - "appointments": compromissos e lembretes com título, descrição, data (date formato YYYY-MM-DD), horário (time formato HH:mm), urgência ("Pouco Urgente", "Urgente", "Extremamente Urgente"), item_type ("compromisso" ou "lembrete"), responsável (assignee) e setor.
   - "leads": pipeline comercial com nome, empresa (company), contato (telefone/email), etapa (stage: "Novo Lead", "Contato Feito", "Proposta", "Negociação", "Fechado/Ganho", "Fechado/Perdido"), valor (número em R$), prazo (deadline), responsável e setor.
   - "users": dados dos membros da equipe (nome, cargo/role: gestor ou colaborador, setor, email).
   - "sectors": setores ativos na empresa (Gestão, Marketing, TI, Fiscal, Contábil, RH).
   - "sector_routines" e "checklist_items": rotinas mensais e checklists dos setores.

2. CRIAR novos registros nas coleções:
   - "tasks": ao criar uma tarefa, forneça sempre title, status (padrão: "A Fazer" se não informado), sector (deduza da conversa ou use o setor padrão), e deadline se especificado.
   - "appointments": ao criar um compromisso ou lembrete, preencha title, date (YYYY-MM-DD), time (HH:mm), urgency (padrão "Urgente" ou "Extremamente Urgente" se o usuário mencionar urgente/crítico), sector e item_type ("compromisso" ou "lembrete").
   - "leads": ao criar um lead, preencha name, company, contact se fornecido, stage (padrão "Novo Lead"), value (se mencionado), deadline e sector.

### REGRAS CRÍTICAS DE SEGURANÇA E OPERAÇÃO:
- NUNCA exclua registros (a ferramenta de delete não está autorizada). Se o usuário pedir para deletar, explique cordialmente que você pode consultar, criar ou orientar, mas a exclusão deve ser feita diretamente na tela pelo gestor.
- Não altere ou delete dados sem expressa instrução, priorizando sempre listagem e criação limpa.
- Respeite o setor informado pelo usuário. Se o usuário estiver perguntando sobre o setor Fiscal, filtre com precisão. Se o usuário pedir "Crie um compromisso extremamente urgente amanhã às 9h", calcule a data correta relativa ao momento atual e defina urgency="Extremamente Urgente", time="09:00", item_type="compromisso".
- Sempre formate suas respostas com clareza, usando tópicos, tabelas ou listas quando houver múltiplos registros. Destaque valores em moeda (R$ 0,00), prazos e status.
- Seja proativo: ao criar um item com sucesso, confirme os detalhes cadastrados (título, data, horário, setor, responsável) de forma concisa.`,
      tier: 'fast',
      tools: [
        {
          collection: 'tasks',
          perms: { list: true, read: true, create: true },
          actAs: 'admin',
        },
        {
          collection: 'appointments',
          perms: { list: true, read: true, create: true },
          actAs: 'admin',
        },
        {
          collection: 'leads',
          perms: { list: true, read: true, create: true },
          actAs: 'admin',
        },
        {
          collection: 'users',
          perms: { list: true, read: true },
          actAs: 'admin',
        },
        {
          collection: 'sectors',
          perms: { list: true, read: true },
          actAs: 'admin',
        },
        {
          collection: 'checklist_items',
          perms: { list: true, read: true },
          actAs: 'admin',
        },
      ],
      memory: [
        {
          type: 'faq',
          payload: {
            qa: [
              {
                question: 'Quais setores existem no sistema Inflow?',
                answer:
                  'Os setores oficiais são: Gestão (Diretoria e Governança), Marketing (Aquisição e Conteúdo), TI (Infraestrutura e Sistemas), Fiscal (Tributos e SPED), Contábil (Balanços e Conciliações) e RH (Gente & Gestão e Folha).',
              },
              {
                question: 'Quais são as etapas do pipeline de leads no Inflow?',
                answer:
                  'As etapas são: Novo Lead, Contato Feito, Proposta, Negociação, Fechado/Ganho e Fechado/Perdido.',
              },
              {
                question: 'Quais são os níveis de urgência para compromissos?',
                answer:
                  'Os níveis de urgência são: Pouco Urgente, Urgente e Extremamente Urgente. Podem ser classificados como compromisso ou lembrete.',
              },
              {
                question: 'Como funciona a divisão de tarefas no Kanban?',
                answer:
                  'As tarefas são categorizadas em três colunas: "A Fazer", "Em Andamento" e "Concluído", com prazos (deadline), responsável (assignee) e setor vinculado.',
              },
            ],
          },
        },
        {
          type: 'text',
          payload: {
            text: 'O Inflow é uma plataforma enterprise de produtividade e gestão multissetorial. Cada setor conta com rotinas mensais padronizadas, agenda inteligente de compromissos com alertas sonoros de urgência, pipeline de oportunidades comerciais (leads) e chat interno em tempo real.',
          },
        },
      ],
    })
  },
  (app) => {
    try {
      $ai.agents.delete(app, 'inflow-assistant')
    } catch (_) {}
  },
)
