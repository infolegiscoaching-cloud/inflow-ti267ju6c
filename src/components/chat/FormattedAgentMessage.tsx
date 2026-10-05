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
  isError?: boolean
  onRetry?: () => void
  isRetrying?: boolean
}> = ({ content, className = '', isStreaming = false, isError, onRetry, isRetrying = false }) => {
  const cleaned = cleanAgentRawText(content)

  if (!cleaned) {
    // Se está em streaming ou reenviando, nunca deve exibir mensagem de falha!
    if (isStreaming || isRetrying) return null

    // A mensagem de falha só deve aparecer quando for expressamente um erro real e final,
    // ou se onRetry foi fornecido e NÃO estiver em retry
    const shouldShowError = isError === true || (isError === undefined && Boolean(onRetry))
    if (!shouldShowError) return null

    return (
      <div className="space-y-2.5">
        <span className="text-amber-800 bg-amber-50/90 border border-amber-200/70 rounded-lg px-3 py-2 block text-xs leading-relaxed font-medium">
          A Secretária não conseguiu responder agora. Tente reformular sua pergunta.
        </span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            disabled={isRetrying}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-600/60 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            {isRetrying ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Reenviando...</span>
              </>
            ) : (
              <>
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth="2.2"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"
                  />
                </svg>
                <span>Tentar novamente</span>
              </>
            )}
          </button>
        )}
      </div>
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
