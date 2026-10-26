import React from 'react'
import { X, MessageSquare, ArrowRight } from 'lucide-react'
import { ChatNotificationItem } from '@/types'
import { UserAvatar } from '@/components/UserAvatar'

// Ícone SVG oficial do WhatsApp com detalhes limpos
function WhatsAppIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" className={className}>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.04 14.69 2 12.04 2M12.05 3.67C14.25 3.67 16.31 4.53 17.87 6.09C19.42 7.65 20.28 9.72 20.28 11.92C20.28 16.46 16.58 20.15 12.04 20.15C10.56 20.15 9.11 19.76 7.85 19L7.55 18.83L4.43 19.65L5.26 16.61L5.06 16.29C4.24 15 3.8 13.47 3.8 11.91C3.81 7.37 7.5 3.67 12.05 3.67M9.11 7.44C8.95 7.44 8.68 7.5 8.46 7.74C8.24 7.97 7.63 8.55 7.63 9.71C7.63 10.87 8.48 11.99 8.6 12.15C8.72 12.31 10.25 14.67 12.63 15.7C13.21 15.95 13.67 16.1 14.03 16.22C14.62 16.41 15.15 16.38 15.58 16.32C16.05 16.25 17.04 15.72 17.25 15.14C17.45 14.56 17.45 14.06 17.39 13.96C17.33 13.85 17.18 13.79 16.95 13.68C16.73 13.56 15.62 13.02 15.42 12.94C15.21 12.87 15.06 12.83 14.91 13.06C14.76 13.3 14.33 13.79 14.2 13.95C14.07 14.1 13.94 14.12 13.72 14C13.5 13.89 12.78 13.65 11.93 12.89C11.27 12.3 10.82 11.58 10.7 11.36C10.57 11.15 10.68 11.03 10.8 10.92C10.9 10.82 11.02 10.66 11.14 10.53C11.26 10.39 11.3 10.29 11.38 10.13C11.45 9.97 11.41 9.83 11.36 9.71C11.3 9.6 10.85 8.5 10.67 8.04C10.49 7.6 10.31 7.66 10.17 7.65C10.05 7.65 9.9 7.64 9.75 7.64L9.11 7.44Z" />
    </svg>
  )
}

interface SinglePopupProps {
  notification: ChatNotificationItem
  onOpen: (notif: ChatNotificationItem) => void
  onDismiss: (id: string) => void
}

