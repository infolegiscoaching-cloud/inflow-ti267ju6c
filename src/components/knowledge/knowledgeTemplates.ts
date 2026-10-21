import type { InfolegisKnowledgeCategory, KnowledgeAgentScope } from '@/types'

export interface KnowledgeSkillTemplate {
  id: string
  title: string
  category: InfolegisKnowledgeCategory
  categoryLabel: string
  description: string
  agent: KnowledgeAgentScope
  defaultContent: string
  defaultNotes: string
}

export const KNOWLEDGE_SKILL_TEMPLATES: KnowledgeSkillTemplate[] = [
  {
    id: 'cursos_precos',
    title: 'Cursos & Capacitações com Preços e Turmas',
    category: 'cursos',
    categoryLabel: 'Cursos & Capacitações',
    description: 'Estrutura com grade, valores, formatos presencial/online e turmas abertas.',
    agent: 'ambas',
    defaultContent: `GRADE DE CURSOS E CAPACITAÇÕES INFOLEGIS:

1. Curso de Gestão de Equipes e Produtividade Corporativa
- Modalidade: Híbrido (Aulas ao vivo via Zoom + imersão presencial opcional)
- Carga horária: 32 horas certificadas
- Investimento: R$ 1.490,00 por participante (descontos para grupos acima de 3 inscrições)
- Público-alvo: Coordenadores, gerentes e gestores públicos/privados

2. Formação em Licitações e Contratos (Nova Lei 14.133)
- Modalidade: 100% Online ao vivo com tutoria
- Carga horária: 40 horas certificadas
- Investimento: R$ 1.890,00 por participante
- Inclui: Modelos editáveis de editais, termos de referência e matriz de riscos

3. Governança e Compliance Municipal
- Modalidade: In-company ou turmas abertas
- Carga horária: 24 horas
- Investimento: Sob consulta (a partir de R$ 980,00 por vaga em turma aberta)

CONDIÇÕES DE PAGAMENTO:
- Cartão de crédito em até 10x sem juros, PIX com 5% de desconto, boleto bancário faturado para órgãos públicos (empenho/liquidação).`,
    defaultNotes:
      '[TEMPLATE APLICADO] Ajuste os cursos, valores e datas das turmas conforme o calendário atual.',
  },
  {
    id: 'faq_atendimento',
    title: 'FAQ Geral de Atendimento & Suporte',
    category: 'faq_geral',
    categoryLabel: 'FAQ Geral',
    description: 'Perguntas frequentes de clientes, formas de contato, horário e emissão de notas.',
    agent: 'ambas',
    defaultContent: `PERGUNTAS FREQUENTES (FAQ) - ATENDIMENTO INFOLEGIS:

P: Como funciona o atendimento da Infolegis?
R: Nosso atendimento funciona de segunda a sexta-feira, das 08h às 18h (horário de Brasília), pelos canais oficiais de WhatsApp, telefone e e-mail.

P: A Infolegis atende órgãos públicos e prefeituras?
R: Sim! Emitimos propostas comerciais formalizadas, certidões negativas de débito e aceitamos nota de empenho e ordem de fornecimento.

P: Os cursos possuem certificado válido nacionalmente?
R: Sim, todos os cursos da Infolegis emitem certificados registrados com autenticação digital e carga horária detalhada.

P: Onde fica a sede da Infolegis?
R: Nossa matriz está localizada em Campo Grande/MS, atendendo clientes em todo o território nacional.

P: Dúvidas sobre boletos e financeiro?
R: Questões financeiras de contratos em andamento são tratadas diretamente com o setor Financeiro pelo e-mail financeiro@infolegis.com.br ou pelo canal do setor Administrativo.`,
    defaultNotes:
      '[TEMPLATE APLICADO] Revise as perguntas frequentes de acordo com a rotina da sua equipe.',
  },
  {
    id: 'script_vendas',
    title: 'Script de Vendas & Qualificação Rápida',
    category: 'script_vendas',
    categoryLabel: 'Script de Vendas',
    description:
      'Roteiro de abordagem comercial, sondagem de dor, oferta e encaminhamento a consultor.',
    agent: 'iris',
    defaultContent: `ROTEIRO E SCRIPT DE VENDAS INFOLEGIS:

1. Acolhimento e Sondagem Inicial:
- Cumprimento caloroso e cordial no WhatsApp.
- Pergunta-chave: "Olá! Seja muito bem-vindo(a) à Infolegis! Para eu te orientar da melhor forma, você busca capacitação para você individualmente ou para a equipe do seu órgão/empresa?"

2. Identificação da Necessidade:
- Se Cursos: perguntar a área de interesse (gestão, licitações, secretariado, compliance).
- Se Consultoria: perguntar qual o desafio atual (reestruturação de processos, adequação legal, diagnóstico).

3. Demonstração de Autoridade:
- Destacar os anos de experiência da Infolegis e o corpo docente de especialistas práticos.

4. Encaminhamento para Fechamento:
- Obter o nome completo, cargo e melhor telefone/horário.
- Notificar o cliente de que o consultor especialista já entrará em contato para enviar a proposta sob medida.`,
    defaultNotes:
      '[TEMPLATE APLICADO] Treinamento de abordagem para a Íris no atendimento comercial.',
  },
  {
    id: 'politicas_empresa',
    title: 'Políticas da Empresa & Diretrizes Internas',
    category: 'politicas',
    categoryLabel: 'Políticas da Empresa',
    description: 'Políticas de cancelamento, reposição de aulas, conduta e proteção de dados LGPD.',
    agent: 'secretaria',
    defaultContent: `POLÍTICAS INSTITUCIONAIS DA INFOLEGIS:

1. Política de Cancelamento e Reembolso:
- Cancelamentos solicitados em até 7 dias corridos antes do início do curso têm reembolso integral (100%).
- Solicitações com menos de 7 dias podem manter crédito integral para turmas futuras ou indicar outro participante sem custo adicional.

2. Reposição e Frequência:
- Para emissão do certificado é exigida frequência mínima de 75% nas aulas.
- Aulas gravadas ficam disponíveis na plataforma de aprendizagem por até 90 dias após o término.

3. Privacidade e Proteção de Dados (LGPD):
- Os dados cadastrais de alunos e contratantes são de uso estritamente institucional para emissão de certificados e contato sobre as aulas, nunca sendo comercializados ou compartilhados com terceiros.`,
    defaultNotes:
      '[TEMPLATE APLICADO] Diretrizes institucionais consultadas pela Secretaria Infolegis.',
  },
  {
    id: 'servicos_consultoria',
    title: 'Catálogo de Serviços de Consultoria Estratégica',
    category: 'servicos',
    categoryLabel: 'Serviços Oferecidos',
    description:
      'Serviços de consultoria em governança, mapeamento de processos e assessoria técnica.',
    agent: 'ambas',
    defaultContent: `PORTFÓLIO DE SERVIÇOS DE CONSULTORIA INFOLEGIS:

1. Consultoria em Governança Pública e Compliance:
- Diagnóstico institucional completo de maturidade administrativa.
- Elaboração de manuais de rotinas, códigos de conduta e planos de integridade.

2. Mapeamento e Otimização de Processos (BPM):
- Desenho de fluxogramas operacionais, identificação de gargalos e implantação de checklists de controle.
- Integração de rotinas com ferramentas modernas de gestão de tarefas.

3. Treinamentos In-Company Customizados:
- Programas fechados desenhados exclusivamente para a realidade da organização cliente.
- Diagnóstico prévio com a liderança para calibrar os estudos de caso práticos.`,
    defaultNotes:
      '[TEMPLATE APLICADO] Alimenta o portfólio de serviços para consultas internas e comerciais.',
  },
]
