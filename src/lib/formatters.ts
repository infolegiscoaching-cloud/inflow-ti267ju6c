import React from 'react'
import { format, isPast, isToday, isTomorrow, isYesterday, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Calendar, User, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react'
import type { TaskRecord, AppointmentRecord, UserRecord } from '@/types'

import pb from '@/lib/pocketbase/client'

/**
 * Obtém a URL pública do avatar armazenado no PocketBase para o registro de usuário.
 * Retorna null se o usuário não possuir arquivo de foto cadastrado.
 */
export function getUserAvatarUrl(user?: { id?: string; avatar?: string } | null): string | null {
  if (!user || !user.avatar || !user.id) return null
  try {
    return pb.files.getURL(user, user.avatar)
  } catch {
    return null
  }
}

/**
 * Paleta harmônica de cores consistentes para avatares com iniciais
 */
export const AVATAR_COLOR_PALETTES = [
  { bg: 'bg-indigo-600', text: 'text-white' },
  { bg: 'bg-violet-600', text: 'text-white' },
  { bg: 'bg-sky-600', text: 'text-white' },
  { bg: 'bg-emerald-600', text: 'text-white' },
  { bg: 'bg-amber-600', text: 'text-white' },
  { bg: 'bg-rose-600', text: 'text-white' },
  { bg: 'bg-teal-600', text: 'text-white' },
  { bg: 'bg-blue-600', text: 'text-white' },
  { bg: 'bg-cyan-600', text: 'text-white' },
  { bg: 'bg-fuchsia-600', text: 'text-white' },
]

/**
 * Retorna uma classe de cor de fundo e texto determinística baseada no nome/id do usuário
 */
export function getAvatarColor(identifier?: string): {
  bg: string
  text: string
  combined: string
} {
  const safe = (identifier || 'U').trim().toLowerCase()
  let hash = 0
  for (let i = 0; i < safe.length; i++) {
    hash = safe.charCodeAt(i) + ((hash << 5) - hash)
  }
  const index = Math.abs(hash) % AVATAR_COLOR_PALETTES.length
  const palette = AVATAR_COLOR_PALETTES[index]
  return {
    ...palette,
    combined: `${palette.bg} ${palette.text}`,
  }
}

export function getInitials(name?: string) {
  if (!name || !name.trim()) return 'U'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export interface FormattedDeadlineInfo {
  formatted: string // ex: "14 Out, 09:00"
  fullDate: string // ex: "14/10/2025 09:00"
  datePart: string // "2025-10-14"
  timePart: string // "09:00"
  remainingText: string // ex: "falta 2d 4h", "falta 3h", "atrasada há 1d"
  isOverdue: boolean
  isUrgentAmber: boolean // less than 24h remaining and not overdue
  isToday: boolean
  totalMinutesDiff: number
}

export function formatDeadline(dateStr?: string): FormattedDeadlineInfo | null {
  if (!dateStr) return null
  try {
    const cleanStr = dateStr.replace(' ', 'T')
    const date = parseISO(cleanStr)
    if (isNaN(date.getTime())) return null

    const now = new Date()
    const diffMs = date.getTime() - now.getTime()
    const isOverdue = diffMs < 0

    // Formatar data no padrão: "14 Out, 09:00"
    const day = format(date, 'd', { locale: ptBR })
    const monthRaw = format(date, 'MMM', { locale: ptBR }).replace('.', '')
    const monthCapitalized = monthRaw.charAt(0).toUpperCase() + monthRaw.slice(1)
    const time = format(date, 'HH:mm')
    const formatted = `${day} ${monthCapitalized}, ${time}`

    // Cálculo do tempo restante ou tempo de atraso
    const absDiffMs = Math.abs(diffMs)
    const totalMinutes = Math.floor(absDiffMs / (1000 * 60))
    const totalHours = Math.floor(totalMinutes / 60)
    const totalDays = Math.floor(totalHours / 24)
    const remainingHours = totalHours % 24
    const remainingMins = totalMinutes % 60

    let remainingText = ''
    if (isOverdue) {
      if (totalDays >= 1) {
        remainingText = `atrasada há ${totalDays}d${remainingHours > 0 ? ` ${remainingHours}h` : ''}`
      } else if (totalHours >= 1) {
        remainingText = `atrasada há ${totalHours}h`
      } else {
        remainingText = `atrasada há ${Math.max(1, remainingMins)}m`
      }
    } else {
      if (totalDays >= 1) {
        remainingText = `falta ${totalDays}d${remainingHours > 0 ? ` ${remainingHours}h` : ''}`
      } else if (totalHours >= 1) {
        remainingText = `falta ${totalHours}h${remainingMins > 0 ? ` ${remainingMins}m` : ''}`
      } else {
        remainingText = `falta ${Math.max(1, remainingMins)}m`
      }
    }

    // Âmbar quando restam menos de 24 horas e ainda não está vencida
    const isUrgentAmber = !isOverdue && diffMs <= 24 * 60 * 60 * 1000

    return {
      formatted,
      fullDate: format(date, 'dd/MM/yyyy HH:mm', { locale: ptBR }),
      datePart: format(date, 'yyyy-MM-dd'),
      timePart: time,
      remainingText,
      isOverdue,
      isUrgentAmber,
      isToday: isToday(date),
      totalMinutesDiff: Math.floor(diffMs / (1000 * 60)),
    }
  } catch (e) {
    return null
  }
}

export function formatAppointmentDate(dateStr?: string, timeStr?: string) {
  if (!dateStr) return { dateText: '', timeText: timeStr || '' }
  try {
    const cleanStr = dateStr.replace(' ', 'T')
    const date = parseISO(cleanStr)
    let dateText = format(date, "dd 'de' MMM", { locale: ptBR })
    if (isToday(date)) dateText = 'Hoje'
    else if (isTomorrow(date)) dateText = 'Amanhã'

    return {
      dateText,
      fullDate: format(date, 'dd/MM/yyyy', { locale: ptBR }),
      timeText: timeStr || '09:00',
      isToday: isToday(date),
    }
  } catch (e) {
    return { dateText: dateStr, fullDate: dateStr, timeText: timeStr || '' }
  }
}

/**
 * Retorna uma chave única YYYY-MM-DD para agrupamento por dia
 */
/**
 * Constrói a URL para download/visualização de mídia salva no PocketBase
 */
export function getPocketBaseFileUrl(
  record: { id: string; collectionId?: string; collectionName?: string },
  filename?: string,
): string {
  if (!filename) return ''
  if (filename.startsWith('http://') || filename.startsWith('https://')) return filename
  return pb.files.getURL(record, filename)
}

/**
 * Formata tamanho de arquivo em bytes para KB/MB legível
 */
export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Resumo de mensagem para exibição na lista de atendimentos/fila
 */
export function formatMessageSummary(item: {
  text?: string
  media_type?: string
  media_filename?: string
  vcard_name?: string
  vcard_phone?: string
}): string {
  if (
    item.media_type === 'contact' ||
    item.vcard_name ||
    item.vcard_phone ||
    item.text?.includes('[Contato:') ||
    item.text?.includes('BEGIN:VCARD')
  ) {
    if (item.vcard_name) {
      return `👤 Contato: ${item.vcard_name}`
    }
    return '👤 Cartão de contato'
  }
  if (item.media_type === 'audio') {
    return '🎤 Mensagem de voz'
  }
  if (item.media_type === 'document') {
    return item.media_filename ? `📄 Documento: ${item.media_filename}` : '📄 Documento'
  }
  if (item.media_type === 'image') {
    return '📷 Foto'
  }
  if (item.media_type === 'video') {
    return '🎥 Vídeo'
  }
  return item.text || ''
}

export function getMessageDayKey(dateStr?: string): string {
  if (!dateStr) return 'unknown'
  try {
    const cleanStr = dateStr.replace(' ', 'T')
    const date = parseISO(cleanStr)
    return format(date, 'yyyy-MM-dd')
  } catch {
    return dateStr.slice(0, 10)
  }
}

/**
 * Retorna o rótulo amigável para o divisor central de data no chat:
 * - "Hoje" para o dia atual
 * - "Ontem" para o dia anterior
 * - "Segunda-feira, 24 de março de 2025" (dia da semana com a data completa) para dias mais antigos
 */
export function formatChatDateDivider(dateStr?: string): string {
  if (!dateStr) return ''
  try {
    const cleanStr = dateStr.replace(' ', 'T')
    const date = parseISO(cleanStr)

    if (isToday(date)) {
      return 'Hoje'
    }

    if (isYesterday(date)) {
      return 'Ontem'
    }

    // Dia da semana com data completa para dias mais antigos
    // Ex: "Segunda-feira, 24 de março de 2025"
    const weekday = format(date, 'EEEE', { locale: ptBR })
    const capitalizedWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1)
    const fullDate = format(date, "d 'de' MMMM 'de' yyyy", { locale: ptBR })

    return `${capitalizedWeekday}, ${fullDate}`
  } catch {
    return dateStr
  }
}

/**
 * Retorna o nome amigável do setor para exibição na UI.
 * Lê dinamicamente da coleção sectors (se fornecida a lista),
 * e se o nome contiver '/', exibe apenas a parte anterior (ex: "Financeiro/Administrativo" -> "Financeiro").
 * Se o valor for o identificador interno "Administrativo", resolve dinamicamente para "Financeiro".
 */
export function getSectorDisplayName(
  rawSector?: string,
  sectorsList?: { name?: string; description?: string }[],
): string {
  if (!rawSector) return ''
  const trimmed = rawSector.trim()

  if (sectorsList && sectorsList.length > 0) {
    // 1. Busca exata por nome
    let found = sectorsList.find((s) => (s.name || '').toLowerCase() === trimmed.toLowerCase())

    // 2. Se for o valor interno "Administrativo", busca o registro correspondente
    if (!found && trimmed.toLowerCase() === 'administrativo') {
      found = sectorsList.find((s) => {
        const n = (s.name || '').toLowerCase()
        const d = (s.description || '').toLowerCase()
        return (
          n.includes('financeiro') ||
          d.includes('financeiro') ||
          n.includes('administrativo') ||
          d.includes('administrativo')
        )
      })
    }

    if (found?.name) {
      const clean = found.name.split('/')[0].trim()
      if (clean) return clean
    }
  }

  // Fallback seguro: se for Administrativo, o setor oficial na UI é exibido como Financeiro
  if (trimmed.toLowerCase() === 'administrativo') {
    return 'Financeiro'
  }

  // Se o próprio valor bruto contiver '/', exibe a parte antes da primeira barra
  if (trimmed.includes('/')) {
    return trimmed.split('/')[0].trim()
  }

  return trimmed
}

/**
 * Remove acentos, pontuações e converte para minúsculas para comparação permissiva.
 */
export function normalizeSectorText(val?: string | null): string {
  if (!val) return ''
  return val
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/**
 * Extrai a lista unificada e limpa de setores de um operador/usuário.
 * Suporta defensivamente:
 *  - array de strings: ['Cursos', 'Financeiro/Administrativo']
 *  - string JSON serializada: "[\"Cursos\",\"Financeiro/Administrativo\"]"
 *  - string delimitada por vírgula/barra/ponto-e-vírgula: "Cursos, Financeiro"
 *  - fallback para o campo único user.sector
 */
export function extractUserSectors(
  user?: {
    setores?: string[] | string | null
    sector?: string | null
  } | null,
): string[] {
  if (!user) return []
  const result: string[] = []

  const appendSector = (raw: unknown) => {
    if (typeof raw !== 'string') return
    const trimmed = raw.trim()
    if (!trimmed) return

    // Se a string parece JSON array (ex: '["Cursos", "Financeiro"]')
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) {
          parsed.forEach((item) => appendSector(item))
          return
        }
      } catch {
        // não é JSON válido, segue como texto
      }
    }

    if (!result.includes(trimmed)) {
      result.push(trimmed)
    }
  }

  // Processa user.setores
  if (Array.isArray(user.setores)) {
    user.setores.forEach((s) => appendSector(s))
  } else if (typeof user.setores === 'string') {
    appendSector(user.setores)
  }

  // Processa user.sector
  if (user.sector && typeof user.sector === 'string') {
    appendSector(user.sector)
  }

  return result
}

