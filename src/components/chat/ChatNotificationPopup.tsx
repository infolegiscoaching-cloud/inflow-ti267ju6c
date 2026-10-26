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

  // Estilização diferenciada conforme o tipo
  // WhatsApp: Verde oficial (#25D366 / emerald), borda verde sutil, ícone WhatsApp
  // Chat Interno: Indigo / Violeta institucional, ícone de balão de mensagem interno
  const headerTheme = isWhatsApp
    ? {
        accentBorder: 'border-l-4 border-l-[#25D366]',
        headerBadgeBg:
          'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
        iconBg: 'bg-[#25D366] text-white shadow-sm',
        buttonClass:
          'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm focus:ring-emerald-500',
        dotColor: 'bg-emerald-500',
      }
    : {
        accentBorder: 'border-l-4 border-l-indigo-500',
        headerBadgeBg: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/20',
        iconBg: 'bg-indigo-600 text-white shadow-sm',
        buttonClass: 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm focus:ring-indigo-500',
        dotColor: 'bg-indigo-500',
      }

  return (
    <div
      role="alert"
      className={`relative w-84 sm:w-96 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xl overflow-hidden transition-all duration-200 transform translate-y-0 opacity-100 hover:shadow-emerald-500/10 dark:hover:shadow-indigo-500/10 ${headerTheme.accentBorder}`}
    >
      {/* Top Header estilo WhatsApp Web toast */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-slate-50/90 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${headerTheme.iconBg}`}
          >
            {isWhatsApp ? (
              <WhatsAppIcon className="w-3.5 h-3.5" />
            ) : (
              <MessageSquare className="w-3.5 h-3.5" />
            )}
          </div>
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
            {notification.title}
          </span>
          <span className={`w-2 h-2 rounded-full shrink-0 animate-pulse ${headerTheme.dotColor}`} />
        </div>

        <div className="flex items-center gap-1.5 shrink-0 ml-2">
          <span className="text-[10px] text-slate-400 font-mono">{notification.timestamp}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onDismiss(notification.id)
            }}
            aria-label="Fechar notificação"
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body com Avatar, Remetente em Negrito e Prévia */}
      <div
        onClick={() => onOpen(notification)}
        className="p-3.5 cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition flex items-start gap-3"
      >
        {/* Avatar ou Ícone do remetente */}
        <div className="shrink-0 mt-0.5 relative">
          <UserAvatar
            user={notification.sender || undefined}
            name={notification.senderName}
            avatarUrl={notification.avatarUrl || undefined}
            className="w-10 h-10 ring-2 ring-white dark:ring-slate-900 shadow-sm"
          />
          <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-white dark:bg-slate-900 flex items-center justify-center shadow-xs">
            {isWhatsApp ? (
              <div className="w-3 h-3 rounded-full bg-[#25D366] text-white flex items-center justify-center text-[7px] font-bold">
                W
              </div>
            ) : (
              <div className="w-3 h-3 rounded-full bg-indigo-500 text-white flex items-center justify-center text-[7px] font-bold">
                I
              </div>
            )}
          </div>
        </div>

        {/* Textos com remetente em negrito */}
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-1 mb-0.5">
            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
              {notification.senderName}
            </p>
            {notification.contactNumber && isWhatsApp && (
              <span className="text-[10px] text-slate-400 font-mono shrink-0">
                {notification.contactNumber}
              </span>
            )}
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed break-words font-normal">
            {notification.messageText || 'Nova mensagem recebida'}
          </p>

          {/* Rodapé interativo: Botão Abrir Conversa Direto */}
          <div className="mt-2.5 flex items-center justify-between pt-1">
            <span className="text-[10px] font-medium text-slate-400">
              Clique no popup para abrir
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onOpen(notification)
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition active:scale-95 ${headerTheme.buttonClass}`}
            >
              <span>Abrir conversa</span>
              <ArrowRight className="w-3 h-3" />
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

  // Mostrar até 4 notificações empilhadas no canto superior direito estilo WhatsApp Web
  const visible = notifications.slice(0, 4)

  return (
    <div
      aria-live="polite"
      className="fixed top-4 right-4 z-[9999] flex flex-col gap-2.5 max-w-sm pointer-events-auto"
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
