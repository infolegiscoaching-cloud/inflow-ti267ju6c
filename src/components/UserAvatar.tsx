import React from 'react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { getUserAvatarUrl, getInitials, getAvatarColor } from '@/lib/formatters'
import type { UserRecord } from '@/types'
import { cn } from '@/lib/utils'

export interface UserAvatarProps {
  /**
   * Registro completo do usuário ou objeto com { id, name, avatar }
   */
  user?: Partial<UserRecord> | null
  /**
   * Nome do usuário (usado se user não for fornecido ou para fallback)
   */
  name?: string
  /**
   * URL direta de imagem (caso já fornecida previamente)
   */
  avatarUrl?: string | null
  /**
   * Classes extras para o contêiner Avatar do Radix
   */
  className?: string
  /**
   * Classes extras para o AvatarFallback
   */
  fallbackClassName?: string
  /**
   * Tamanho das iniciais ou estilos inline
   */
  sizeClassName?: string
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  user,
  name,
  avatarUrl,
  className,
  fallbackClassName,
  sizeClassName,
}) => {
  const resolvedName = user?.name || name || 'Usuário'
  const resolvedUrl = avatarUrl !== undefined ? avatarUrl : getUserAvatarUrl(user as any)
  const initials = getInitials(resolvedName)
  const palette = getAvatarColor(resolvedName)

  return (
    <Avatar className={cn('shrink-0 relative overflow-hidden select-none', className)}>
      {resolvedUrl && (
        <AvatarImage src={resolvedUrl} alt={resolvedName} className="w-full h-full object-cover" />
      )}
      <AvatarFallback
        className={cn(
          'w-full h-full font-bold flex items-center justify-center transition-colors',
          palette.combined,
          fallbackClassName,
          sizeClassName,
        )}
      >
        {initials}
      </AvatarFallback>
    </Avatar>
  )
}