/**
 * Verifica equivalência semântica e flexível entre dois nomes de setor.
 * Cobre:
 *  - Igualdade exata ou case-insensitive
 *  - Normalização sem acentos (contabil === contábil, gestão === gestao)
 *  - Setores compostos com barra: "Financeiro/Administrativo" casa com "Financeiro" e com "Administrativo"
 *  - Equivalência institucional direta: Administrativo <-> Financeiro
 *  - Resolução dinâmica via tabela sectors (sectorsList)
 */
export function isSectorMatch(
  sectorA?: string | null,
  sectorB?: string | null,
  sectorsList?: { name?: string; description?: string }[],
): boolean {
  if (!sectorA || !sectorB) return false

  const rawA = sectorA.trim()
  const rawB = sectorB.trim()
  if (!rawA || !rawB) return false

  const normA = normalizeSectorText(rawA)
  const normB = normalizeSectorText(rawB)

  // 1. Igualdade direta pós normalização de acentos/case
  if (normA === normB) return true

  // 2. Resolução dinâmica via display name (ex: Administrativo -> Financeiro)
  if (sectorsList && sectorsList.length > 0) {
    const dispA = normalizeSectorText(getSectorDisplayName(rawA, sectorsList))
    const dispB = normalizeSectorText(getSectorDisplayName(rawB, sectorsList))
    if (dispA && dispB && dispA === dispB) return true
    if (dispA && dispA === normB) return true
    if (dispB && normA === dispB) return true
  }

  // 3. Fallback estático de display name
  const staticDispA = normalizeSectorText(getSectorDisplayName(rawA))
  const staticDispB = normalizeSectorText(getSectorDisplayName(rawB))
  if (staticDispA && staticDispB && staticDispA === staticDispB) return true
  if (staticDispA && staticDispA === normB) return true
  if (staticDispB && normA === staticDispB) return true

  // 4. Quebra de barras (ex: "Financeiro/Administrativo" -> ["financeiro", "administrativo"])
  const partsA = rawA
    .split('/')
    .map((p) => normalizeSectorText(p))
    .filter(Boolean)
  const partsB = rawB
    .split('/')
    .map((p) => normalizeSectorText(p))
    .filter(Boolean)

  if (partsA.some((p) => partsB.includes(p) || p === normB)) return true
  if (partsB.some((p) => partsA.includes(p) || p === normA)) return true

  // 5. Equivalência clássica de domínio: Administrativo <-> Financeiro
  const isAdmFinA = normA.includes('administrativ') || normA.includes('financeir')
  const isAdmFinB = normB.includes('administrativ') || normB.includes('financeir')
  if (isAdmFinA && isAdmFinB) return true

  return false
}

