import React, { useState, useEffect, useRef } from 'react'
import {
  Send,
  Paperclip,
  Smile,
  Hash,
  User,
  Users,
  Search,
  X,
  FileText,
  Image as ImageIcon,
  Download,
  Building2,
  Shield,
  Clock,
  CheckCheck,
  Check,
  AlertCircle,
  FileIcon,
  Sparkles,
  ArrowLeft,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/context/AuthContext'
import { chatService } from '@/services/dataService'
import { getSectorColor, getMessageDayKey, formatChatDateDivider } from '@/lib/formatters'
import { UserAvatar } from '@/components/UserAvatar'
import { EmojiPicker } from './EmojiPicker'
import { useToast } from '@/hooks/use-toast'
import type { ChatConversationRecord, ChatMessageRecord, UserRecord } from '@/types'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface ChatWindowProps {
  conversation: ChatConversationRecord
  messages: ChatMessageRecord[]
  isLoadingMessages: boolean
  onSendMessage: (text?: string, files?: File[]) => Promise<void>
  onBackMobile?: () => void
}

export const ChatWindow: React.FC<ChatWindowProps> = ({
  conversation,
  messages,
  isLoadingMessages,
  onSendMessage,
  onBackMobile,
}) => {
  const { currentUser, allUsers, isUserOnline } = useAuth()
  const { toast } = useToast()
  const [inputText, setInputText] = useState('')
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [isSending, setIsSending] = useState(false)
  const [searchInChat, setSearchInChat] = useState('')
  const [showSearch, setShowSearch] = useState(false)
  const [selectedImagePreview, setSelectedImagePreview] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Auto-resize textarea to fit content comfortably up to max height without premature scrollbar
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    // Reset to auto to accurately measure scrollHeight when text is deleted
    el.style.height = 'auto'
    const scrollH = el.scrollHeight
    const newHeight = Math.min(Math.max(scrollH, 52), 180)
    el.style.height = `${newHeight}px`
    // Only show scrollbar if content exceeds max-height
    el.style.overflowY = scrollH > 180 ? 'auto' : 'hidden'
  }, [inputText])

  const isChannel = conversation.type === 'channel'

  // Identify direct chat partner or participants
  const isDirectParticipant = Boolean(
    !isChannel &&
    conversation.participants &&
    currentUser &&
    conversation.participants.includes(currentUser.id),
  )

  const partner: UserRecord | null = !isChannel
    ? allUsers.find((u) => {
        if (!conversation.participants) return false
        const otherId = conversation.participants.find((p) => p !== currentUser?.id)
        return u.id === otherId
      }) ||
      conversation.expand?.participants?.find((p) => p.id !== currentUser?.id) ||
      (conversation.participants && conversation.participants.length > 0
        ? allUsers.find((u) => u.id === conversation.participants?.[0]) || null
        : null)
    : null

  const participantsList =
    !isChannel && conversation.participants
      ? (conversation.participants
          .map((pid) => allUsers.find((u) => u.id === pid))
          .filter(Boolean) as UserRecord[])
      : []

  const isGestorObserving = Boolean(
    currentUser?.role === 'gestor' && !isChannel && !isDirectParticipant,
  )

  const directChatTitle = !isChannel
    ? isGestorObserving && participantsList.length >= 2
      ? `${participantsList[0].name} ↔ ${participantsList[1].name}`
      : partner?.name || 'Conversa Direta'
    : ''

  const isOnline = partner ? isUserOnline(partner.id) : false

  // Scroll to bottom on new message
  const scrollToBottom = (smooth = true) => {
    messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' })
  }

  useEffect(() => {
    scrollToBottom(false)
  }, [conversation.id, messages.length])

  // Manter foco no campo ao alternar ou carregar conversa
  useEffect(() => {
    const timer = setTimeout(() => {
      textareaRef.current?.focus()
    }, 100)
    return () => clearTimeout(timer)
  }, [conversation.id])

  const focusInput = () => {
    // Mantém o foco no textarea mesmo após atualizações de estado ou re-renders
    if (textareaRef.current) {
      textareaRef.current.focus()
    }
  }

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if ((!inputText.trim() && selectedFiles.length === 0) || isSending) return

    const textToSend = inputText.trim()
    const filesToSend = [...selectedFiles]

    setInputText('')
    setSelectedFiles([])
    setIsSending(true)

    // Garantir foco imediato logo após limpar o texto
    focusInput()

    try {
      await onSendMessage(textToSend, filesToSend)
      setTimeout(() => scrollToBottom(true), 100)
    } catch (err) {
      console.error('Error in send:', err)
      toast({
        title: 'Erro ao enviar mensagem',
        description: 'Tente novamente.',
        variant: 'destructive',
      })
      setInputText(textToSend)
      setSelectedFiles(filesToSend)
    } finally {
      setIsSending(false)
      // Restaurar o foco no campo após a conclusão do envio
      // usando requestAnimationFrame + setTimeout para cobrir updates de microtask e da lista em tempo real
      requestAnimationFrame(() => {
        focusInput()
      })
      setTimeout(() => {
        focusInput()
      }, 50)
      setTimeout(() => {
        focusInput()
      }, 150)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return
    const filesArray = Array.from(e.target.files)
    // Check max size 10MB per file
    const validFiles = filesArray.filter((file) => {
      if (file.size > 10 * 1024 * 1024) {
        toast({
          title: 'Arquivo muito grande',
          description: `${file.name} excede o limite de 10MB.`,
          variant: 'destructive',
        })
        return false
      }
      return true
    })
    setSelectedFiles((prev) => [...prev, ...validFiles].slice(0, 5))
    e.target.value = ''
  }

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index))
  }

  const handleSelectEmoji = (emoji: string) => {
    setInputText((prev) => prev + emoji)
    textareaRef.current?.focus()
  }

  // Filter messages in chat by search
  const displayedMessages = messages.filter((msg) => {
    if (!searchInChat.trim()) return true
    const term = searchInChat.toLowerCase()
    return (
      msg.text?.toLowerCase().includes(term) ||
      msg.expand?.sender?.name?.toLowerCase().includes(term)
    )
  })

  // Format message time
  const formatMessageTimestamp = (dateStr: string) => {
    try {
      const isoString = dateStr.includes('T')
        ? dateStr
        : dateStr.replace(' ', 'T') + (dateStr.endsWith('Z') ? '' : 'Z')
      const date = parseISO(isoString)
      return format(date, 'HH:mm', { locale: ptBR })
    } catch {
      return ''
    }
  }
  const isImageFile = (filename: string) => {
    const ext = filename.split('.').pop()?.toLowerCase()
    return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext || '')
  }

  return (
    <div className="flex flex-col h-full min-h-0 w-full bg-slate-50 relative min-w-0 overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between shadow-xs shrink-0 w-full">
        <div className="flex items-center gap-3 min-w-0">
          {onBackMobile && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onBackMobile}
              className="md:hidden h-8 w-8 text-slate-600 -ml-1"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
          )}

          {isChannel ? (
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-indigo-400 flex items-center justify-center font-bold text-base shadow-sm ring-1 ring-slate-800">
              <Hash className="w-5 h-5" />
            </div>
          ) : (
            <div className="relative">
              <UserAvatar
                user={partner}
                name={partner?.name}
                className="w-10 h-10 ring-2 ring-indigo-500/20"
                fallbackClassName="text-xs font-bold"
              />
              <span
                className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${
                  isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
                title={isOnline ? 'Online agora' : 'Offline'}
              />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 truncate">
                {isChannel ? conversation.title || `Canal ${conversation.sector}` : directChatTitle}
              </h2>

              {isChannel && conversation.sector && (
                <Badge
                  variant="outline"
                  className={`text-[9px] px-1.5 py-0 h-4 rounded font-semibold ${getSectorColor(
                    conversation.sector,
                  )}`}
                >
                  {conversation.sector}
                </Badge>
              )}

              {!isChannel && partner?.sector && (
                <Badge
                  variant="outline"
                  className={`text-[9px] px-1.5 py-0 h-4 rounded font-semibold ${getSectorColor(
                    partner.sector,
                  )}`}
                >
                  {partner.sector}
                </Badge>
              )}

              {isGestorObserving && (
                <Badge
                  variant="outline"
                  className="text-[9px] px-1.5 py-0 h-4 rounded font-semibold bg-amber-500/10 text-amber-800 border-amber-300 uppercase"
                >
                  Acompanhamento Gestão
                </Badge>
              )}

              {!isChannel && !isGestorObserving && partner?.role && (
                <Badge
                  variant="outline"
                  className={`text-[9px] px-1.5 py-0 h-4 rounded uppercase font-semibold ${
                    partner.role === 'gestor'
                      ? 'bg-amber-500/15 text-amber-800 border-amber-300'
                      : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  }`}
                >
                  {partner.role}
                </Badge>
              )}
            </div>

            <p className="text-[11px] text-slate-500 truncate mt-0.5">
              {isChannel
                ? conversation.description || `Canal de alinhamento do setor ${conversation.sector}`
                : isGestorObserving
                  ? `Visualização de gestor entre ${participantsList.map((p) => p.name).join(' e ')}`
                  : isOnline
                    ? '🟢 Online agora • Disponível para mensagens'
                    : `⚪ Offline • Setor: ${partner?.sector || 'Geral'}`}
            </p>
          </div>
        </div>

        {/* Search in chat toggle */}
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => {
              setShowSearch(!showSearch)
              if (showSearch) setSearchInChat('')
            }}
            className={`h-8 w-8 rounded-lg ${
              showSearch ? 'bg-indigo-50 text-indigo-600' : 'text-slate-500 hover:text-slate-800'
            }`}
            title="Buscar mensagens nesta conversa"
          >
            <Search className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* In-Chat Search Bar */}
      {showSearch && (
        <div className="px-4 py-2 bg-indigo-50/70 border-b border-indigo-100 flex items-center gap-2 animate-in slide-in-from-top-2 shrink-0">
          <Search className="w-4 h-4 text-indigo-500" />
          <Input
            placeholder="Filtrar mensagens nesta conversa..."
            value={searchInChat}
            onChange={(e) => setSearchInChat(e.target.value)}
            className="h-8 text-xs bg-white border-indigo-200 focus:ring-indigo-400"
            autoFocus
          />
          {searchInChat && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setSearchInChat('')}
              className="h-7 w-7 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      )}

      {/* Messages List Area */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5 lg:p-6 space-y-4 custom-scrollbar w-full">
        {isLoadingMessages ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-xs text-slate-400 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-indigo-600 animate-ping" />
              Carregando mensagens...
            </div>
          </div>
        ) : displayedMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-6 text-slate-400 space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-500">
              <Sparkles className="w-6 h-6" />
            </div>
            {searchInChat ? (
              <p className="text-xs">Nenhuma mensagem encontrada para "{searchInChat}".</p>
            ) : (
              <>
                <p className="text-xs font-semibold text-slate-700">Início da conversa</p>
                <p className="text-[11px] max-w-sm text-slate-400">
                  {isChannel
                    ? `Este é o início do canal #${conversation.title || conversation.sector}. Envie uma mensagem para alinhar com o setor!`
                    : `Este é o início da sua conversa privada com ${partner?.name || 'o colega'}.`}
                </p>
              </>
            )}
          </div>
        ) : (
          displayedMessages.map((msg, index) => {
            const isMe = msg.sender === currentUser?.id
            const senderUser = msg.expand?.sender || allUsers.find((u) => u.id === msg.sender)
            const senderName = senderUser?.name || (isMe ? 'Você' : 'Colega')
            const senderRole = senderUser?.role
            const timeFormatted = formatMessageTimestamp(msg.created)

            // Date separator check: show header when this message starts a new day
            const currentDayKey = getMessageDayKey(msg.created)
            const prevMsg = index > 0 ? displayedMessages[index - 1] : null
            const prevDayKey = prevMsg ? getMessageDayKey(prevMsg.created) : null
            const isNewDay = index === 0 || currentDayKey !== prevDayKey
            const dateDividerLabel = isNewDay ? formatChatDateDivider(msg.created) : null

            return (
              <React.Fragment key={msg.id}>
                {isNewDay && dateDividerLabel && (
                  <div className="flex items-center justify-center my-3 sm:my-4 select-none">
                    <div className="flex items-center gap-2 max-w-full px-2">
                      <div className="h-px w-8 sm:w-16 bg-gradient-to-r from-transparent to-slate-300" />
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 backdrop-blur-xs border border-slate-200/90 shadow-2xs text-[11px] sm:text-xs font-semibold text-slate-600 tracking-wide ring-1 ring-slate-900/5">
                        <Clock className="w-3 h-3 text-indigo-500 shrink-0" />
                        <span className="truncate">{dateDividerLabel}</span>
                      </div>
                      <div className="h-px w-8 sm:w-16 bg-gradient-to-l from-transparent to-slate-300" />
                    </div>
                  </div>
                )}

                <div
                  className={`flex gap-3 items-end w-full ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  {!isMe && (
                    <UserAvatar
                      user={senderUser}
                      name={senderName}
                      className="w-8 h-8 mb-0.5 shrink-0 ring-1 ring-slate-200"
                      fallbackClassName="text-[10px] font-bold"
                    />
                  )}

                  <div
                    className={`max-w-[88%] sm:max-w-[80%] md:max-w-[75%] lg:max-w-[70%] space-y-1 ${
                      isMe ? 'items-end' : 'items-start'
                    }`}
                  >
                    {/* Sender Name & Role (Shown for others or in channels) */}
                    {!isMe && (
                      <div className="flex items-center gap-1.5 px-1">
                        <span className="text-[11px] font-bold text-slate-700">{senderName}</span>
                        {senderRole === 'gestor' && (
                          <Badge
                            variant="outline"
                            className="text-[8px] px-1 py-0 h-3.5 bg-amber-500/10 text-amber-700 border-amber-300 font-semibold uppercase"
                          >
                            Gestor
                          </Badge>
                        )}
                        {senderUser?.sector && isChannel && (
                          <span className="text-[10px] text-slate-400">({senderUser.sector})</span>
                        )}
                      </div>
                    )}

                    {/* Message Bubble */}
                    <div
                      className={`rounded-2xl px-4 py-2.5 text-xs sm:text-[13px] shadow-xs break-words relative leading-relaxed ${
                        isMe
                          ? 'bg-indigo-600 text-white rounded-br-xs shadow-indigo-600/10'
                          : 'bg-white text-slate-800 border border-slate-200/80 rounded-bl-xs shadow-slate-200/50'
                      }`}
                    >
                      {/* Text content */}
                      {msg.text && (
                        <p className="whitespace-pre-wrap leading-relaxed select-text">
                          {msg.text}
                        </p>
                      )}

                      {/* Attachments */}
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mt-2 space-y-2">
                          {msg.attachments.map((file, fIdx) => {
                            const fileUrl = chatService.getFileUrl(msg, file)
                            const isImg = isImageFile(file)

                            return isImg ? (
                              <div
                                key={fIdx}
                                className="overflow-hidden rounded-xl border border-black/10 max-w-sm group cursor-pointer relative"
                                onClick={() => setSelectedImagePreview(fileUrl)}
                              >
                                <img
                                  src={fileUrl}
                                  alt="Anexo de imagem"
                                  className="max-h-60 w-full object-cover group-hover:scale-105 transition-transform duration-200"
                                  loading="lazy"
                                />
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                                  <span className="opacity-0 group-hover:opacity-100 bg-black/70 text-white text-[10px] font-semibold px-2 py-1 rounded-md transition-opacity">
                                    Clique para ampliar
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <a
                                key={fIdx}
                                href={fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                download
                                className={`flex items-center gap-2.5 p-2 rounded-xl transition-colors ${
                                  isMe
                                    ? 'bg-indigo-700/80 hover:bg-indigo-700 text-white'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                                }`}
                              >
                                <FileIcon className="w-4 h-4 shrink-0 text-indigo-400" />
                                <span className="text-[11px] font-medium truncate flex-1">
                                  {file}
                                </span>
                                <Download className="w-3.5 h-3.5 shrink-0 opacity-70" />
                              </a>
                            )
                          })}
                        </div>
                      )}

                      {/* Timestamp & checkmarks */}
                      <div
                        className={`flex items-center justify-end gap-1 mt-1 text-[9px] ${
                          isMe ? 'text-indigo-200' : 'text-slate-400'
                        }`}
                      >
                        <span>{timeFormatted}</span>
                        {isMe && <CheckCheck className="w-3 h-3 text-indigo-200" />}
                      </div>
                    </div>
                  </div>
                </div>
              </React.Fragment>
            )
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Selected Files Preview Bar */}
      {selectedFiles.length > 0 && (
        <div className="px-4 py-2 bg-indigo-50 border-t border-indigo-100 flex items-center gap-2 overflow-x-auto shrink-0">
          <span className="text-[11px] font-bold text-indigo-900 shrink-0">
            Anexos ({selectedFiles.length}):
          </span>
          {selectedFiles.map((file, idx) => (
            <div
              key={idx}
              className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-indigo-200 rounded-lg text-xs text-slate-700 shrink-0 shadow-xs"
            >
              {file.type.startsWith('image/') ? (
                <ImageIcon className="w-3.5 h-3.5 text-indigo-500" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-indigo-500" />
              )}
              <span className="truncate max-w-[120px]">{file.name}</span>
              <button
                type="button"
                onClick={() => removeFile(idx)}
                className="text-slate-400 hover:text-rose-500 ml-1"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Message Input Form */}
      <div className="p-2.5 sm:p-3.5 lg:p-4 bg-white border-t border-slate-200 shrink-0 w-full">
        <form onSubmit={handleSend} className="flex items-end gap-1.5 sm:gap-2.5 w-full">
          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.zip,.txt"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* Left Action Buttons: Attachment & Emoji Picker */}
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 pb-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSending}
              className="h-9 w-9 sm:h-10 sm:w-10 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl"
              title="Anexar arquivo ou imagem"
            >
              <Paperclip className="w-4 h-4 sm:w-5 sm:h-5" />
            </Button>

            <EmojiPicker onSelectEmoji={handleSelectEmoji} disabled={isSending} />
          </div>

          {/* Text Input Area - Full flex-grow between attachments and send button */}
          <div className="flex-1 min-w-0">
            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isChannel
                  ? `Enviar mensagem no canal #${conversation.title || conversation.sector}...`
                  : isGestorObserving
                    ? `Participar ou enviar mensagem nesta conversa...`
                    : `Enviar mensagem para ${partner?.name || 'colega'}...`
              }
              style={{ overflowY: 'hidden' }}
              className="block w-full min-h-[50px] sm:min-h-[52px] max-h-44 leading-relaxed text-base sm:text-sm bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 rounded-xl px-3.5 py-3 resize-none outline-none transition-all placeholder:text-slate-400 custom-scrollbar"
            />
          </div>

          {/* Send Button */}
          <Button
            type="submit"
            disabled={isSending || (!inputText.trim() && selectedFiles.length === 0)}
            className="h-[50px] sm:h-[52px] px-3.5 sm:px-5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shrink-0 font-bold shadow-sm shadow-indigo-600/20 transition-all disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            <Send className="w-4 h-4" />
            <span className="hidden md:inline text-xs sm:text-sm font-semibold">
              {isSending ? 'Enviando...' : 'Enviar'}
            </span>
          </Button>
        </form>
      </div>

      {/* Image Preview Modal */}
      {selectedImagePreview && (
        <div
          className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          onClick={() => setSelectedImagePreview(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl bg-slate-900 p-2 shadow-2xl">
            <button
              type="button"
              onClick={() => setSelectedImagePreview(null)}
              className="absolute top-4 right-4 bg-black/60 text-white p-2 rounded-full hover:bg-black/90 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={selectedImagePreview}
              alt="Visualização do anexo"
              className="max-h-[85vh] w-auto max-w-full rounded-xl object-contain mx-auto"
            />
          </div>
        </div>
      )}
    </div>
  )
}
