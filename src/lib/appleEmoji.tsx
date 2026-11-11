/**
 * Emojis estilo Apple/iPhone para o chat interno.
 *
 * O painel de emojis passa a renderizar IMAGENS do set Apple (mesmo estilo das
 * imagens de referência — carinhas amarelas do iPhone) em vez dos glifos nativos
 * do sistema operacional, que variam entre Windows/Android/Linux.
 *
 * As imagens vêm do pacote `emoji-datasource-apple` servido via jsDelivr (CDN
 * confiável, os mesmos assets usados por emoji-mart), no tamanho 64x64 PNG:
 *   https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64/<codepoints>.png
 * O nome do arquivo é a lista de codepoints Unicode do emoji em minúsculas,
 * separados por "-" (ex.: 🙂 → 1f642.png, ❤️ → 2764-fe0f.png, 👍🏽 → 1f44d-1f3fd.png).
 *
 * Se alguma imagem falhar (offline, CDN bloqueado), o componente faz fallback
 * automático para o glifo nativo — o chat nunca fica sem emoji.
 */

import React from 'react'
import { EMOJI_PALETTE } from '@/lib/emojis'
import type { EmojiItem } from '@/lib/emojis'

const CDN_BASE = 'https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64'

/** Converte um caractere emoji na URL da imagem Apple correspondente. */
export function getAppleEmojiUrl(emoji: string): string | null {
  if (!emoji) return null
  try {
    // Array.from divide corretamente por code points (incl. fora do BMP)
    const points = Array.from(emoji).map((c) => c.codePointAt(0)!.toString(16))
    if (points.length === 0 || points.some((p) => !p)) return null
    return `${CDN_BASE}/${points.join('-')}.png`
  } catch {
    return null
  }
}

export interface AppleEmojiImgProps {
  emoji: string
  /** Tamanho visual em px (default 28) */
  size?: number
  /** Alt text / tooltip (nome do emoji) */
  title?: string
  className?: string
}

/**
 * Renderiza um emoji como imagem Apple com fallback para o glifo nativo.
 * Usado no painel (grade, busca, categorias e recentes).
 */
export function AppleEmojiImg({ emoji, size = 28, title, className }: AppleEmojiImgProps) {
  const [failed, setFailed] = React.useState(false)
  const url = React.useMemo(() => getAppleEmojiUrl(emoji), [emoji])

  if (!url || failed) {
    // Fallback: glifo nativo (mesma célula, nunca quebra o painel)
    return (
      <span
        title={title}
        className={className}
        style={{ fontSize: size * 0.85, lineHeight: 1, display: 'inline-block' }}
      >
        {emoji}
      </span>
    )
  }

  return (
    <img
      src={url}
      alt={title || emoji}
      title={title}
      width={size}
      height={size}
      draggable={false}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
      style={{ width: size, height: size, objectFit: 'contain', display: 'inline-block' }}
    />
  )
}

/** Busca por nome/palavras-chave em todas as categorias do painel. */
export function searchAppleEmojis(query: string): EmojiItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const seen = new Set<string>()
  const matches: EmojiItem[] = []
  for (const cat of EMOJI_PALETTE) {
    for (const item of cat.emojis) {
      if (seen.has(item.emoji)) continue
      const inName = item.name.toLowerCase().includes(q)
      const inKw = item.keywords.some((k) => k.toLowerCase().includes(q))
      if (inName || inKw) {
        seen.add(item.emoji)
        matches.push(item)
      }
    }
  }
  return matches
}
