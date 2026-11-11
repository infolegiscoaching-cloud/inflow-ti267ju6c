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
  UploadCloud,
  FileUp,
  Pencil,
  Reply,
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
  onEditMessage?: (messageId: string, text: string) => Promise<void>
  onReplyMessage?: (text: string, files: File[] | undefined, replyToId: string) => Promise<void>
  onBackMobile?: () => void
}

export const ChatWindow: React.FC<ChatWindowProps> = ({
  conversation,
  messages,
  isLoadingMessages,
  onSendMessage,
  onEditMessage,
  onReplyMessage,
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
  const [isDraggingOver, setIsDraggingOver] = useState(false)
  const [filePreviews, setFilePreviews] = useState<Record<string, string>>({})
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [editingText, setEditingText] = useState('')
  const [replyingTo, setReplyingTo] = useState<ChatMessageRecord | null>(null)
  const [openMessageMenuId, setOpenMessageMenuId] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const dragCounterRef = useRef<number>(0)
  // Ref do contêiner raiz: usado para centralizar o painel de emojis sobre o campo
  const composerRef = useRef<HTMLDivElement>(null)

  const isChannel = conversation.type === 'channel'

  // Identify direct chat partner or participants
  const isDirectParticipant = Boolean(
    !isChannel &&
    conversation.participants &&
    currentUser &&
    conversation.participants.includes(currentUser.id),
  )

  // Desabilitar escrita apenas quando NÃO há permissão real de participação
  const canParticipate = Boolean(
    isChannel || isDirectParticipant || (currentUser?.role === 'gestor' && !isChannel),
  )
  const canGestorObserve = Boolean(
    currentUser?.role === 'gestor' && !isChannel && !isDirectParticipant,
  )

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

  const isSectorChannel =
    isChannel && Boolean(conversation.sector && conversation.sector.toLowerCase() !== 'geral')
  const isGeneralChannel =
    isChannel &&
    (!conversation.sector ||
      conversation.sector.toLowerCase() === 'geral' ||
      (conversation.title || '').toLowerCase().includes('geral'))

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

  // Rolar até a mensagem original ao clicar na citação (destaque breve)
  const scrollToMessage = (messageId: string) => {
    const el = document.getElementById(`chat-msg-${messageId}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.classList.add('ring-2', 'ring-[#D4AF37]/60')
      setTimeout(() => el.classList.remove('ring-2', 'ring-[#D4AF37]/60'), 1500)
    }
  }

  // Fechar menu de mensagem ao clicar fora
  useEffect(() => {
    if (!openMessageMenuId) return
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest('[data-message-menu]')) {
        setOpenMessageMenuId(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [openMessageMenuId])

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

  const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024 // 10MB
  const MAX_TOTAL_FILES = 5

  // Extensões de arquivos permitidos no chat do Inflow
  const ALLOWED_EXTENSIONS = [
    'jpg',
    'jpeg',
    'png',
    'gif',
    'webp',
    'svg',
    'bmp',
    'pdf',
    'doc',
    'docx',
    'xls',
    'xlsx',
    'csv',
    'txt',
    'zip',
    'rar',
    '7z',
    'ppt',
    'pptx',
  ]

  const isFileAllowed = (file: File) => {
    if (file.type.startsWith('image/')) return true
    const ext = file.name.split('.').pop()?.toLowerCase() || ''
    return ALLOWED_EXTENSIONS.includes(ext)
  }

  // Gerencia criação e liberação de Object URLs para prévia imediata de imagens selecionadas
  useEffect(() => {
    const urls: Record<string, string> = {}
    selectedFiles.forEach((file) => {
      if (file.type.startsWith('image/')) {
        const key = `${file.name}_${file.size}_${file.lastModified}`
        urls[key] = URL.createObjectURL(file)
      }
    })
    setFilePreviews(urls)

    return () => {
      Object.values(urls).forEach((url) => URL.revokeObjectURL(url))
    }
  }, [selectedFiles])

  // Função centralizada para validar e adicionar arquivos (botão do clipe, colar e arrastar/soltar)
  const addFiles = (filesToAdd: File[]) => {
    if (!filesToAdd || filesToAdd.length === 0) return

    const validFiles: File[] = []

    for (const file of filesToAdd) {
      if (!isFileAllowed(file)) {
        toast({
          title: 'Tipo de arquivo não suportado',
          description: `"${file.name}" não é um formato de arquivo suportado.`,
          variant: 'destructive',
        })
        continue
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        toast({
          title: 'Arquivo muito grande',
          description: `"${file.name}" excede o limite permitido de 10MB.`,
          variant: 'destructive',
        })
        continue
      }

      validFiles.push(file)
    }

    if (validFiles.length === 0) return

    setSelectedFiles((prev) => {
      const remainingSlots = MAX_TOTAL_FILES - prev.length
      if (remainingSlots <= 0) {
        toast({
          title: 'Limite de anexos atingido',
          description: `Você pode anexar no máximo ${MAX_TOTAL_FILES} arquivos por mensagem.`,
          variant: 'destructive',
        })
        return prev
      }

      if (validFiles.length > remainingSlots) {
        toast({
          title: 'Limite parcial de anexos',
          description: `Apenas os primeiros ${remainingSlots} arquivo(s) foram adicionados. Limite de ${MAX_TOTAL_FILES} por mensagem.`,
        })
      }

      const filesToAppend = validFiles.slice(0, remainingSlots)
      return [...prev, ...filesToAppend]
    })
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return
    const filesArray = Array.from(e.target.files)
    addFiles(filesArray)
    e.target.value = ''
  }

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index))
  }

  // Tratamento do evento colar (Paste: Ctrl+V / Cmd+V)
  const handlePaste = (e: React.ClipboardEvent) => {
    const clipboardData = e.clipboardData
    if (!clipboardData) return

    const filesFromItems: File[] = []

    // 1. Verificar itens do clipboard (especialmente útil para capturas de tela/imagens da memória)
    if (clipboardData.items && clipboardData.items.length > 0) {
      for (let i = 0; i < clipboardData.items.length; i++) {
        const item = clipboardData.items[i]
        if (item.kind === 'file') {
          const file = item.getAsFile()
          if (file) {
            // Se for screenshot sem nome específico, dar nome legível
            if (file.type.startsWith('image/') && (!file.name || file.name === 'image.png')) {
              const extension = file.type.split('/')[1] || 'png'
              const renamedFile = new File([file], `imagem_colada_${Date.now()}.${extension}`, {
                type: file.type,
                lastModified: Date.now(),
              })
              filesFromItems.push(renamedFile)
            } else {
              filesFromItems.push(file)
            }
          }
        }
      }
    }

    // 2. Se não pegou por items mas tem em clipboardData.files
    if (filesFromItems.length === 0 && clipboardData.files && clipboardData.files.length > 0) {
      filesFromItems.push(...Array.from(clipboardData.files))
    }

    // Se encontrou arquivo(s) colados, anexa e não deixa o texto sujar ou duplicar caso seja binário
    if (filesFromItems.length > 0) {
      // Se colou arquivo/imagem, prevenimos o comportamento padrão se não houver texto intencional digitado
      const hasPlainText = clipboardData.getData('text/plain')
      if (!hasPlainText || !hasPlainText.trim()) {
        e.preventDefault()
      }
      addFiles(filesFromItems)
      toast({
        title: 'Anexo adicionado da área de transferência',
        description: `${filesFromItems.length} arquivo(s) pronto(s) para visualização e envio.`,
      })
    }
  }

  // Handlers para Drag & Drop (arrastar e soltar do sistema operacional)
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    // Apenas acionar se houver arquivos sendo arrastados
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
      dragCounterRef.current += 1
      if (!isDraggingOver) {
        setIsDraggingOver(true)
      }
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy'
    }
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dragCounterRef.current -= 1
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0
      setIsDraggingOver(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dragCounterRef.current = 0
    setIsDraggingOver(false)

    if (!e.dataTransfer) return

    const droppedFiles: File[] = []
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      droppedFiles.push(...Array.from(e.dataTransfer.files))
    } else if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      for (let i = 0; i < e.dataTransfer.items.length; i++) {
        const item = e.dataTransfer.items[i]
        if (item.kind === 'file') {
          const file = item.getAsFile()
          if (file) droppedFiles.push(file)
        }
      }
    }

    if (droppedFiles.length > 0) {
      addFiles(droppedFiles)
      toast({
        title: 'Arquivo(s) adicionado(s)',
        description: `${droppedFiles.length} arquivo(s) pronto(s) para envio.`,
      })
      focusInput()
    }
  }

  const handleSelectEmoji = (emoji: string) => {
    setInputText((prev) => prev + emoji)
    textareaRef.current?.focus()
  }

  // Envia a resposta citando a mensagem original (relação reply_to no banco)
  const handleSendReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!replyingTo || isSending) return
    if (!inputText.trim() && selectedFiles.length === 0) return

    const textToSend = inputText.trim()
    const filesToSend = [...selectedFiles]
    const replyTargetId = replyingTo.id

    setInputText('')
    setSelectedFiles([])
    setIsSending(true)
    focusInput()

    try {
      await onReplyMessage?.(textToSend, filesToSend, replyTargetId)
      setReplyingTo(null)
      setTimeout(() => scrollToBottom(true), 100)
    } catch (err) {
      console.error('Error sending reply:', err)
      toast({
        title: 'Erro ao responder mensagem',
        description: 'Tente novamente.',
        variant: 'destructive',
      })
      setInputText(textToSend)
      setSelectedFiles(filesToSend)
    } finally {
      setIsSending(false)
      requestAnimationFrame(() => focusInput())
    }
  }

  // --- Editar mensagem (autor) ---
  const startEditing = (msg: ChatMessageRecord) => {
    setEditingMessageId(msg.id)
    setEditingText(msg.text || '')
    setOpenMessageMenuId(null)
    setTimeout(() => {
      const el = document.getElementById(`edit-input-${msg.id}`) as HTMLTextAreaElement | null
      if (el) {
        el.focus()
        el.setSelectionRange(el.value.length, el.value.length)
      }
    }, 50)
  }

  const cancelEditing = () => {
    setEditingMessageId(null)
    setEditingText('')
  }

  const saveEditing = async (msg: ChatMessageRecord) => {
    const trimmed = editingText.trim()
    if (!trimmed || !onEditMessage) {
      cancelEditing()
      return
    }
    try {
      await onEditMessage(msg.id, trimmed)
      cancelEditing()
    } catch (err) {
      console.error('Error editing message:', err)
      toast({
        title: 'Erro ao editar mensagem',
        description: 'Tente novamente.',
        variant: 'destructive',
      })
    }
  }

  // --- Responder mensagem (citação estilo WhatsApp) ---
  const startReplying = (msg: ChatMessageRecord) => {
    setReplyingTo(msg)
    setOpenMessageMenuId(null)
    setTimeout(() => {
      textareaRef.current?.focus()
    }, 50)
  }

  const cancelReplying = () => {
    setReplyingTo(null)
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
    <div
      ref={composerRef}
      className="flex flex-col h-full min-h-0 w-full bg-[#0B0C11] relative min-w-0 overflow-visible"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Overlay Drag and Drop com Identidade Visual Inflow (Tema escuro e destaque roxo/índigo) */}
      {isDraggingOver && (
        <div className="absolute inset-0 z-50 bg-[#0B0C11]/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center select-none animate-in fade-in-50 duration-150 pointer-events-none">
          <div className="w-20 h-20 rounded-3xl bg-[#D4AF37]/15 border-2 border-dashed border-[#D4AF37]/60 flex items-center justify-center text-[#D4AF37] mb-4 shadow-xl shadow-[#D4AF37]/20 animate-bounce">
            <UploadCloud className="w-10 h-10 text-[#D4AF37]" />
          </div>
          <h3 className="text-xl font-bold text-[#F8FAFC] tracking-tight mb-1">
            Solte os arquivos para anexar
          </h3>
          <p className="text-sm text-[#94A3B8] max-w-sm">
            Arraste imagens ou documentos (até 10MB por arquivo, máximo de 5 anexos)
          </p>
          <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0F111A] border border-[#D4AF37]/30 text-[#D4AF37] text-xs">
            <FileUp className="w-3.5 h-3.5" />
            <span>Compatível com fotos, PDFs, documentos e planilhas</span>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="px-4 py-3 bg-[#161922] border-b border-white/10 flex items-center justify-between shadow-xs shrink-0 w-full">
        <div className="flex items-center gap-3 min-w-0">
          {onBackMobile && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onBackMobile}
              className="md:hidden h-8 w-8 text-[#94A3B8] -ml-1"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
          )}

          {isChannel ? (
            <div className="w-10 h-10 rounded-xl bg-[#0F111A] text-[#D4AF37] flex items-center justify-center font-bold text-base shadow-sm ring-1 ring-white/10">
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
                className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#161922] ${
                  isOnline ? 'bg-emerald-500' : 'bg-[#475569]'
                }`}
                title={isOnline ? 'Online agora' : 'Offline'}
              />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#F8FAFC] truncate">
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
                  className="text-[9px] px-1.5 py-0 h-4 rounded font-semibold bg-amber-500/10 text-amber-400 border-amber-500/25 uppercase"
                >
                  Acompanhamento Gestão
                </Badge>
              )}

              {!isChannel && !isGestorObserving && partner?.role && (
                <Badge
                  variant="outline"
                  className={`text-[9px] px-1.5 py-0 h-4 rounded uppercase font-semibold ${
                    partner.role === 'gestor'
                      ? 'bg-amber-500/10 text-amber-400 border-amber-500/25'
                      : 'bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/25'
                  }`}
                >
                  {partner.role}
                </Badge>
              )}
            </div>

            <p className="text-[11px] text-[#94A3B8] truncate mt-0.5">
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
              showSearch ? 'bg-[#1B1F2A] text-[#D4AF37]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
            title="Buscar mensagens nesta conversa"
          >
            <Search className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* In-Chat Search Bar */}
      {showSearch && (
        <div className="px-4 py-2 bg-[#0F111A] border-b border-white/10 flex items-center gap-2 animate-in slide-in-from-top-2 shrink-0">
          <Search className="w-4 h-4 text-[#D4AF37]" />
          <Input
            placeholder="Filtrar mensagens nesta conversa..."
            value={searchInChat}
            onChange={(e) => setSearchInChat(e.target.value)}
            className="h-8 text-xs bg-[#0B0C11] border-white/10 text-[#F8FAFC] focus:ring-[#D4AF37]/50"
            autoFocus
          />
          {searchInChat && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setSearchInChat('')}
              className="h-7 w-7 text-[#64748B] hover:text-[#F8FAFC]"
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
            <div className="text-xs text-[#94A3B8] flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#D4AF37] animate-ping" />
              Carregando mensagens...
            </div>
          </div>
        ) : displayedMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-6 text-[#94A3B8] space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-[#0F111A] border border-white/10 flex items-center justify-center text-[#D4AF37]">
              <Sparkles className="w-6 h-6" />
            </div>
            {searchInChat ? (
              <p className="text-xs">Nenhuma mensagem encontrada para "{searchInChat}".</p>
            ) : (
              <>
                <p className="text-xs font-semibold text-[#F8FAFC]">Início da conversa</p>
                <p className="text-[11px] max-w-sm text-[#94A3B8]">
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
                      <div className="h-px w-8 sm:w-16 bg-gradient-to-r from-transparent to-white/20" />
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#161922] backdrop-blur-xs border border-white/10 shadow-2xs text-[11px] sm:text-xs font-semibold text-[#94A3B8] tracking-wide">
                        <Clock className="w-3 h-3 text-[#D4AF37] shrink-0" />
                        <span className="truncate">{dateDividerLabel}</span>
                      </div>
                      <div className="h-px w-8 sm:w-16 bg-gradient-to-l from-transparent to-white/20" />
                    </div>
                  </div>
                )}

                <div
                  id={`chat-msg-${msg.id}`}
                  className={`flex gap-3 items-end w-full ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  {!isMe && (
                    <UserAvatar
                      user={senderUser}
                      name={senderName}
                      className="w-8 h-8 mb-0.5 shrink-0 ring-1 ring-white/10"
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
                        <span className="text-[11px] font-bold text-[#F8FAFC]">{senderName}</span>
                        {senderRole === 'gestor' && (
                          <Badge
                            variant="outline"
                            className="text-[8px] px-1 py-0 h-3.5 bg-amber-500/10 text-amber-400 border-amber-500/25 font-semibold uppercase"
                          >
                            Gestor
                          </Badge>
                        )}
                        {senderUser?.sector && isChannel && (
                          <span className="text-[10px] text-[#64748B]">({senderUser.sector})</span>
                        )}
                      </div>
                    )}

                    {/* Menu editar/responder (autor pode editar; todos podem responder) */}
                    {isMe && onEditMessage ? (
                      <div className="relative self-end -mb-1" data-message-menu>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMessageMenuId(openMessageMenuId === msg.id ? null : msg.id)
                          }
                          className="w-6 h-6 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/10 transition-colors"
                          title="Editar mensagem"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {openMessageMenuId === msg.id && (
                          <div className="absolute right-0 bottom-7 z-30 min-w-[130px] rounded-xl border border-white/10 bg-[#161922] shadow-2xl py-1 overflow-hidden">
                            <button
                              type="button"
                              onClick={() => startEditing(msg)}
                              className="w-full flex items-center gap-2 px-3 py-2 text-[11px] text-[#F8FAFC] hover:bg-white/10 transition-colors text-left"
                            >
                              <Pencil className="w-3.5 h-3.5 text-[#D4AF37]" />
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => startReplying(msg)}
                              className="w-full flex items-center gap-2 px-3 py-2 text-[11px] text-[#F8FAFC] hover:bg-white/10 transition-colors text-left"
                            >
                              <Reply className="w-3.5 h-3.5 text-[#D4AF37]" />
                              Responder
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onReplyMessage && startReplying(msg)}
                        disabled={!onReplyMessage}
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/10 transition-colors ${
                          onReplyMessage ? '' : 'invisible'
                        }`}
                        title="Responder mensagem"
                      >
                        <Reply className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* Message Bubble */}
                    <div
                      className={`rounded-2xl px-4 py-2.5 text-xs sm:text-[13px] shadow-xs break-words relative leading-relaxed ${
                        isMe
                          ? 'bg-emerald-500/20 text-[#F8FAFC] border border-emerald-500/30 rounded-br-xs'
                          : 'bg-[#1B1F2A] text-[#F8FAFC] border border-white/10 rounded-bl-xs'
                      }`}
                    >
                      {/* Citação da mensagem original (resposta) */}
                      {msg.expand?.reply_to && (
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => scrollToMessage(msg.expand!.reply_to!.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') scrollToMessage(msg.expand!.reply_to!.id)
                          }}
                          className={`mb-1.5 flex items-stretch gap-2 rounded-lg px-2 py-1 cursor-pointer overflow-hidden ${
                            isMe
                              ? 'bg-emerald-500/25 hover:bg-emerald-500/35'
                              : 'bg-[#0F111A] hover:bg-white/10'
                          }`}
                        >
                          <div className="w-0.5 rounded-full bg-emerald-400/70 shrink-0 self-stretch" />
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold text-emerald-400/90 truncate">
                              {(() => {
                                const origSender =
                                  msg.expand.reply_to.expand?.sender ||
                                  allUsers.find((u) => u.id === msg.expand!.reply_to!.sender)
                                return (
                                  origSender?.name ||
                                  (msg.expand.reply_to.sender === currentUser?.id
                                    ? 'Você'
                                    : 'Colega')
                                )
                              })()}
                            </p>
                            <p className="text-[10px] text-[#94A3B8] truncate">
                              {msg.expand.reply_to.text ||
                                (msg.expand.reply_to.attachments?.length ? '📎 Anexo' : 'Mensagem')}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Edição inline da própria mensagem */}
                      {editingMessageId === msg.id ? (
                        <div className="w-full min-w-[220px] space-y-1.5">
                          <textarea
                            id={`edit-input-${msg.id}`}
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault()
                                saveEditing(msg)
                              }
                              if (e.key === 'Escape') cancelEditing()
                            }}
                            rows={2}
                            className="w-full text-xs bg-[#0B0C11] border border-[#D4AF37]/50 rounded-lg px-2.5 py-2 text-[#F8FAFC] resize-none outline-none focus:ring-2 focus:ring-[#D4AF37]/20 leading-relaxed custom-scrollbar"
                          />
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={cancelEditing}
                              className="px-2 py-1 rounded-md text-[10px] font-semibold text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/10 transition-colors"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => saveEditing(msg)}
                              disabled={!editingText.trim()}
                              className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors disabled:opacity-50"
                            >
                              Salvar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {/* Text content */}
                          {msg.text && (
                            <p className="whitespace-pre-wrap leading-relaxed select-text">
                              {msg.text}
                            </p>
                          )}
                        </>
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
                                    ? 'bg-emerald-500/30 hover:bg-emerald-500/40 text-[#F8FAFC]'
                                    : 'bg-[#0F111A] hover:bg-[#1B1F2A] text-[#F8FAFC] border border-white/10'
                                }`}
                              >
                                <FileIcon className="w-4 h-4 shrink-0 text-[#D4AF37]" />
                                <span className="text-[11px] font-medium truncate flex-1">
                                  {file}
                                </span>
                                <Download className="w-3.5 h-3.5 shrink-0 opacity-70" />
                              </a>
                            )
                          })}
                        </div>
                      )}

                      {/* Timestamp, checkmarks e indicador "editada" */}
                      <div
                        className={`flex items-center justify-end gap-1 mt-1 text-[9px] ${
                          isMe ? 'text-emerald-300/80' : 'text-[#64748B]'
                        }`}
                      >
                        {msg.is_edited && (
                          <span className="italic opacity-80" title="Mensagem editada">
                            editada
                          </span>
                        )}
                        <span>{timeFormatted}</span>
                        {isMe && <CheckCheck className="w-3 h-3 text-emerald-300/80" />}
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

      {/* Barra de prévia da resposta (citação estilo WhatsApp) */}
      {replyingTo && (
        <div className="px-3 sm:px-4 py-2 bg-[#0F111A] border-t border-white/10 shrink-0 w-full animate-in slide-in-from-bottom-2">
          <div className="flex items-stretch gap-2.5">
            <div className="w-1 rounded-full bg-emerald-500/80 shrink-0 self-stretch" />
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-bold text-emerald-400/90 truncate">
                {(() => {
                  const replySender =
                    replyingTo.expand?.sender || allUsers.find((u) => u.id === replyingTo.sender)
                  return (
                    replySender?.name || (replyingTo.sender === currentUser?.id ? 'Você' : 'Colega')
                  )
                })()}
              </p>
              <p className="text-[11px] text-[#94A3B8] truncate">
                {replyingTo.text || (replyingTo.attachments?.length ? '📎 Anexo' : 'Mensagem')}
              </p>
            </div>
            <button
              type="button"
              onClick={cancelReplying}
              className="w-6 h-6 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/10 transition-colors shrink-0 self-center"
              title="Cancelar resposta"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Selected Files Preview Bar with Immediate Thumbnail for Images */}
      {selectedFiles.length > 0 && (
        <div className="px-3 sm:px-4 py-2.5 bg-[#0F111A] border-t border-white/10 flex items-center gap-2.5 overflow-x-auto shrink-0 custom-scrollbar">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#D4AF37] shrink-0 select-none">
            <Paperclip className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Anexos ({selectedFiles.length}/5):</span>
          </div>

          {selectedFiles.map((file, idx) => {
            const isImg = file.type.startsWith('image/')
            const previewKey = `${file.name}_${file.size}_${file.lastModified}`
            const previewUrl = filePreviews[previewKey]

            return (
              <div
                key={idx}
                className="group relative flex items-center gap-2 pl-1.5 pr-2 py-1 bg-[#0B0C11] border border-[#D4AF37]/25 rounded-xl text-xs text-[#F8FAFC] shrink-0 shadow-2xs hover:shadow-xs transition-all"
              >
                {isImg && previewUrl ? (
                  <div
                    className="relative w-7 h-7 rounded-lg overflow-hidden shrink-0 border border-white/10 cursor-pointer group/img"
                    onClick={() => setSelectedImagePreview(previewUrl)}
                    title="Clique para visualizar a imagem"
                  >
                    <img
                      src={previewUrl}
                      alt={file.name}
                      className="w-full h-full object-cover group-hover/img:scale-110 transition-transform"
                    />
                  </div>
                ) : isImg ? (
                  <div className="w-7 h-7 rounded-lg bg-[#1B1F2A] text-[#D4AF37] flex items-center justify-center shrink-0">
                    <ImageIcon className="w-4 h-4" />
                  </div>
                ) : (
                  <div className="w-7 h-7 rounded-lg bg-[#1B1F2A] text-[#D4AF37] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                )}

                <div className="flex flex-col min-w-0 pr-1">
                  <span
                    className="truncate max-w-[130px] font-medium text-[#F8FAFC] text-[11px]"
                    title={file.name}
                  >
                    {file.name}
                  </span>
                  <span className="text-[9px] text-[#64748B]">
                    {(file.size / 1024 / 1024).toFixed(2)} MB
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => removeFile(idx)}
                  className="w-5 h-5 rounded-full flex items-center justify-center text-[#64748B] hover:text-rose-400 hover:bg-rose-500/10 transition-colors ml-0.5"
                  title="Remover anexo"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {/* Message Input Form */}
      <div className="p-2.5 sm:p-3.5 lg:p-4 bg-[#161922] border-t border-white/10 shrink-0 w-full">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (replyingTo) {
              handleSendReply()
            } else {
              handleSend()
            }
          }}
          className="flex items-end gap-1.5 sm:gap-2.5 w-full"
        >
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
              className="h-9 w-9 sm:h-10 sm:w-10 text-[#94A3B8] hover:text-[#D4AF37] hover:bg-[#1B1F2A] rounded-xl"
              title="Anexar arquivo ou imagem"
            >
              <Paperclip className="w-4 h-4 sm:w-5 sm:h-5" />
            </Button>

            <EmojiPicker
              onSelectEmoji={handleSelectEmoji}
              disabled={isSending}
              anchorRef={composerRef}
            />
          </div>

          {/* Text Input Area - Full flex-grow between attachments and send button */}
          <div className="flex-1 min-w-0">
            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={
                isGeneralChannel
                  ? `Mensagem no canal Geral (cole Ctrl+V ou arraste arquivos)...`
                  : isSectorChannel
                    ? `Mensagem no canal do setor ${conversation.sector} (cole Ctrl+V ou arraste arquivos)...`
                    : isGestorObserving
                      ? `Participar desta conversa (cole Ctrl+V ou arraste arquivos)...`
                      : `Mensagem para ${partner?.name || 'colega'} (cole Ctrl+V ou arraste arquivos)...`
              }
              style={{ overflowY: 'hidden' }}
              readOnly={!canParticipate}
              className="block w-full min-h-[50px] sm:min-h-[52px] max-h-44 leading-relaxed text-base sm:text-sm bg-[#0B0C11] border border-white/10 text-[#F8FAFC] focus:border-[#D4AF37]/60 focus:ring-2 focus:ring-[#D4AF37]/20 rounded-xl px-3.5 py-3 resize-none outline-none transition-all placeholder:text-[#64748B] custom-scrollbar"
            />
          </div>

          {/* Send Button */}
          <Button
            type="submit"
            disabled={
              isSending ||
              !canParticipate ||
              (!inputText.trim() && selectedFiles.length === 0) ||
              Boolean(editingMessageId)
            }
            className="h-[50px] sm:h-[52px] px-3.5 sm:px-5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shrink-0 font-bold shadow-sm shadow-emerald-600/20 transition-all disabled:opacity-50 flex items-center justify-center gap-1.5"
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
          <div className="relative max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl bg-[#161922] p-2 shadow-2xl border border-white/10">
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
