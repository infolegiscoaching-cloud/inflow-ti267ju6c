import React from 'react'
import { normalizeOperatorName, parseMessageText } from '@/lib/formatters'

interface OutboundSenderProps {
  operatorName?: string
  isAi?: boolean
  className?: string
  fallbackName?: string
  suffix?: string
}

/**
 * Renderiza o nome do atendente/Íris sempre em negrito, sem colchetes,
 * dourado/esmeralda elegante no tema dark do Inflow.
 */
export const OutboundSenderBadge: React.FC<OutboundSenderProps> = ({
  operatorName,
  isAi,
  className = 'font-bold text-[#F8FAFC]',
  fallbackName = 'Atendente',
  suffix = ':',
}) => {
  const norm = isAi ? 'Íris' : normalizeOperatorName(operatorName) || fallbackName
  return (
    <strong className={className}>
      {norm}
      {suffix ? `${suffix} ` : ''}
    </strong>
  )
}

interface FormattedOutboundTextProps {
  rawText?: string
  explicitOperatorName?: string
  isAi?: boolean
  className?: string
  boldClassName?: string
}

/**
 * Renderiza uma mensagem completa outbound com o nome do remetente
 * sempre em negrito, sem colchetes, seguido do corpo do texto.
 */
export const FormattedOutboundText: React.FC<FormattedOutboundTextProps> = ({
  rawText,
  explicitOperatorName,
  isAi,
  className = 'whitespace-pre-wrap leading-relaxed select-text text-[13px] text-[#F3F4F6] pb-1',
  boldClassName = 'font-bold text-[#F8FAFC]',
}) => {
  const parsed = parseMessageText(rawText, explicitOperatorName, isAi)
  const op =
    parsed.operatorName ||
    (isAi ? 'Íris' : normalizeOperatorName(explicitOperatorName) || 'Atendente')

  return (
    <p className={className}>
      <strong className={boldClassName}>{op}: </strong>
      <span>{parsed.bodyText}</span>
    </p>
  )
}