const SingleNotificationPopup: React.FC<SinglePopupProps> = ({
  notification,
  onOpen,
  onDismiss,
}) => {
  const isWhatsApp = notification.sourceType === 'whatsapp'

  // Estilização diferenciada com alto contraste e glow característico:
  // WhatsApp: Verde oficial (#25D366), gradiente sutil, borda/esmaecimento verde, ícone com glow verde
  // Chat Interno: Índigo / Violeta vivo (#6366F1 / #8B5CF6), borda violeta, ícone com glow violeta
  const theme = isWhatsApp
    ? {
        cardBorder: 'border border-[#25D366]/40 hover:border-[#25D366]/70',
        cardGlow: 'shadow-[0_10px_30px_-5px_rgba(37,211,102,0.3)]',
        accentBar: 'border-l-4 border-l-[#25D366]',
        headerBg: 'bg-gradient-to-r from-[#0d2a1b] via-[#103822] to-[#0f172a]',
        headerBadgeText: 'text-[#25D366]',
        headerBadgeBg: 'bg-[#25D366]/15 border border-[#25D366]/30',
        iconBg: 'bg-[#25D366] text-white shadow-[0_0_12px_rgba(37,211,102,0.6)]',
        badgePill: 'bg-[#25D366] text-[#051a0e]',
        buttonClass:
          'bg-[#25D366] hover:bg-[#20bd5a] text-[#051a0e] font-bold shadow-[0_2px_8px_rgba(37,211,102,0.35)] focus:ring-[#25D366]',
        dotColor: 'bg-[#25D366] shadow-[0_0_8px_#25D366]',
        bodyHover: 'hover:bg-[#1a2332]/60',
        ringColor: 'ring-[#25D366]/50',
      }
    : {
        cardBorder: 'border border-indigo-500/40 hover:border-indigo-400/70',
        cardGlow: 'shadow-[0_10px_30px_-5px_rgba(99,102,241,0.3)]',
        accentBar: 'border-l-4 border-l-indigo-500',
        headerBg: 'bg-gradient-to-r from-[#1e1b4b] via-[#241a54] to-[#0f172a]',
        headerBadgeText: 'text-indigo-300',
        headerBadgeBg: 'bg-indigo-500/20 border border-indigo-500/40',
        iconBg: 'bg-indigo-600 text-white shadow-[0_0_12px_rgba(99,102,241,0.6)]',
        badgePill: 'bg-indigo-500 text-white',
        buttonClass:
          'bg-indigo-500 hover:bg-indigo-600 text-white font-bold shadow-[0_2px_8px_rgba(99,102,241,0.35)] focus:ring-indigo-400',
        dotColor: 'bg-indigo-400 shadow-[0_0_8px_#818cf8]',
        bodyHover: 'hover:bg-[#1e2235]/60',
        ringColor: 'ring-indigo-500/50',
      }

  return (
    <div
      role="alert"
      className={`relative w-84 sm:w-96 rounded-xl bg-[#11141c] text-[#F8FAFC] overflow-hidden transition-all duration-200 transform translate-y-0 opacity-100 ${theme.cardBorder} ${theme.cardGlow} ${theme.accentBar}`}
    >
      {/* Top Header com gradiente vivo e alto contraste */}
      <div
        className={`flex items-center justify-between px-3.5 py-2.5 ${theme.headerBg} border-b border-white/10`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${theme.iconBg}`}
          >
            {isWhatsApp ? (
              <WhatsAppIcon className="w-3.5 h-3.5" />
            ) : (
              <MessageSquare className="w-3.5 h-3.5 text-white" />
            )}
          </div>
          <span className="text-xs font-bold text-white tracking-wide truncate">
            {notification.title}
          </span>
          <span className={`w-2 h-2 rounded-full shrink-0 animate-pulse ${theme.dotColor}`} />
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-2">
          <span className="text-[11px] text-slate-300 font-mono font-medium">
            {notification.timestamp}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onDismiss(notification.id)
            }}
            aria-label="Fechar notificação"
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body com Avatar, Remetente em Branco Bold e Prévia legível */}
      <div
        onClick={() => onOpen(notification)}
        className={`p-3.5 cursor-pointer bg-[#11141c] ${theme.bodyHover} transition flex items-start gap-3`}
      >
        {/* Avatar ou Ícone do remetente */}
        <div className="shrink-0 mt-0.5 relative">
          <UserAvatar
            user={notification.sender || undefined}
            name={notification.senderName}
            avatarUrl={notification.avatarUrl || undefined}
            className={`w-10 h-10 ring-2 ${theme.ringColor} shadow-md`}
          />
          <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#11141c] flex items-center justify-center shadow-xs">
            {isWhatsApp ? (
              <div className="w-3.5 h-3.5 rounded-full bg-[#25D366] text-[#051a0e] flex items-center justify-center text-[8px] font-black">
                W
              </div>
            ) : (
              <div className="w-3.5 h-3.5 rounded-full bg-indigo-500 text-white flex items-center justify-center text-[8px] font-black">
                I
              </div>
            )}
          </div>
        </div>

        {/* Textos com remetente em branco negrito e prévia legível */}
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-1 mb-1">
            <p className="text-xs font-bold text-white tracking-tight truncate drop-shadow-xs">
              {notification.senderName}
            </p>
            {notification.contactNumber && isWhatsApp && (
              <span className="text-[11px] text-emerald-300 font-mono shrink-0 font-medium">
                {notification.contactNumber}
              </span>
            )}
          </div>

          <p className="text-xs text-slate-200 line-clamp-2 leading-relaxed break-words font-medium">
            {notification.messageText || 'Nova mensagem recebida'}
          </p>

          {/* Rodapé interativo: Botão Abrir Conversa Direto */}
          <div className="mt-3 flex items-center justify-between pt-1 border-t border-white/5">
            <span className="text-[10px] font-semibold text-slate-400">
              Clique no popup para abrir
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onOpen(notification)
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg transition active:scale-95 cursor-pointer ${theme.buttonClass}`}
            >
              <span>Abrir conversa</span>
              <ArrowRight className="w-3 h-3 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export interface ChatNotificationStackProps {
  notifications: ChatNotificationItem[]
  onOpen?: (target: ChatNotificationItem | string) => void
  onOpenConversation?: (notification: ChatNotificationItem) => void
  onDismiss: (id: string) => void
}
export const ChatNotificationStack: React.FC<ChatNotificationStackProps> = ({
  notifications,
  onOpen,
  onOpenConversation,
  onDismiss,
}) => {
  if (!notifications || notifications.length === 0) return null

  const handleOpen = (notif: ChatNotificationItem) => {
    if (onOpen) onOpen(notif)
    if (onOpenConversation) onOpenConversation(notif)
  }

  // Mostrar até 4 notificações empilhadas no canto inferior direito, de baixo para cima.
  // bottom-22 no mobile (para descolar da barra de navegação inferior/botão flutuante) e bottom-24 / md:bottom-24
  // garantindo que não sobreponha o botão flutuante da Íris (bottom-20 md:bottom-6 right-3 sm:right-6).
  const visible = notifications.slice(0, 4)

  return (
    <div
      aria-live="polite"
      className="fixed bottom-22 md:bottom-24 right-3 sm:right-6 z-50 flex flex-col-reverse gap-2.5 max-w-sm pointer-events-auto"
    >
      {visible.map((notif) => (
        <SingleNotificationPopup
          key={notif.id}
          notification={notif}
          onOpen={handleOpen}
          onDismiss={onDismiss}
        />
      ))}
    </div>
  )
}

export default ChatNotificationStack
