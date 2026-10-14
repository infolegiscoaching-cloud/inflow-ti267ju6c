import React, { useEffect, useState } from 'react'
import { X, MessageSquare } from 'lucide-react'
import { UserAvatar } from '@/components/UserAvatar'
import type { ChatNotificationItem } from '@/types'

interface ChatNotificationToastProps {
  notification: ChatNotificationItem
  onDismiss: (id: string) => void
  onOpen: (conversationId: string) => void
}

const SingleNotificationCard: React.FC<ChatNotificationToastProps> = ({
  notification,
  onDismiss,
  onOpen,
}) => {
  const [isEntering, setIsEntering] = useState(true)

  useEffect(() => {
    // End enter animation transition
    const frame = requestAnimationFrame(() => {
      setIsEntering(false)
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <div
      role="alert"
      aria-live="polite"
      onClick={() => onOpen(notification.conversationId)}
      className={`group relative pointer-events-auto w-full sm:w-84 max-w-[calc(100vw-24px)] bg-[#161922]/95 backdrop-blur-md rounded-2xl p-3.5 shadow-xl border border-white/10 hover:border-[#D4AF37]/40 hover:shadow-2xl transition-all duration-300 ease-out cursor-pointer select-none ring-1 ring-black/30 hover:translate-y-[-2px] ${
        isEntering ? 'opacity-0 translate-y-6 scale-95' : 'opacity-100 translate-y-0 scale-100'
      }`}
    >
      {/* Top accent highlight (green WhatsApp-like touch blended with Inflow indigo) */}
      <div className="absolute top-0 left-4 right-4 h-[2px] bg-gradient-to-r from-emerald-500 via-indigo-500 to-indigo-600 rounded-full opacity-80" />

      <div className="flex items-start gap-3">
        {/* Sender Avatar (Standard UserAvatar with initials or photo) */}
        <div className="relative shrink-0">
          <UserAvatar
            user={notification.sender}
            name={notification.senderName}
            avatarUrl={notification.senderAvatarUrl}
            className="w-10 h-10 ring-2 ring-emerald-500/20 shadow-xs"
            fallbackClassName="text-xs font-bold"
          />
          {/* Small WhatsApp style badge indicator */}
          <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-2 ring-white shadow-xs">
            <MessageSquare className="w-2.5 h-2.5" />
          </span>
        </div>

        {/* Content Body */}
        <div className="flex-1 min-w-0 pr-5">
          {/* Header: Sender Name + Timestamp */}
          <div className="flex items-center justify-between gap-1 mb-0.5">
            <h4 className="text-xs font-bold text-[#F8FAFC] truncate leading-snug group-hover:text-[#D4AF37] transition-colors">
              {notification.senderName}
            </h4>
            <span className="text-[10px] font-medium text-[#64748B] shrink-0">
              {notification.timestamp}
            </span>
          </div>

          {/* Subheader: Channel or Sector context tag */}
          {notification.conversationTitle && (
            <div className="flex items-center gap-1 mb-1">
              <span className="inline-block text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200/60 truncate max-w-[190px]">
                {notification.conversationType === 'channel' ? '#' : ''}
                {notification.conversationTitle}
              </span>
            </div>
          )}

          {/* Message Preview (Truncated to ~2 lines) */}
          <p className="text-xs text-[#94A3B8] line-clamp-2 leading-relaxed break-words font-normal">
            {notification.messageText}
          </p>
        </div>

        {/* Dismiss Button (X) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onDismiss(notification.id)
          }}
          aria-label="Fechar notificação"
          className="absolute top-2.5 right-2.5 p-1 rounded-full text-[#64748B] hover:text-[#F8FAFC] hover:bg-[#1B1F2A] transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Subtle indicator bar for auto-dismiss timer */}
      <div className="mt-2.5 h-1 w-full bg-[#0F111A] rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-emerald-500 to-indigo-500 rounded-full animate-progress"
          style={{
            animationDuration: '5.5s',
            animationTimingFunction: 'linear',
          }}
        />
      </div>
    </div>
  )
}

export interface ChatNotificationStackProps {
  notifications: ChatNotificationItem[]
  onDismiss: (id: string) => void
  onOpen: (conversationId: string) => void
}

export const ChatNotificationStack: React.FC<ChatNotificationStackProps> = ({
  notifications,
  onDismiss,
  onOpen,
}) => {
  if (!notifications || notifications.length === 0) return null

  // Display at most 3 items stacked vertically
  const visibleNotifications = notifications.slice(0, 3)

  return (
    <div
      aria-label="Notificações de novas mensagens"
      className="fixed bottom-20 md:bottom-24 right-3 sm:right-6 z-50 flex flex-col-reverse gap-2.5 pointer-events-none max-w-full"
    >
      {visibleNotifications.map((notification) => (
        <SingleNotificationCard
          key={notification.id}
          notification={notification}
          onDismiss={onDismiss}
          onOpen={onOpen}
        />
      ))}
    </div>
  )
}