/**
 * Verifica se um setor alvo (ex: setor da linha de WhatsApp) pertence à lista de setores do usuário.
 */
export function userMatchesSector(
  user:
    | {
        setores?: string[] | string | null
        sector?: string | null
      }
    | null
    | undefined,
  targetSector?: string | null,
  sectorsList?: { name?: string; description?: string }[],
): boolean {
  if (!targetSector) return false
  const userSectors = extractUserSectors(user)
  if (userSectors.length === 0) return false

  return userSectors.some((userSec) => isSectorMatch(userSec, targetSector, sectorsList))
}

/**
 * Formata o título ou display_name do número de WhatsApp para exibição.
 * Ex: "WhatsApp - Setor Administrativo" -> "WhatsApp - Setor Financeiro"
 */
export function formatWhatsAppDisplayName(
  displayName?: string,
  sector?: string,
  sectorsList?: { name?: string; description?: string }[],
): string {
  const resolvedSector = getSectorDisplayName(sector || 'Administrativo', sectorsList)
  if (!displayName) {
    return `WhatsApp - Setor ${resolvedSector}`
  }
  // Se o título contiver "Administrativo", substitui pela exibição dinâmica (ex: "Financeiro")
  if (/administrativo/i.test(displayName)) {
    return displayName.replace(/Administrativo/gi, resolvedSector)
  }
  return displayName
}

