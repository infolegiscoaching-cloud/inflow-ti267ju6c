import type { InfolegisKnowledgeCategory, KnowledgeAgentScope } from '@/types'

export interface ProposedKnowledgeTopic {
  id: string
  title: string
  content: string
  category: InfolegisKnowledgeCategory
  agent: KnowledgeAgentScope
  notes?: string
  selected: boolean
}

/**
 * Deduz a melhor categoria para um trecho de texto baseado em termos frequentes
 */
export function guessCategory(text: string): InfolegisKnowledgeCategory {
  const norm = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  if (
    norm.includes('curso') ||
    norm.includes('turma') ||
    norm.includes('capacit') ||
    norm.includes('carga horaria') ||
    norm.includes('matricul') ||
    norm.includes('preco')
  ) {
    return 'cursos'
  }
  if (
    norm.includes('faq') ||
    norm.includes('pergunta') ||
    norm.includes('duvida') ||
    norm.includes('como funciona') ||
    norm.includes('resposta')
  ) {
    return 'faq_geral'
  }
  if (
    norm.includes('script') ||
    norm.includes('venda') ||
    norm.includes('abordagem') ||
    norm.includes('proposta') ||
    norm.includes('cliente') ||
    norm.includes('comercial')
  ) {
    return 'script_vendas'
  }
  if (
    norm.includes('politica') ||
    norm.includes('reembolso') ||
    norm.includes('cancelamento') ||
    norm.includes('privacidade') ||
    norm.includes('termo') ||
    norm.includes('regra')
  ) {
    return 'politicas'
  }
  if (
    norm.includes('contato') ||
    norm.includes('endereco') ||
    norm.includes('telefone') ||
    norm.includes('email') ||
    norm.includes('sede') ||
    norm.includes('localizac')
  ) {
    return 'contato_endereco'
  }
  if (
    norm.includes('servico') ||
    norm.includes('consultoria') ||
    norm.includes('diagnostico') ||
    norm.includes('in-company') ||
    norm.includes('projeto')
  ) {
    return 'servicos'
  }
  return 'sobre_empresa'
}

/**
 * Divide um texto longo em blocos/tópicos lógicos usando títulos em Markdown,
 * separadores numéricos ou quebras de parágrafos marcantes.
 */
export function splitTextIntoTopics(
  rawText: string,
  defaultAgent: KnowledgeAgentScope = 'ambas',
): ProposedKnowledgeTopic[] {
  const trimmed = (rawText || '').trim()
  if (!trimmed) return []

  const topics: ProposedKnowledgeTopic[] = []

  // Normalizar quebras de linha
  const normalized = trimmed.replace(/\r\n/g, '\n').replace(/\r/g, '\n')

  // Estratégia 1: Detectar cabeçalhos Markdown (#, ##, ###)
  const mdHeadingRegex = /^(#{1,4}\s+[^\n]+)/gm
  const headingMatches = Array.from(normalized.matchAll(mdHeadingRegex))

  if (headingMatches.length >= 2) {
    for (let i = 0; i < headingMatches.length; i++) {
      const match = headingMatches[i]
      const startIndex = match.index ?? 0
      const nextMatch = headingMatches[i + 1]
      const endIndex = nextMatch ? (nextMatch.index ?? normalized.length) : normalized.length

      const block = normalized.substring(startIndex, endIndex).trim()
      const firstLineEnd = block.indexOf('\n')
      const headingLine = (firstLineEnd === -1 ? block : block.substring(0, firstLineEnd))
        .replace(/^#{1,4}\s+/, '')
        .trim()
      const content = firstLineEnd === -1 ? '' : block.substring(firstLineEnd).trim()

      if (headingLine && content) {
        topics.push({
          id: `topic_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 7)}`,
          title: headingLine.substring(0, 90),
          content: content,
          category: guessCategory(`${headingLine} ${content}`),
          agent: defaultAgent,
          selected: true,
        })
      }
    }
  }

  // Estratégia 2: Se não houver Markdown suficiente, tentar padrões numéricos / seções
  // Ex: "1. Título\nConteúdo" ou "SEÇÃO 1 - ..." ou "TÓPICO: ..."
  if (topics.length < 2) {
    const sectionPattern =
      /(?:^|\n\n)(?:(?:[0-9]{1,2}[.\-)]\s*|[A-ZÀ-Ú\s]{3,40}:|[A-ZÀ-Ú\s]{4,40}\n)[^\n]+)/g
    const secMatches = Array.from(normalized.matchAll(sectionPattern))

    if (secMatches.length >= 2) {
      for (let i = 0; i < secMatches.length; i++) {
        const match = secMatches[i]
        const startIndex = match.index ?? 0
        const nextMatch = secMatches[i + 1]
        const endIndex = nextMatch ? (nextMatch.index ?? normalized.length) : normalized.length

        const block = normalized.substring(startIndex, endIndex).trim()
        const firstLineEnd = block.indexOf('\n')
        const titleLine = (firstLineEnd === -1 ? block : block.substring(0, firstLineEnd))
          .replace(/^[0-9]{1,2}[.\-)]\s*/, '')
          .replace(/:$/, '')
          .trim()
        const content = firstLineEnd === -1 ? '' : block.substring(firstLineEnd).trim()

        if (titleLine && content && content.length > 20) {
          topics.push({
            id: `topic_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 7)}`,
            title: titleLine.substring(0, 90),
            content: content,
            category: guessCategory(`${titleLine} ${content}`),
            agent: defaultAgent,
            selected: true,
          })
        }
      }
    }
  }

  // Estratégia 3: Fallback inteligente por blocos de parágrafos separados por linhas duplas
  if (topics.length === 0) {
    const paragraphs = normalized.split(/\n\s*\n+/).filter((p) => p.trim().length > 30)

    if (paragraphs.length <= 1) {
      // Cria um único tópico
      const firstLineEnd = normalized.indexOf('\n')
      let title = firstLineEnd > 0 ? normalized.substring(0, firstLineEnd).trim() : 'Novo Tópico'
      if (title.length > 80) title = title.substring(0, 80) + '...'
      const content = firstLineEnd > 0 ? normalized.substring(firstLineEnd).trim() : normalized

      topics.push({
        id: `topic_${Date.now()}_single`,
        title: title || 'Tópico de Conhecimento',
        content: content || normalized,
        category: guessCategory(normalized),
        agent: defaultAgent,
        selected: true,
      })
    } else {
      for (let p = 0; p < paragraphs.length; p++) {
        const block = paragraphs[p].trim()
        const firstLineEnd = block.indexOf('\n')
        let title = `Tópico ${p + 1}`
        let content = block

        if (firstLineEnd > 0 && firstLineEnd <= 90) {
          title = block
            .substring(0, firstLineEnd)
            .replace(/^[#\-*0-9.\)\s]+/, '')
            .trim()
          content = block.substring(firstLineEnd).trim()
        } else if (block.length <= 90) {
          title = block
          content = block
        }

        topics.push({
          id: `topic_${Date.now()}_${p}_${Math.random().toString(36).substring(2, 7)}`,
          title: (title || `Tópico ${p + 1}`).substring(0, 90),
          content: content || block,
          category: guessCategory(block),
          agent: defaultAgent,
          selected: true,
        })
      }
    }
  }

  return topics
}
