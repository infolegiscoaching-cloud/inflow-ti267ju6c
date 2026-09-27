import React from 'react'

/**
 * Utilitário de limpeza e formatação de texto para respostas de agentes de IA.
 *
 * Atende ao pedido do usuário:
 * "Hoje, quando o usuário pergunta algo, a resposta às vezes sai cheia de asteriscos e sequências
 * de letras soltas, sem sentido. As respostas devem sair sempre em texto formatado, fluido e natural,
 * em português, organizadas em parágrafos e listas quando fizer sentido, sem asteriscos, símbolos
 * ou caracteres estranhos no meio do texto."
 */

/**
 * Remove sequências de caracteres estranhos e resíduos de asteriscos.
 */
export function cleanAgentRawText(raw: string): string {
  if (!raw) return ''

  let text = raw

  // 1. Remover sequências de asteriscos duplos ou simples (ex: **texto** ou *texto*) mantendo o conteúdo interno
  // Substitui **texto** por texto
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1')
  // Substitui *texto* por texto
  text = text.replace(/\*([^*\n]+)\*/g, '$1')
  // Remove quaisquer asteriscos avulsos remanescentes
  text = text.replace(/\*/g, '')

  // 2. Remover sequências de marcadores markdown como ### ou ## no início de linhas
  text = text.replace(/^[ \t]*#{1,6}[ \t]*/gm, '')

  // 3. Remover crases ou formatação de código inline soltas desnecessárias
  text = text.replace(/`([^`]+)`/g, '$1')
  text = text.replace(/`/g, '')

  // 4. Limpar resíduos de IDs de registros do PocketBase (sequências alfanuméricas de 15 caracteres)
  // quando aparecem isolados como "(ID: 9uoldxbnv32r74s)" ou "ID 9uoldxbnv32r74s" ou "código: 9uoldxbnv32r74s"
  text = text.replace(/\((?:id|código|código interno)?:?\s*[a-z0-9]{15}\)/gi, '')
  text = text.replace(/\b(?:ID|id|código|código interno):\s*[a-z0-9]{15}\b/gi, '')
  // Limpar chaves json acidentais como {"id":"..."} ou `id: "..."`
  text = text.replace(/\{\s*"id"\s*:\s*"[a-z0-9]{15}"\s*[^}]*\}/gi, '')

  // 5. Ajustar espaços múltiplos preservando quebras de linha
  text = text.replace(/[ \t]{2,}/g, ' ')

  // 6. Normalizar quebras de linha consecutivas excessivas
  text = text.replace(/\n{3,}/g, '\n\n')

  return text.trim()
}

/**
 * Componente React que renderiza o texto limpo, organizado em parágrafos,
 * listas de marcadores (- ou •) e itens numerados, de forma fluida e legível.
 */
export const FormattedAgentMessage: React.FC<{
  content: string
  className?: string
  isStreaming?: boolean
}> = ({ content, className = '', isStreaming = false }) => {
  const cleaned = cleanAgentRawText(content)

  if (!cleaned) {
    if (isStreaming) return null
    return (
      <span className="text-amber-800 bg-amber-50/80 border border-amber-200/60 rounded-lg px-2.5 py-1.5 block text-xs">
        A Secretária não conseguiu responder agora. Tente reformular sua pergunta.
      </span>
    )
  }

  // Dividir em blocos lógicos por quebras duplas de linha
  const blocks = cleaned.split(/\n\n+/)

  return (
    <div className={`space-y-2.5 leading-relaxed break-words ${className}`}>
      {blocks.map((block, bIdx) => {
        const lines = block
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)

        // Verificar se todas ou a maioria das linhas começam com marcador de lista (- ou número)
        const isListBlock =
          lines.length > 0 &&
          lines.every((line) => {
            return /^([-•–]|\d+[.)])\s+/.test(line)
          })

        if (isListBlock) {
          return (
            <ul key={bIdx} className="space-y-1.5 pl-1 my-1">
              {lines.map((line, lIdx) => {
                // Remover o prefixo de marcador (- , •, 1., etc.)
                const cleanItem = line.replace(/^([-•–]|\d+[.)])\s+/, '')
                return (
                  <li key={lIdx} className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                    <span className="flex-1">{cleanItem}</span>
                  </li>
                )
              })}
            </ul>
          )
        }

        // Se tem linhas mistas onde algumas são itens de lista
        const hasMixedList = lines.some((line) => /^([-•–]|\d+[.)])\s+/.test(line))
        if (hasMixedList) {
          return (
            <div key={bIdx} className="space-y-1">
              {lines.map((line, lIdx) => {
                const isItem = /^([-•–]|\d+[.)])\s+/.test(line)
                if (isItem) {
                  const cleanItem = line.replace(/^([-•–]|\d+[.)])\s+/, '')
                  return (
                    <div key={lIdx} className="flex items-start gap-2 pl-2 py-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                      <span className="flex-1">{cleanItem}</span>
                    </div>
                  )
                }
                return (
                  <p key={lIdx} className="leading-relaxed">
                    {line}
                  </p>
                )
              })}
            </div>
          )
        }

        // Parágrafo de texto fluido regular
        return (
          <p key={bIdx} className="leading-relaxed">
            {lines.join(' ')}
          </p>
        )
      })}
    </div>
  )
}