export function getSectorColor(sector: string) {
  const norm = (sector || '').trim().toLowerCase()
  switch (norm) {
    case 'marketing':
      return 'bg-purple-100 text-purple-700 border-purple-200'
    case 'ti':
    case 'tecnologia':
      return 'bg-emerald-100 text-emerald-700 border-emerald-200'
    case 'gestão':
    case 'gestao':
    case 'diretoria':
      return 'bg-indigo-100 text-indigo-700 border-indigo-200'
    case 'fiscal':
      return 'bg-amber-100 text-amber-700 border-amber-200'
    case 'contábil':
    case 'contabil':
      return 'bg-blue-100 text-blue-700 border-blue-200'
    case 'rh':
    case 'recursos humanos':
    case 'departamento pessoal':
      return 'bg-rose-100 text-rose-700 border-rose-200'
    case 'vendas':
    case 'comercial':
      return 'bg-orange-100 text-orange-700 border-orange-200'
    case 'financeiro':
      return 'bg-teal-100 text-teal-700 border-teal-200'
    case 'jurídico':
    case 'juridico':
      return 'bg-cyan-100 text-cyan-700 border-cyan-200'
    case 'operações':
    case 'operacoes':
      return 'bg-violet-100 text-violet-700 border-violet-200'
    default: {
      // Deterministic color palette for custom user-created sectors
      const palettes = [
        'bg-indigo-100 text-indigo-700 border-indigo-200',
        'bg-purple-100 text-purple-700 border-purple-200',
        'bg-emerald-100 text-emerald-700 border-emerald-200',
        'bg-sky-100 text-sky-700 border-sky-200',
        'bg-amber-100 text-amber-700 border-amber-200',
        'bg-rose-100 text-rose-700 border-rose-200',
        'bg-teal-100 text-teal-700 border-teal-200',
        'bg-orange-100 text-orange-700 border-orange-200',
      ]
      let hash = 0
      for (let i = 0; i < norm.length; i++) {
        hash = norm.charCodeAt(i) + ((hash << 5) - hash)
      }
      const index = Math.abs(hash) % palettes.length
      return palettes[index]
    }
  }
}

// ===========================================================================
// Prioridade de tarefas (Urgente / Alta / Média / Baixa)
// ===========================================================================

export interface TaskPriorityStyle {
  /** Classes do badge (padrão das badges existentes do tema) */
  badge: string
  /** Cor da barra lateral / marcador do cartão */
  marker: string
  /** Cor do texto (para uso em ícones, dots, etc.) */
  text: string
  /** Cor de fundo sutil (para o seletor / dropdown) */
  surface: string
  /** Cor bruta em hex (para style={{ color }} em SVGs e dots) */
  dot: string
  /** Rótulo legível do nível */
  label: string
  /** Descrição curta exibida no seletor */
  description: string
}

/** Visual por nível de prioridade — coerente com o tema escuro do quadro */
export const TASK_PRIORITY_STYLES: Record<string, TaskPriorityStyle> = {
  Urgente: {
    badge: 'bg-red-500/15 text-red-300 border border-red-500/40',
    marker: 'bg-red-500',
    text: 'text-red-300',
    surface: 'bg-red-500/10',
    dot: '#f87171',
    label: 'Urgente',
    description: 'Fazer agora',
  },
  Alta: {
    badge: 'bg-amber-500/15 text-amber-300 border border-amber-500/40',
    marker: 'bg-amber-500',
    text: 'text-amber-300',
    surface: 'bg-amber-500/10',
    dot: '#fbbf24',
    label: 'Alta',
    description: 'Assim que possível',
  },
  Média: {
    badge: 'bg-[#D4AF37]/15 text-[#E8C96A] border border-[#D4AF37]/40',
    marker: 'bg-[#D4AF37]',
    text: 'text-[#E8C96A]',
    surface: 'bg-[#D4AF37]/10',
    dot: '#D4AF37',
    label: 'Média',
    description: 'Fluxo normal',
  },
  Baixa: {
    badge: 'bg-slate-500/15 text-slate-300 border border-slate-500/40',
    marker: 'bg-slate-500',
    text: 'text-slate-300',
    surface: 'bg-slate-500/10',
    dot: '#94a3b8',
    label: 'Baixa',
    description: 'Pode esperar',
  },
}

export function getTaskPriorityStyle(priority?: string | null): TaskPriorityStyle {
  return TASK_PRIORITY_STYLES[priority || ''] || TASK_PRIORITY_STYLES['Média']
}

/** Peso para ordenação: maior = mais prioritário */
export function getTaskPriorityWeight(priority?: string | null): number {
  switch (priority) {
    case 'Urgente':
      return 4
    case 'Alta':
      return 3
    case 'Média':
      return 2
    case 'Baixa':
      return 1
    default:
      return 2 // tarefas sem campo assumem "Média"
  }
}

/**
 * Normaliza o nome do operador / atendente:
 * Legados como 'Natasha', 'Secretária IA' ou 'IA Infolegis' viram 'Íris'.
 */
export function normalizeOperatorName(rawName?: string, isAi?: boolean): string {
  if (isAi) return 'Íris'
  if (!rawName) return ''
  const trimmed = rawName.trim()
  const lower = trimmed.toLowerCase()
  if (
    lower === 'natasha' ||
    lower === 'íris' ||
    lower === 'iris' ||
    lower.includes('secretária ia') ||
    lower.includes('secretaria ia') ||
    lower.includes('ia infolegis') ||
    lower.includes('atendente virtual')
  ) {
    return 'Íris'
  }
  return trimmed
}

export interface ParsedMessageContent {
  operatorName?: string
  bodyText: string
  hasOperatorPrefix: boolean
}

/**
 * Faz o parse e normalização de mensagens com prefixo de atendente:
 * Trata tanto "[Kevylla]: mensagem" quanto "Kevylla: mensagem",
 * e normaliza nomes legados de IA ("Natasha", "Secretária IA") para "Íris".
 */
export function parseMessageText(
  rawText?: string,
  explicitOperatorName?: string,
  isAi?: boolean,
): ParsedMessageContent {
  let text = (rawText || '').trim()
  if (!text) {
    return { bodyText: '', hasOperatorPrefix: false }
  }

  // 0. Caso venha no formato WhatsApp markdown '*Nome*: texto' ou '*Nome:* texto'
  const waBoldPrefixMatch = text.match(/^\*([^*]+)\*:?\s*([\s\S]*)$/)
  if (waBoldPrefixMatch) {
    const rawOp = waBoldPrefixMatch[1].replace(/:$/, '').trim()
    const body = waBoldPrefixMatch[2]
    const normalizedOp = normalizeOperatorName(rawOp, isAi)
    return {
      operatorName: normalizedOp,
      bodyText: body,
      hasOperatorPrefix: true,
    }
  }

  // 1. Tentar casar padrão com colchetes: ^\[([^\]]+)\]:\s*([\s\S]*) ou sem os dois pontos: ^\[([^\]]+)\]\s*([\s\S]*)
  const bracketMatch = text.match(/^\[([^\]]+)\]:?\s*([\s\S]*)$/)
  if (bracketMatch) {
    const rawOp = bracketMatch[1].trim()
    const body = bracketMatch[2]
    const normalizedOp = normalizeOperatorName(rawOp, isAi)
    return {
      operatorName: normalizedOp,
      bodyText: body,
      hasOperatorPrefix: true,
    }
  }

  // 2. Se houver explicitOperatorName, checar se começa com ele (com ou sem dois pontos / asteriscos)
  if (explicitOperatorName) {
    const normExplicit = normalizeOperatorName(explicitOperatorName, isAi)
    const prefixes = [
      `*${normExplicit}*: `,
      `*${normExplicit}:* `,
      `*${explicitOperatorName}*: `,
      `*${explicitOperatorName}:* `,
      `${normExplicit}: `,
      `${explicitOperatorName}: `,
      `[${normExplicit}]: `,
      `[${explicitOperatorName}]: `,
    ]
    for (const p of prefixes) {
      if (text.startsWith(p)) {
        return {
          operatorName: normExplicit,
          bodyText: text.slice(p.length),
          hasOperatorPrefix: true,
        }
      }
    }
  }

  // 3. Checar se começa com "Íris: " ou "Natasha: " ou "Secretária IA: " ou "Atendente Virtual...: "
  const aiPrefixMatch = text.match(
    /^\*?(Íris|Iris|Natasha|Secretária IA|IA Infolegis|Atendente Virtual(?:\s*\([^)]*\))?)\*?:?\s*([\s\S]*)$/i,
  )
  if (aiPrefixMatch) {
    return {
      operatorName: 'Íris',
      bodyText: aiPrefixMatch[2],
      hasOperatorPrefix: true,
    }
  }

  // 4. Se o texto começar com um nome simples e dois pontos (ex: "Kevylla: olá")
  // Ignorar palavras como "Mensagem:", "Documento:", "Vídeo:", "Áudio:", "Foto:"
  const simplePrefixMatch = text.match(
    /^([A-Za-zÀ-ÖØ-öø-ÿ]{2,30}(?:\s+[A-Za-zÀ-ÖØ-öø-ÿ]{2,30})?):\s*([\s\S]*)$/,
  )
  if (simplePrefixMatch) {
    const rawOp = simplePrefixMatch[1].trim()
    const lowerOp = rawOp.toLowerCase()
    const reservedWords = [
      'mensagem',
      'documento',
      'vídeo',
      'video',
      'áudio',
      'audio',
      'foto',
      'contato',
      'figurinha',
      'reactionmessage',
    ]
    if (!reservedWords.includes(lowerOp)) {
      const body = simplePrefixMatch[2]
      const normalizedOp = normalizeOperatorName(rawOp, isAi)
      return {
        operatorName: normalizedOp,
        bodyText: body,
        hasOperatorPrefix: true,
      }
    }
  }

  // Fallback: se explicitOperatorName foi fornecido, o operador é ele, mesmo sem prefixo no texto
  const resolvedOp = explicitOperatorName
    ? normalizeOperatorName(explicitOperatorName, isAi)
    : isAi
      ? 'Íris'
      : undefined

  return {
    operatorName: resolvedOp,
    bodyText: text,
    hasOperatorPrefix: Boolean(resolvedOp),
  }
}

/**
 * Formata texto simples (sem colchetes) para pré-visualizações, truncados etc.
 * Ex: "Kevylla: mensagem"
 */
export function formatMessagePlainText(
  rawText?: string,
  explicitOperatorName?: string,
  isAi?: boolean,
): string {
  const parsed = parseMessageText(rawText, explicitOperatorName, isAi)
  if (parsed.hasOperatorPrefix && parsed.operatorName) {
    return `${parsed.operatorName}: ${parsed.bodyText}`
  }
  return parsed.bodyText || rawText || ''
}

/**
 * Formata um número de telefone com máscara DDI/DDD + número.
 * Trata formatos brasileiros (10 ou 11 dígitos, ou 12-13 com DDI 55)
 * e números gerais internacionais.
 * Exemplos:
 *  - "5561998765432" -> "+55 (61) 99876-5432"
 *  - "61998765432" -> "(61) 99876-5432"
 *  - "6133445566" -> "(61) 3344-5566"
 */
export function formatPhone(phone?: string | null): string {
  if (!phone) return ''
  const digits = String(phone).replace(/\D/g, '')
  if (!digits) return String(phone)

  // Brasil com DDI 55: celular de 11 dígitos (total 13) ex: 5561998765432
  if (digits.length === 13 && digits.startsWith('55')) {
    const ddd = digits.slice(2, 4)
    const part1 = digits.slice(4, 9)
    const part2 = digits.slice(9)
    return `+55 (${ddd}) ${part1}-${part2}`
  }

  // Brasil com DDI 55: fixo de 10 dígitos (total 12) ex: 556133445566
  if (digits.length === 12 && digits.startsWith('55')) {
    const ddd = digits.slice(2, 4)
    const part1 = digits.slice(4, 8)
    const part2 = digits.slice(8)
    return `+55 (${ddd}) ${part1}-${part2}`
  }

  // Brasil sem DDI: 11 dígitos (DDD + celular) ex: 61998765432
  if (digits.length === 11) {
    const ddd = digits.slice(0, 2)
    const part1 = digits.slice(2, 7)
    const part2 = digits.slice(7)
    return `(${ddd}) ${part1}-${part2}`
  }

  // Brasil sem DDI: 10 dígitos (DDD + fixo) ex: 6133445566
  if (digits.length === 10) {
    const ddd = digits.slice(0, 2)
    const part1 = digits.slice(2, 6)
    const part2 = digits.slice(6)
    return `(${ddd}) ${part1}-${part2}`
  }

  // Celular sem DDD (9 dígitos)
  if (digits.length === 9) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`
  }

  // Fixo sem DDD (8 dígitos)
  if (digits.length === 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4)}`
  }

  // Outros números internacionais
  if (digits.length > 11) {
    return `+${digits}`
  }

  return phone
}

export function getUrgencyStyle(urgency: string) {
  switch (urgency) {
    case 'Pouco Urgente':
      return {
        bg: 'bg-sky-50/70 hover:bg-sky-50',
        border: 'border-sky-200 hover:border-sky-300',
        badge: 'bg-sky-100 text-sky-800 border-sky-300',
        indicator: 'bg-sky-500',
        text: 'text-sky-700',
        accentBar: 'border-l-sky-500',
      }
    case 'Urgente':
      return {
        bg: 'bg-amber-50/70 hover:bg-amber-50',
        border: 'border-amber-200 hover:border-amber-300',
        badge: 'bg-amber-100 text-amber-800 border-amber-300',
        indicator: 'bg-amber-500',
        text: 'text-amber-700',
        accentBar: 'border-l-amber-500',
      }
    case 'Extremamente Urgente':
      return {
        bg: 'bg-rose-50/70 hover:bg-rose-50',
        border: 'border-rose-200 hover:border-rose-300',
        badge: 'bg-rose-100 text-rose-800 border-rose-300',
        indicator: 'bg-rose-600',
        text: 'text-rose-700',
        accentBar: 'border-l-rose-600',
      }
    default:
      return {
        bg: 'bg-white hover:bg-slate-50',
        border: 'border-slate-200 hover:border-slate-300',
        badge: 'bg-slate-100 text-slate-800 border-slate-300',
        indicator: 'bg-slate-400',
        text: 'text-slate-700',
        accentBar: 'border-l-slate-400',
      }
  }
}
