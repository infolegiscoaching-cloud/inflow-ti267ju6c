import React, { useState, useEffect, useRef } from 'react'
import {
  Send,
  Phone,
  User,
  ShieldAlert,
  Search,
  MessageSquare,
  MessageSquarePlus,
  Clock,
  Check,
  CheckCheck,
  AlertCircle,
  RefreshCw,
  PhoneCall,
  UserCheck,
  Bot,
  Flame,
  Paperclip,
  Smile,
  Mic,
  MoreVertical,
  ArrowLeft,
  Calendar,
  Users,
  Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { UserAvatar } from '@/components/UserAvatar'
import { useToast } from '@/hooks/use-toast'
import pb from '@/lib/pocketbase/client'
import { useRealtime } from '@/hooks/use-realtime'
import { whatsappService } from '@/services/dataService'
import {
  normalizeOperatorName,
  parseMessageText,
  getMessageDayKey,
  formatChatDateDivider,
  getAvatarColor,
  getInitials,
  formatMessageSummary,
  getSectorDisplayName,
  formatWhatsAppDisplayName,
} from '@/lib/formatters'
import { useAuth } from '@/context/AuthContext'
import { OutboundSenderBadge } from '@/components/commercial/OutboundSenderBadge'
import { ChatMediaAttachment } from '@/components/commercial/ChatMediaAttachment'
import { ContactCardBubble, parseVCardFromMessage } from '@/components/commercial/ContactCardBubble'
import { WhatsAppEmojiPicker } from './WhatsAppEmojiPicker'
import { WhatsAppNewChatInput } from './WhatsAppNewChatInput'
import { Reply, X, Contact } from 'lucide-react'
import type {
  WhatsAppNumberRecord,
  WhatsAppAssignmentRecord,
  WhatsAppMessageRecord,
  UserRecord,
} from '@/types'

// Grupo do WhatsApp vindo da busca unificada de contatos (hook contacts-search)
interface WhatsAppGroupContact {
  group_jid: string
  group_name: string
}

interface WhatsAppChatViewProps {
  selectedNumber: WhatsAppNumberRecord
  activeAssignments: WhatsAppAssignmentRecord[]
  currentUser: UserRecord | null
  isGestor: boolean
  onOpenConfig: () => void
  onOpenAssign: () => void
  initialContactNumber?: string | null
}

export const WhatsAppChatView: React.FC<WhatsAppChatViewProps> = ({
  selectedNumber,
  activeAssignments,
  currentUser,
  isGestor,
  onOpenConfig,
  onOpenAssign,
  initialContactNumber,
}) => {
  const { toast } = useToast()
  const { allSectors, waUnreadCounts, markWhatsAppConversationAsRead } = useAuth()
  const [messages, setMessages] = useState<WhatsAppMessageRecord[]>([])
  const [loading, setLoading] = useState(false)
  // Paginação do espelho (confiabilidade): abre com as últimas ~50 mensagens do
  // contato e traz as antigas só quando o usuário rola para cima no container.
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [hasMoreMessages, setHasMoreMessages] = useState(false)
  const oldestCursorRef = useRef<string | undefined>(undefined)
  const paginationContactRef = useRef<string | null>(null)
  // Ref do "ancorinho": mensagens antigas inseridas no topo deslocam o conteúdo;
  // guardo o height ANTES e ajusto o scrollTop DEPOIS para o espelho não "pular".
  const preserveScrollRef = useRef<{ prevHeight: number } | null>(null)
  const [selectedContact, setSelectedContact] = useState<string | null>(
    initialContactNumber || null,
  )
  const selectedContactRef = useRef<string | null>(initialContactNumber || null)
  const lastActiveNumberIdRef = useRef<string>(selectedNumber.id)
  const prevContactForScrollRef = useRef<string | null>(null)
  const prevMessagesCountRef = useRef<number>(0)
  const scrollContainerRef = useRef<HTMLDivElement>(null)

  const [customContactNames, setCustomContactNames] = useState<Record<string, string>>({})
  const [isNewChatOpen, setIsNewChatOpen] = useState(false)
  // Grupos do WhatsApp monitorados pela linha (vinham do hook contacts-search; fallback para mensagens)
  const [groupContacts, setGroupContacts] = useState<WhatsAppGroupContact[]>([])
  const [messageInput, setMessageInput] = useState('')
  const [sending, setSending] = useState(false)
  // Trava single-flight de envio: ref síncrona impede que um segundo evento
  // (Enter repetido, duplo-clique no botão, submit + Enter) dispare um segundo
  // POST antes do primeiro concluir — causa de mensagens DUPLICADAS no cliente.
  const isSendingRef = useRef(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [isTestModeSending, setIsTestModeSending] = useState(false)
  // Estado de citação/resposta para a mensagem selecionada
  const [replyingToMessage, setReplyingToMessage] = useState<WhatsAppMessageRecord | null>(null)
  // Destaque temporário ao clicar numa citação (rola até a mensagem original)
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null)
  const highlightTimerRef = useRef<number | null>(null)
  const [uploadingAttachment, setUploadingAttachment] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Indicador apenas VISUAL (banner amarelo). NÃO é usado como gate de envio:
  // o despacho externo SEMPRE tenta via /backend/v1/whatsapp/send — o backend
  // resolve as credenciais (campos do número + env vars EVOLUTION_*) e responde
  // com o erro real caso a linha não tenha integração ativa.
  const showsIntegrationBanner = Boolean(
    (selectedNumber.evolution_server_url && selectedNumber.evolution_api_key) ||
    (selectedNumber.access_token && selectedNumber.phone_number_id),
  )

  // Identificar se o usuário atual está alocado neste número
  const myAssignment = activeAssignments.find((a) => a.user === currentUser?.id)
  const currentOperatorName = normalizeOperatorName(
    myAssignment?.operator_name || currentUser?.name || 'Operador',
  )
  const isAuthorizedToSendMessage = isGestor || Boolean(myAssignment)

  // A conversa selecionada é um grupo do WhatsApp (@g.us / @lid)?
  const isSelectedContactGroup = Boolean(selectedContact && /@(g\.us|lid)$/i.test(selectedContact))

  // Mantém a ref sincronizada com o estado selecionado
  const changeSelectedContact = (contact: string | null) => {
    selectedContactRef.current = contact
    setSelectedContact(contact)
    setReplyingToMessage(null)
  }

  // Se trocar o número do WhatsApp (setor diferente), reseta a seleção
  useEffect(() => {
    if (lastActiveNumberIdRef.current !== selectedNumber.id) {
      lastActiveNumberIdRef.current = selectedNumber.id
      changeSelectedContact(initialContactNumber || null)
    }
  }, [selectedNumber.id, initialContactNumber])

  // Se initialContactNumber mudar externamente, adota
  useEffect(() => {
    if (initialContactNumber) {
      changeSelectedContact(initialContactNumber)
    }
  }, [initialContactNumber])

  // Se o usuário ainda não tiver nenhum contato selecionado (primeira carga),
  // seleciona a conversa com atividade mais recente a partir da última mensagem.
  const autoSelectLatestContact = (list: WhatsAppMessageRecord[]) => {
    if (!selectedContactRef.current && list.length > 0) {
      const latestMsg = [...list].sort(
        (a, b) => new Date(b.created).getTime() - new Date(a.created).getTime(),
      )[0]
      if (latestMsg?.contact_number) {
        changeSelectedContact(latestMsg.contact_number)
      }
    }
  }

  // Carga inicial rápida: só as últimas ~50 mensagens da conversa selecionada.
  const loadMessages = async (silent = false) => {
    try {
      if (!silent) setLoading(true)
      const contact = selectedContactRef.current

      if (!contact) {
        // Sem contato selecionado ainda: pega a página mais recente da LINHA
        // inteira apenas para descobrir a conversa com atividade mais recente
        try {
          const latest = await whatsappService.getMessagesPaginated(selectedNumber.id, '', {
            limit: 1,
          })
          autoSelectLatestContact(latest.messages)
        } catch {
          // Silencioso: a lista de conversas ainda surge quando mensagens chegarem
        }
        return
      }

      const page = await whatsappService.getMessagesPaginated(selectedNumber.id, contact, {
        limit: 50,
      })
      setMessages(page.messages)
      oldestCursorRef.current = page.cursor
      setHasMoreMessages(page.hasMore)
      paginationContactRef.current = contact
      autoSelectLatestContact(page.messages)
    } catch (err) {
      console.error('Erro ao carregar mensagens:', err)
    } finally {
      if (!silent) setLoading(false)
    }
  }

  // Rolar para cima: traz a página anterior de mensagens antigas (cursor = created
  // da mensagem mais antiga já carregada) e preserva a posição do scroll.
  const loadOlderMessages = async () => {
    const contact = selectedContactRef.current
    if (!contact || loadingOlder || !hasMoreMessages) return
    if (paginationContactRef.current !== contact) return

    setLoadingOlder(true)
    try {
      const container = scrollContainerRef.current
      const prevHeight = container?.scrollHeight || 0
      preserveScrollRef.current = { prevHeight }

      const page = await whatsappService.getMessagesPaginated(selectedNumber.id, contact, {
        limit: 50,
        before: oldestCursorRef.current,
      })
      if (page.messages.length > 0) {
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m.id))
          const older = page.messages.filter((m) => !seen.has(m.id))
          const merged = [...older, ...prev]
          // Reordena garantindo ordem cronológica (realtime + paginação sem duplicar)
          return merged.sort(
            (a, b) => new Date(a.created).getTime() - new Date(b.created).getTime(),
          )
        })
        oldestCursorRef.current = page.cursor
        setHasMoreMessages(page.hasMore)
      } else {
        setHasMoreMessages(false)
      }
    } catch (err) {
      console.error('Erro ao carregar mensagens antigas:', err)
    } finally {
      preserveScrollRef.current = null
      setLoadingOlder(false)
    }
  }

  // Quando mensagens antigas são inseridas no topo, ajusta o scrollTop pela
  // diferença de altura — a conversa não "pula" para o fim nem para o começo.
  useEffect(() => {
    const anchor = preserveScrollRef.current
    if (!anchor) return
    const container = scrollContainerRef.current
    if (!container) return
    const delta = container.scrollHeight - anchor.prevHeight
    if (delta > 0) {
      container.scrollTop += delta
    }
    preserveScrollRef.current = null
  }, [messages])

  useEffect(() => {
    loadMessages(false)
    // Polling de segurança em background SEM piscar tela de loading (o realtime
    // cobre as mensagens novas; o backfill cron cobre o resto no banco).
    // Espaçado para não gerar rajadas de GET (o realtime é a via principal).
    const interval = setInterval(() => {
      loadMessages(true)
    }, 30000)
    return () => clearInterval(interval)
  }, [selectedNumber.id])

  // Recarrega a página atual da conversa quando o usuário troca de contato
  useEffect(() => {
    if (selectedContact) {
      loadMessages(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedContact])

  // Carrega os GRUPOS (@g.us / @lid) da linha via contacts-search.
  // O hook já aplica a regra de setores do operador (colaborador vê só os grupos dos seus setores).
  useEffect(() => {
    let cancelled = false
    const loadGroups = async () => {
      try {
        const res = await whatsappService.searchUnifiedContacts('', selectedNumber.sector)
        if (cancelled || !res?.success) return
        const raw = (res.contacts || []) as unknown as Array<{
          phone?: string
          name?: string
          isGroup?: boolean
        }>
        const seen = new Map<string, WhatsAppGroupContact>()
        raw.forEach((c) => {
          const jid = String(c.phone || '').trim()
          const isGroup = Boolean(c.isGroup) || /@(g\.us|lid)$/i.test(jid)
          if (!isGroup || !jid || !/@(g\.us|lid)$/i.test(jid)) return
          if (!seen.has(jid)) {
            seen.set(jid, {
              group_jid: jid,
              group_name: String(c.name || '').trim() || 'Grupo do WhatsApp',
            })
          }
        })
        if (!cancelled) setGroupContacts(Array.from(seen.values()))
      } catch {
        // Falha silenciosa: a lista de grupos ainda surge quando mensagens do grupo chegarem
      }
    }
    loadGroups()
    // Espaçado: contacts-search consulta a Evolution API (~1.3s por chamada);
    // 30s gerava chamadas quase contínuas ao host Evolution por navegador aberto.
    const groupsInterval = setInterval(loadGroups, 120000)
    return () => {
      cancelled = true
      clearInterval(groupsInterval)
    }
  }, [selectedNumber.sector])

  // Realtime: novas mensagens e atualizações (inclui respostas com citação) sem esperar o polling
  useRealtime<WhatsAppMessageRecord>('whatsapp_messages', (e) => {
    const rec = e.record
    if (!rec || rec.whatsapp_number !== selectedNumber.id) return
    setMessages((prev) => {
      if (e.action === 'delete') return prev.filter((m) => m.id !== rec.id)
      const idx = prev.findIndex((m) => m.id === rec.id)
      if (idx >= 0) {
        const next = [...prev]
        next[idx] = { ...next[idx], ...rec }
        return next
      }
      return [...prev, rec]
    })
  })

  // Agrupar mensagens por contato externo (grupos @g.us/@lid ficam como conversas próprias)
  const contactsMap = React.useMemo(() => {
    const map = new Map<
      string,
      {
        contactNumber: string
        contactName?: string
        isGroup?: boolean
        lastMessage: WhatsAppMessageRecord
        total: number
      }
    >()

    messages.forEach((msg) => {
      const key = msg.contact_number
      const isGroupMsg = Boolean(msg.is_group) || /@(g\.us|lid)$/i.test(key)
      const existing = map.get(key)
      const resolvedCustom = customContactNames[key]
      if (!existing || new Date(msg.created) > new Date(existing.lastMessage.created)) {
        map.set(key, {
          contactNumber: key,
          contactName:
            resolvedCustom ||
            (isGroupMsg ? msg.group_name || msg.contact_name : msg.contact_name) ||
            existing?.contactName,
          isGroup: isGroupMsg || existing?.isGroup,
          lastMessage: msg,
          total: (existing?.total || 0) + 1,
        })
      } else {
        if (isGroupMsg) existing.isGroup = true
        const incomingName = isGroupMsg ? msg.group_name || msg.contact_name : msg.contact_name
        if (resolvedCustom && !existing.contactName) {
          existing.contactName = resolvedCustom
        } else if (incomingName && !existing.contactName) {
          existing.contactName = incomingName
        }
        existing.total += 1
      }
    })

    // Se houver selectedContact sem mensagens ainda (ex: novo contato aberto agora)
    if (selectedContact && !map.has(selectedContact)) {
      map.set(selectedContact, {
        contactNumber: selectedContact,
        contactName: customContactNames[selectedContact] || undefined,
        lastMessage: {
          id: 'temp-new',
          whatsapp_number: selectedNumber.id,
          sector: selectedNumber.sector,
          direction: 'outbound',
          contact_number: selectedContact,
          contact_name: customContactNames[selectedContact] || undefined,
          text: 'Novo atendimento aberto',
          delivery_status: 'sent',
          created: new Date().toISOString(),
          updated: new Date().toISOString(),
          collectionId: 'whatsapp_messages',
          collectionName: 'whatsapp_messages',
        } as WhatsAppMessageRecord,
        total: 0,
      })
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        new Date(b.lastMessage.created).getTime() - new Date(a.lastMessage.created).getTime(),
    )
  }, [messages])

  // Lista ordenada com contatos sem mensagens ainda (grupos incluídos)
  const allConversations = React.useMemo<Array<{ jid: string; name: string; isGroup: boolean }>>(
    () => [
      ...contactsMap.map((c) => ({
        jid: c.contactNumber,
        name: c.contactName || c.contactNumber,
        isGroup: Boolean(c.isGroup) || /@(g\.us|lid)$/i.test(c.contactNumber),
      })),
      ...groupContacts
        .filter((g) => !contactsMap.some((c) => c.contactNumber === g.group_jid))
        .map((g) => ({
          jid: g.group_jid,
          name: g.group_name,
          isGroup: true,
        })),
    ],
    [contactsMap, groupContacts],
  )

  // Filtrar contatos
  const filteredContacts = allConversations
    .map((entry) => {
      const existing = contactsMap.find((c) => c.contactNumber === entry.jid)
      if (existing) return existing
      return {
        contactNumber: entry.jid,
        contactName: entry.name,
        isGroup: entry.isGroup,
        lastMessage: {
          id: `group-pending-${entry.jid}`,
          whatsapp_number: selectedNumber.id,
          sector: selectedNumber.sector,
          direction: 'outbound',
          contact_number: entry.jid,
          contact_name: entry.name,
          text: 'Grupo monitorado — aguardando novas mensagens',
          delivery_status: 'sent',
          created: new Date(0).toISOString(),
          updated: new Date(0).toISOString(),
          collectionId: 'whatsapp_messages',
          collectionName: 'whatsapp_messages',
        } as WhatsAppMessageRecord,
        total: 0,
      }
    })
    .filter((c) => {
      const q = searchTerm.toLowerCase()
      return (
        c.contactNumber.toLowerCase().includes(q) ||
        (c.contactName && c.contactName.toLowerCase().includes(q)) ||
        c.lastMessage.text.toLowerCase().includes(q)
      )
    })
    .sort(
      (a, b) =>
        new Date(b.lastMessage.created).getTime() - new Date(a.lastMessage.created).getTime(),
    )

  // Mensagens do contato selecionado ordenadas cronologicamente
  const currentConversationMessages = React.useMemo(() => {
    if (!selectedContact) return []
    return messages
      .filter((m) => m.contact_number === selectedContact)
      .sort((a, b) => new Date(a.created).getTime() - new Date(b.created).getTime())
  }, [messages, selectedContact])

  // Zerar o contador de não lidas da conversa aberta (mesma regra do chat interno:
  // zera somente ao abrir/visualizar a conversa).
  useEffect(() => {
    if (!selectedContact) return
    markWhatsAppConversationAsRead(selectedNumber.id, selectedContact)
    // Também zera quando chegam mensagens novas na conversa aberta (polling/realtime)
    const convCount = currentConversationMessages.length
    if (convCount > 0) {
      markWhatsAppConversationAsRead(selectedNumber.id, selectedContact)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedContact, selectedNumber.id, currentConversationMessages.length])

  // Gerenciamento inteligente de scroll para não pular a leitura do usuário.
  // NÃO rola ao fundo quando a mudança veio da PAGINAÇÃO (mensagens antigas
  // inseridas no topo) — a posição é preservada pelo efeito do preserveScrollRef.
  useEffect(() => {
    const contactChanged = prevContactForScrollRef.current !== selectedContact
    const currentCount = currentConversationMessages.length
    const hadNewMessages = currentCount > prevMessagesCountRef.current
    const paginationJustLoaded = preserveScrollRef.current !== null

    prevContactForScrollRef.current = selectedContact
    prevMessagesCountRef.current = currentCount

    if (contactChanged && !paginationJustLoaded) {
      // Ao trocar de conversa pelo clique do usuário, rola até o final
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto' })
    } else if (hadNewMessages && !paginationJustLoaded) {
      // Se novas mensagens chegaram na conversa aberta, checa se o usuário estava próximo ao final
      const container = scrollContainerRef.current
      if (container) {
        const isNearBottom =
          container.scrollHeight - container.scrollTop - container.clientHeight < 160
        if (isNearBottom) {
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
        }
      }
    }
  }, [messages, selectedContact, currentConversationMessages.length])

  // Scroll-top infinito: rolar perto do topo traz a página anterior de mensagens
  const handleScrollTopPagination = () => {
    const container = scrollContainerRef.current
    if (!container || loadingOlder || !hasMoreMessages) return
    if (container.scrollTop <= 80) {
      loadOlderMessages()
    }
  }

  // Ajustar altura dinâmica do textarea de digitação até ~4 linhas (~120px)
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      const newHeight = Math.min(textareaRef.current.scrollHeight, 120)
      textareaRef.current.style.height = `${Math.max(40, newHeight)}px`
    }
  }, [messageInput])

  const selectedContactInfo = contactsMap.find((c) => c.contactNumber === selectedContact)
  const selectedGroupContact = groupContacts.find((g) => g.group_jid === selectedContact)

  // Montar payload de citação da mensagem respondida (id interno do PocketBase;
  // o backend resolve o wam_id real da Evolution API na hora do envio externo)
  const buildQuotePayload = () => {
    if (!replyingToMessage) return undefined
    return {
      quoted_message_id: replyingToMessage.id,
      quoted_text: replyingToMessage.text?.slice(0, 300) || '',
      quoted_sender_name:
        replyingToMessage.direction === 'outbound' || replyingToMessage.direction === 'out'
          ? replyingToMessage.operator_name || 'Atendente'
          : // Em grupo, o remetente citado é o participante da mensagem (nunca o nome do grupo)
            (isSelectedContactGroup
              ? replyingToMessage.sender_name
              : replyingToMessage.contact_name) ||
            selectedContactInfo?.contactName ||
            replyingToMessage.contact_number,
    }
  }

  // ===== Ações da mensagem (Responder) — menu de contexto + toque longo =====
  // Touch: matchMedia('(hover: none)') — telas sem hover não têm o botão de
  // hover, então o toque longo (~500ms) no balão abre o menu de ações.
  const [isTouchDevice] = useState(
    () =>
      typeof window !== 'undefined' &&
      Boolean(
        window.matchMedia?.('(hover: none)').matches ||
        window.matchMedia?.('(pointer: coarse)').matches,
      ),
  )
  // Menu de ações da mensagem com posição fixa na viewport (position:fixed
  // ignora o overflow dos containers — nunca é cortado nas bordas).
  const [messageActionMenu, setMessageActionMenu] = useState<{
    msg: WhatsAppMessageRecord
    x: number
    y: number
  } | null>(null)
  const longPressTimerRef = useRef<number | null>(null)
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null)

  const openMessageActionMenu = (msg: WhatsAppMessageRecord, x: number, y: number) => {
    if (!isAuthorizedToSendMessage) return
    const MENU_W = 200
    const MENU_H = 120
    setMessageActionMenu({
      msg,
      x: Math.max(8, Math.min(x, window.innerWidth - MENU_W - 8)),
      y: Math.max(8, Math.min(y, window.innerHeight - MENU_H - 8)),
    })
  }

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
    longPressStartRef.current = null
  }

  // Toque longo (~500ms) no balão abre o menu de ações; cancela se o dedo
  // mover/rolar mais de ~10px (gesto de scroll) ou soltar antes do tempo.
  const handleBubbleTouchStart = (msg: WhatsAppMessageRecord) => (e: React.TouchEvent) => {
    if (!isAuthorizedToSendMessage) return
    const touch = e.touches[0]
    if (!touch) return
    cancelLongPress()
    longPressStartRef.current = { x: touch.clientX, y: touch.clientY }
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null
      const start = longPressStartRef.current
      if (!start) return
      longPressStartRef.current = null
      try {
        navigator.vibrate?.(30)
      } catch {
        /* vibração indisponível no dispositivo */
      }
      openMessageActionMenu(msg, start.x, start.y)
    }, 500)
  }

  const handleBubbleTouchMove = (e: React.TouchEvent) => {
    const touch = e.touches[0]
    const start = longPressStartRef.current
    if (!touch || !start) return
    if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 10) {
      cancelLongPress()
    }
  }

  // Fecha o menu de ações ao rolar a lista de mensagens
  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return
    const onScroll = () => setMessageActionMenu(null)
    container.addEventListener('scroll', onScroll, { passive: true })
    return () => container.removeEventListener('scroll', onScroll)
  }, [])

  // Limpa o timer de toque longo ao desmontar
  useEffect(() => cancelLongPress, [])

  // Fecha o menu com Escape
  useEffect(() => {
    if (!messageActionMenu) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMessageActionMenu(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [messageActionMenu])

  const handleMenuReply = () => {
    if (!messageActionMenu) return
    setReplyingToMessage(messageActionMenu.msg)
    setMessageActionMenu(null)
    textareaRef.current?.focus()
  }

  // Rola até a mensagem original citada e aplica destaque dourado temporário
  const scrollToQuotedMessage = (quotedId?: string) => {
    if (!quotedId) return
    const target = currentConversationMessages.find(
      (m) => m.id === quotedId || (m.wam_id && m.wam_id === quotedId),
    )
    if (!target) return
    setHighlightedMessageId(target.id)
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current)
    highlightTimerRef.current = window.setTimeout(() => setHighlightedMessageId(null), 2200)
  }

  const handleSelectNewContact = ({ phone, name }: { phone: string; name?: string }) => {
    if (name) {
      setCustomContactNames((prev) => ({
        ...prev,
        [phone]: name,
      }))
    }
    changeSelectedContact(phone)
    setIsNewChatOpen(false)
    toast({
      title: 'Conversa iniciada',
      description: name
        ? `Atendimento aberto com ${name} (${phone}).`
        : `Atendimento aberto com ${phone}.`,
    })
  }

  // Detectar o MessageMediaType com base no MIME / extensão
  const detectMediaType = (file: File): import('@/types').MessageMediaType => {
    const type = file.type || ''
    if (type.startsWith('image/')) return 'image'
    if (type.startsWith('audio/')) return 'audio'
    if (type.startsWith('video/')) return 'video'
    return 'document'
  }

  // Envio REAL de anexo selecionado pelo clipe
  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    // Limpar o input para permitir selecionar o mesmo arquivo se desejar
    e.target.value = ''
    if (!file || !selectedContact) return

    // Limite de tamanho de ~16MB (WhatsApp padrão)
    const MAX_SIZE = 16 * 1024 * 1024
    if (file.size > MAX_SIZE) {
      toast({
        title: 'Arquivo muito grande',
        description: `O arquivo "${file.name}" excede o limite de 16MB do WhatsApp. Envie um arquivo menor.`,
        variant: 'destructive',
      })
      return
    }

    if (!isAuthorizedToSendMessage) {
      toast({
        title: 'Atendente não vinculado',
        description: `Você precisa estar vinculado ao WhatsApp do setor ${getSectorDisplayName(selectedNumber.sector, allSectors)} para enviar anexos.`,
        variant: 'destructive',
      })
      return
    }

    setUploadingAttachment(true)
    const mediaType = detectMediaType(file)
    const captionText = messageInput.trim()

    try {
      // 1. Upload do arquivo para a coleção whatsapp_messages no PocketBase
      const savedMsgRecord = await whatsappService.uploadMediaAttachment(file, {
        whatsappNumberId: selectedNumber.id,
        sector: selectedNumber.sector,
        direction: 'outbound',
        contactNumber: selectedContact,
        contactName: selectedContactInfo?.contactName,
        groupName: isSelectedContactGroup ? selectedContactInfo?.contactName : undefined,
        operatorUserId: currentUser?.id,
        operatorName: currentOperatorName,
        text: captionText ? `${currentOperatorName}: ${captionText}` : undefined,
        media_type: mediaType,
      })

      // Gerar URL do arquivo armazenado no PocketBase
      const mediaPbUrl = pb.files.getURL(savedMsgRecord, savedMsgRecord.media_file || '')

      // 2. Despachar mídia externamente — SEMPRE via /backend/v1/whatsapp/send,
      // mesmo sem credenciais visíveis no frontend (o backend resolve as
      // credenciais da Evolution/Meta e responde com o erro real se falhar).
      // A conversão para base64 é feita SERVER-SIDE (hook /whatsapp/send lê o
      // arquivo do armazenamento PocketBase): o frontend não gera base64 e a
      // Evolution nunca precisa de URL pública/autenticada.
      const sendRes = await whatsappService.sendMessage({
        whatsappNumberId: selectedNumber.id,
        contactNumber: selectedContact,
        text: captionText,
        contactName: selectedContactInfo?.contactName,
        groupName: isSelectedContactGroup ? selectedContactInfo?.contactName : undefined,
        operatorName: currentOperatorName,
        quotedMessageId: replyingToMessage?.id,
        quotedText: replyingToMessage?.text?.slice(0, 300) || '',
        quotedSenderName: buildQuotePayload()?.quoted_sender_name,
        existingMessageId: savedMsgRecord.id,
        media_file: savedMsgRecord.media_file,
        media_type: mediaType,
        media_filename: file.name,
        media_mime: file.type || 'application/octet-stream',
        media_size: file.size,
        media_url: mediaPbUrl,
      })

      if (!sendRes.success) {
        // Falha no despacho externo: marca o registro como 'failed' com o erro
        // real da Evolution/Meta propagado pelo backend.
        try {
          await pb.collection('whatsapp_messages').update(savedMsgRecord.id, {
            delivery_status: 'failed',
            error_message: sendRes.error,
          })
        } catch {
          /* intentionally ignored */
        }
        throw new Error(sendRes.error || 'Falha ao despachar mídia pela WhatsApp API.')
      }

      // Sucesso: o hook /whatsapp/send já atualizou o registro existente
      // (existing_message_id) com wam_id e delivery_status 'sent'.
      // Nada mais a fazer: o espelho já reflete o despacho real.
      toast({
        title: 'Anexo enviado com sucesso!',
        description: `Arquivo "${file.name}" despachado como ${currentOperatorName}.`,
      })

      // Limpar campos e recarregar histórico
      setMessageInput('')
      setReplyingToMessage(null)
      if (textareaRef.current) {
        textareaRef.current.style.height = '40px'
      }
      await loadMessages()
    } catch (err: any) {
      toast({
        title: 'Erro ao enviar anexo',
        description: err.message || 'Falha durante o upload ou envio da mídia.',
        variant: 'destructive',
      })
    } finally {
      setUploadingAttachment(false)
    }
  }

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (isSendingRef.current) return
    if (!messageInput.trim() || !selectedContact) return

    if (!isAuthorizedToSendMessage) {
      toast({
        title: 'Atendente não vinculado',
        description: `Você precisa estar vinculado ao WhatsApp do setor ${getSectorDisplayName(selectedNumber.sector, allSectors)} para responder.`,
        variant: 'destructive',
      })
      return
    }
    setSending(true)
    isSendingRef.current = true
    const textToSend = messageInput.trim()

    // Preparar dados de citação/quote se houver mensagem sendo respondida
    const quotePayload = buildQuotePayload()

    try {
      // Envio REAL — SEMPRE via /backend/v1/whatsapp/send, sem gate de
      // credenciais no frontend: o backend resolve as credenciais da
      // Evolution/Meta e devolve o erro real (exibido no toast) se falhar.
      const res = await whatsappService.sendMessage({
        whatsappNumberId: selectedNumber.id,
        contactNumber: selectedContact,
        text: textToSend,
        contactName: selectedContactInfo?.contactName,
        groupName: isSelectedContactGroup ? selectedContactInfo?.contactName : undefined,
        operatorName: currentOperatorName,
        quotedMessageId: quotePayload?.quoted_message_id,
        quotedText: quotePayload?.quoted_text,
        quotedSenderName: quotePayload?.quoted_sender_name,
      })

      if (!res.success) {
        throw new Error(res.error || 'Falha ao enviar mensagem.')
      }

      toast({
        title: 'Mensagem enviada com sucesso!',
        description: `Identificada como ${currentOperatorName}.`,
      })

      setMessageInput('')
      setReplyingToMessage(null)
      if (textareaRef.current) {
        textareaRef.current.style.height = '40px'
      }
      await loadMessages()
    } catch (err: any) {
      toast({
        title: 'Não foi possível enviar',
        description: err.message || 'Verifique as configurações da WhatsApp API ou sua conexão.',
        variant: 'destructive',
      })
    } finally {
      isSendingRef.current = false
      setSending(false)
    }
  }

  // Simular recebimento de mensagem externa para testes da equipe
  const handleSimulateInbound = async () => {
    if (!selectedContact) return
    setIsTestModeSending(true)
    try {
      await whatsappService.saveLocalMessage({
        whatsappNumberId: selectedNumber.id,
        sector: selectedNumber.sector,
        direction: 'inbound',
        contactNumber: selectedContact,
        contactName: selectedContactInfo?.contactName || 'Cliente Exemplo',
        text: 'Olá! Gostaria de tirar uma dúvida com a equipe da empresa.',
      })
      toast({
        title: 'Mensagem externa recebida!',
        description: 'Simulação de mensagem do cliente adicionada ao histórico.',
      })
      await loadMessages()
    } catch (e: any) {
      toast({
        title: 'Erro na simulação',
        description: e.message,
        variant: 'destructive',
      })
    } finally {
      setIsTestModeSending(false)
    }
  }

  // Simular recebimento de áudio / mensagem de voz
  const handleSimulateAudioInbound = async () => {
    if (!selectedContact) return
    setIsTestModeSending(true)
    try {
      await whatsappService.saveLocalMessage({
        whatsappNumberId: selectedNumber.id,
        sector: selectedNumber.sector,
        direction: 'inbound',
        contactNumber: selectedContact,
        contactName: selectedContactInfo?.contactName || 'Cliente Exemplo',
        text: '[Áudio recebido]',
        media_type: 'audio',
        media_filename: `audio_cliente_${Date.now()}.ogg`,
        media_mime: 'audio/ogg; codecs=opus',
        media_size: 48200,
      })
      toast({
        title: 'Mensagem de voz recebida!',
        description: 'Simulação de áudio do cliente adicionada com player.',
      })
      await loadMessages()
    } catch (e: any) {
      toast({
        title: 'Erro na simulação',
        description: e.message,
        variant: 'destructive',
      })
    } finally {
      setIsTestModeSending(false)
    }
  }

  // Simular recebimento de documento PDF
  const handleSimulateDocInbound = async () => {
    if (!selectedContact) return
    setIsTestModeSending(true)
    try {
      await whatsappService.saveLocalMessage({
        whatsappNumberId: selectedNumber.id,
        sector: selectedNumber.sector,
        direction: 'inbound',
        contactNumber: selectedContact,
        contactName: selectedContactInfo?.contactName || 'Cliente Exemplo',
        text: '[Documento recebido: Proposta_Comercial_Infolegis.pdf]',
        media_type: 'document',
        media_filename: 'Proposta_Comercial_Infolegis.pdf',
        media_mime: 'application/pdf',
        media_size: 245000,
        media_url: 'https://pdfobject.com/pdf/sample.pdf',
      })
      toast({
        title: 'Documento recebido!',
        description: 'Simulação de PDF adicionada com visualizador inline.',
      })
      await loadMessages()
    } catch (e: any) {
      toast({
        title: 'Erro na simulação',
        description: e.message,
        variant: 'destructive',
      })
    } finally {
      setIsTestModeSending(false)
    }
  }

  // Simular recebimento de contato vCard
  const handleSimulateContactInbound = async () => {
    if (!selectedContact) return
    setIsTestModeSending(true)
    try {
      await whatsappService.saveLocalMessage({
        whatsappNumberId: selectedNumber.id,
        sector: selectedNumber.sector,
        direction: 'inbound',
        contactNumber: selectedContact,
        contactName: selectedContactInfo?.contactName || 'Cliente Exemplo',
        text: '[Contato: Dr. Marcos Vinicius - (61) 98765-4321]',
        vcard_name: 'Dr. Marcos Vinicius',
        vcard_phone: '61987654321',
        vcard_raw:
          'BEGIN:VCARD\nVERSION:3.0\nFN:Dr. Marcos Vinicius\nTEL;type=CELL;waid=5561987654321:+55 61 98765-4321\nEND:VCARD',
      })
      toast({
        title: 'Cartão de contato recebido!',
        description: 'Simulação de vCard adicionada com ações de cadastrar e copiar.',
      })
      await loadMessages()
    } catch (e: any) {
      toast({
        title: 'Erro na simulação',
        description: e.message,
        variant: 'destructive',
      })
    } finally {
      setIsTestModeSending(false)
    }
  }

  // Formatação curta para horário na lista (ex: "14:32" ou "Ontem" ou "12/03")
  const formatListTimestamp = (dateStr: string) => {
    try {
      const d = new Date(dateStr)
      const now = new Date()
      const isTodayDate = d.toDateString() === now.toDateString()
      if (isTodayDate) {
        return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      }
      const yesterday = new Date(now)
      yesterday.setDate(now.getDate() - 1)
      if (d.toDateString() === yesterday.toDateString()) {
        return 'Ontem'
      }
      return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    } catch {
      return ''
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-175px)] min-h-[620px] w-full bg-[#0B0C11] rounded-xl border border-white/10 shadow-xs overflow-hidden">
      {/* Banner de status da integração (caso pendente) */}
      {!showsIntegrationBanner && (
        <div className="bg-amber-500/10 border-b border-amber-300/80 px-3 py-1.5 flex items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-2 text-amber-900 min-w-0">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <div className="truncate text-[11px]">
              <strong className="font-semibold">Evolution API pendente de pareamento:</strong>{' '}
              <span>Conecte via QR Code para disparos automáticos.</span>
            </div>
          </div>
          {isGestor && (
            <Button
              size="sm"
              variant="outline"
              onClick={onOpenConfig}
              className="text-[11px] h-6 px-2 border-amber-500/40 text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 shrink-0 font-medium"
            >
              Configurar API
            </Button>
          )}
        </div>
      )}

      {/* Grid Principal: Lista de Contatos à Esquerda + Janela de Atendimento ao Centro */}
      <div className="flex-1 flex overflow-hidden">
        {/* =========================================================================
            COLUNA ESQUERDA: LISTA DE CONVERSAS (Estilo WhatsApp Web)
           ========================================================================= */}
        <div className="w-72 sm:w-80 md:w-[340px] lg:w-[360px] xl:w-[380px] border-r border-white/10 flex flex-col bg-[#161922] shrink-0">
          {/* Top Bar da Lista de Conversas (avatar setor / ações) */}
          <div className="h-14 px-4 bg-[#161922] border-b border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
                <Phone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#F8FAFC] truncate block">
                  {formatWhatsAppDisplayName(
                    selectedNumber.display_name,
                    selectedNumber.sector,
                    allSectors,
                  )}
                </span>
                <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8] truncate">
                  <span>
                    Linha do Setor {getSectorDisplayName(selectedNumber.sector, allSectors)}
                  </span>
                  {selectedNumber.phone_number && (
                    <>
                      <span>•</span>
                      <span className="font-mono">{selectedNumber.phone_number}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => loadMessages(false)}
                title="Atualizar mensagens"
                className="w-8 h-8 rounded-full text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1B1F2A] flex items-center justify-center transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setIsNewChatOpen(!isNewChatOpen)}
                title="Iniciar nova conversa com número"
                className={`h-8 px-2.5 min-w-fit rounded-lg flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap text-xs font-semibold ${
                  isNewChatOpen
                    ? 'bg-[#D4AF37] text-[#0B0C11] shadow-xs'
                    : 'bg-[#0F111A] text-[#D4AF37] border border-white/10 hover:border-[#D4AF37]/40 hover:bg-[#1B1F2A]'
                }`}
              >
                <MessageSquarePlus
                  className={`w-4 h-4 shrink-0 ${isNewChatOpen ? 'text-[#0B0C11]' : 'text-[#D4AF37]'}`}
                />
                <span className="shrink-0 whitespace-nowrap font-semibold">Novo Atendimento</span>
              </button>
            </div>
          </div>

          {/* Form retrátil de Iniciar Nova Conversa com Autocomplete e Cadastro Inline */}
          {isNewChatOpen && (
            <WhatsAppNewChatInput
              sector={selectedNumber.sector}
              onSelectContact={handleSelectNewContact}
              onClose={() => setIsNewChatOpen(false)}
              existingNumbers={contactsMap.map((c) => c.contactNumber)}
            />
          )}

          {/* Barra de Busca de Conversas */}
          <div className="p-2 border-b border-white/10 bg-[#161922]">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 absolute left-3 text-[#64748B] pointer-events-none" />
              <input
                type="text"
                placeholder="Pesquisar ou começar uma nova conversa"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-xs pl-9 pr-3 py-1.5 bg-[#0F111A] text-[#F8FAFC] placeholder-[#94A3B8] rounded-lg border-none focus:outline-none focus:ring-1 focus:ring-[#D4AF37]/50 transition-all"
              />
            </div>
          </div>

          {/* Lista de Contatos / Conversas */}
          <div className="flex-1 overflow-y-auto divide-y divide-white/5">
            {filteredContacts.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#94A3B8]">
                <MessageSquare className="w-9 h-9 mx-auto text-[#475569] mb-2.5" />
                <p className="font-medium text-[#F8FAFC]">
                  Nenhuma conversa encontrada no Setor{' '}
                  {getSectorDisplayName(selectedNumber.sector, allSectors)}
                </p>
                <p className="mt-1 text-[11px] text-[#94A3B8]">
                  Linha do Setor {getSectorDisplayName(selectedNumber.sector, allSectors)}. Clique
                  em Novo Atendimento acima para iniciar um atendimento digitando o número.
                </p>
              </div>
            ) : (
              filteredContacts.map((contact) => {
                const isSelected = selectedContact === contact.contactNumber
                const lastMsg = contact.lastMessage
                const isOutbound = lastMsg.direction === 'outbound' || lastMsg.direction === 'out'
                const isHot = Boolean(lastMsg.interest_detected || lastMsg.needs_human_takeover)
                const avatarPalette = getAvatarColor(contact.contactName || contact.contactNumber)
                const initials = getInitials(contact.contactName || contact.contactNumber)

                return (
                  <button
                    key={contact.contactNumber}
                    type="button"
                    onClick={() => changeSelectedContact(contact.contactNumber)}
                    className={`w-full text-left px-3.5 py-3 flex items-center gap-3 transition-colors relative ${
                      isSelected
                        ? 'bg-[#0F111A]'
                        : isHot
                          ? 'bg-amber-500/10 hover:bg-amber-500/15'
                          : 'hover:bg-[#1B1F2A]/70'
                    }`}
                  >
                    {/* Indicador de seleção estilo WhatsApp Web */}
                    {isSelected && (
                      <span className="absolute left-0 top-0 bottom-0 w-1 bg-emerald-500 rounded-r" />
                    )}

                    {/* Avatar Circular */}
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 font-bold text-sm select-none shadow-2xs ${
                        isHot
                          ? 'bg-rose-500/20 text-rose-300 ring-2 ring-rose-500/50'
                          : `${avatarPalette.bg} text-white`
                      }`}
                    >
                      {contact.isGroup ? (
                        <Users className="w-5 h-5 text-white/90" />
                      ) : contact.contactName ? (
                        initials
                      ) : (
                        <Phone className="w-5 h-5 text-white/90" />
                      )}
                    </div>

                    {/* Conteúdo: Nome + Data + Última Linha */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`text-sm truncate leading-snug ${
                              isSelected ? 'font-bold text-[#F8FAFC]' : 'font-medium text-[#F8FAFC]'
                            }`}
                          >
                            {contact.contactName || contact.contactNumber}
                          </span>
                          {isHot && (
                            <span
                              className="text-[9px] bg-rose-500/20 text-rose-300 border border-rose-500/40 font-extrabold px-1.5 py-0.2 rounded-full flex items-center gap-0.5 shrink-0"
                              title="Interesse de contratação detectado"
                            >
                              <Flame className="w-2.5 h-2.5 text-rose-400" />
                              Lead Quente
                            </span>
                          )}
                          {contact.isGroup && (
                            <span
                              className="text-[9px] bg-sky-500/15 text-sky-300 border border-sky-500/40 font-extrabold px-1.5 py-0.2 rounded-full flex items-center gap-0.5 shrink-0"
                              title="Grupo do WhatsApp"
                            >
                              <Users className="w-2.5 h-2.5 text-sky-400" />
                              Grupo
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[11px] shrink-0 ${
                            isSelected ? 'text-emerald-400 font-semibold' : 'text-[#94A3B8]'
                          }`}
                        >
                          {formatListTimestamp(lastMsg.created)}
                        </span>
                        {/* Contador de não lidas estilo WhatsApp (zera ao abrir a conversa) */}
                        {(() => {
                          const unread =
                            waUnreadCounts[`${selectedNumber.id}::${contact.contactNumber}`] || 0
                          if (unread <= 0) return null
                          return (
                            <span
                              className="absolute top-2 right-2 text-[10px] font-bold min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#EF4444] text-white flex items-center justify-center shadow-2xs"
                              title={`${unread} mensagem${unread === 1 ? '' : 's'} não lida${unread === 1 ? '' : 's'}`}
                            >
                              {unread > 99 ? '99+' : unread}
                            </span>
                          )
                        })()}
                      </div>

                      {/* Última mensagem em 1 linha */}
                      <div className="flex items-center gap-1 text-xs text-[#94A3B8] truncate leading-tight">
                        {isOutbound && (
                          <span className="shrink-0 text-[#94A3B8]">
                            {lastMsg.delivery_status === 'read' ? (
                              <CheckCheck className="w-3.5 h-3.5 text-sky-400 inline" />
                            ) : lastMsg.delivery_status === 'delivered' ? (
                              <CheckCheck className="w-3.5 h-3.5 text-[#94A3B8] inline" />
                            ) : (
                              <Check className="w-3.5 h-3.5 text-[#94A3B8] inline" />
                            )}
                          </span>
                        )}

                        <p className="truncate text-[12px] text-[#94A3B8]">
                          {(() => {
                            if (lastMsg.media_type) {
                              const summary = formatMessageSummary(lastMsg)
                              if (isOutbound) {
                                return (
                                  <>
                                    <OutboundSenderBadge
                                      operatorName={lastMsg.operator_name}
                                      isAi={lastMsg.is_ai_response}
                                      fallbackName="Você"
                                    />
                                    <span>{summary}</span>
                                  </>
                                )
                              }
                              return <span>{summary}</span>
                            }

                            const parsed = parseMessageText(
                              lastMsg.text,
                              lastMsg.operator_name,
                              lastMsg.is_ai_response,
                            )
                            if (isOutbound) {
                              return (
                                <>
                                  <OutboundSenderBadge
                                    operatorName={parsed.operatorName || lastMsg.operator_name}
                                    isAi={lastMsg.is_ai_response}
                                    fallbackName="Você"
                                  />
                                  <span>{parsed.bodyText}</span>
                                </>
                              )
                            }
                            return (
                              <span>
                                {contact.isGroup && !isOutbound && parsed.operatorName && (
                                  <strong className="text-[#94A3B8]">
                                    {parsed.operatorName}:{' '}
                                  </strong>
                                )}
                                {parsed.bodyText}
                              </span>
                            )
                          })()}
                        </p>
                      </div>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* =========================================================================
            ÁREA CENTRAL: CONVERSA ABERTA (WhatsApp Web - DARK UNIFIED THEME)
           ========================================================================= */}
        <div className="flex-1 flex flex-col bg-[#0B0C11] relative min-w-0">
          {selectedContact ? (
            <>
              {/* CABEÇALHO DA CONVERSA FIXO NO TOPO */}
              <div className="h-14 px-4 bg-[#161922] border-b border-white/10 flex items-center justify-between shrink-0 shadow-2xs z-10">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm text-white shrink-0 shadow-xs ${
                      getAvatarColor(selectedContactInfo?.contactName || selectedContact).bg
                    }`}
                  >
                    {selectedContactInfo?.contactName ? (
                      getInitials(selectedContactInfo.contactName)
                    ) : (
                      <Phone className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h3 className="text-sm font-bold text-[#F8FAFC] truncate leading-tight">
                        {selectedContactInfo?.contactName ||
                          selectedGroupContact?.group_name ||
                          selectedContact}
                      </h3>
                      {isSelectedContactGroup && (
                        <span
                          className="text-[9px] bg-sky-500/15 text-sky-300 border border-sky-500/40 font-extrabold px-1.5 py-0.2 rounded-full flex items-center gap-0.5 shrink-0"
                          title="Grupo do WhatsApp"
                        >
                          <Users className="w-2.5 h-2.5 text-sky-400" />
                          Grupo
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8] truncate">
                      {isSelectedContactGroup ? (
                        <span className="flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          <span>Grupo do WhatsApp</span>
                        </span>
                      ) : (
                        <span className="font-mono">{selectedContact}</span>
                      )}
                      <span>•</span>
                      <span className="text-emerald-400 font-semibold">
                        Linha: {getSectorDisplayName(selectedNumber.sector, allSectors)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Identificação de quem está atendendo no momento */}
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right hidden md:block">
                    <span className="text-[10px] uppercase font-bold text-[#64748B] block tracking-wider">
                      Atendente Atual
                    </span>
                    <span className="text-xs font-bold text-[#D4AF37]">{currentOperatorName}</span>
                  </div>
                  {isAuthorizedToSendMessage ? (
                    <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 text-[10px] px-2 py-0.5">
                      Autorizado
                    </Badge>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={onOpenAssign}
                      className="text-xs h-7 text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20"
                    >
                      Assumir Linha
                    </Button>
                  )}
                </div>
              </div>

              {/* ALERTA DE PAUSA DA ÍRIS: faixa fixa no topo da conversa para TODOS
                  que abrirem a linha — ninguém esquece de religar no fim do expediente */}
              {selectedNumber.ai_auto_reply === false && (
                <div className="shrink-0 px-4 py-2 bg-amber-500/10 border-b border-amber-500/30 flex items-center gap-2 z-10">
                  <Bot className="w-4 h-4 text-amber-400 shrink-0" />
                  <p className="text-xs font-semibold text-amber-300 leading-snug">
                    A Íris está pausada nesta linha — as respostas automáticas estão desligadas.
                  </p>
                </div>
              )}

              {/* ÁREA DE MENSAGENS COM TEXTURA SUTIL ESCURA ESTILO INFLOW */}
              <div
                ref={scrollContainerRef}
                onScroll={handleScrollTopPagination}
                className="flex-1 overflow-y-auto px-3 sm:px-4 lg:px-6 py-3 space-y-2 select-text w-full bg-[#0B0C11]"
                style={{
                  backgroundImage: `
                    radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.03) 1px, transparent 1px),
                    radial-gradient(circle at 0% 0%, rgba(255, 255, 255, 0.02) 1px, transparent 1px)
                  `,
                  backgroundSize: '24px 24px',
                }}
              >
                {loadingOlder && (
                  <div className="flex items-center justify-center py-2 gap-2 text-[11px] font-semibold text-[#94A3B8]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Carregando mensagens antigas...
                  </div>
                )}
                {currentConversationMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#94A3B8]">
                    <div className="w-14 h-14 rounded-full bg-[#1B1F2A] shadow-xs flex items-center justify-center mb-3">
                      <PhoneCall className="w-6 h-6 text-emerald-400" />
                    </div>
                    <p className="text-sm font-bold text-[#F8FAFC]">
                      Atendimento iniciado com {selectedContact}
                    </p>
                    <p className="text-xs text-[#94A3B8] mt-1 max-w-sm">
                      Envie a primeira mensagem abaixo. O nome do atendente (
                      <strong className="text-[#F8FAFC]">{currentOperatorName}</strong>) é
                      identificado automaticamente.
                    </p>
                  </div>
                ) : (
                  currentConversationMessages.map((msg, index) => {
                    const isOutbound = msg.direction === 'outbound' || msg.direction === 'out'
                    const timeFormatted = new Date(msg.created).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })

                    // Separador de Data centralizado (ex.: "HOJE", "ONTEM", "Quarta-feira, 15 de Outubro")
                    const currentDayKey = getMessageDayKey(msg.created)
                    const prevMsg = index > 0 ? currentConversationMessages[index - 1] : null
                    const prevDayKey = prevMsg ? getMessageDayKey(prevMsg.created) : null
                    const isNewDay = index === 0 || currentDayKey !== prevDayKey
                    const dateDividerLabel = isNewDay ? formatChatDateDivider(msg.created) : null

                    // Parse da mensagem e normalização dos nomes de atendente e IA
                    const parsed = parseMessageText(msg.text, msg.operator_name, msg.is_ai_response)

                    // Cabeçalho padronizado da IA ou atendente humano
                    const senderHeader = isOutbound
                      ? msg.is_ai_response
                        ? 'Íris • Atendente Virtual'
                        : normalizeOperatorName(msg.operator_name) ||
                          currentOperatorName ||
                          'Atendente'
                      : isSelectedContactGroup
                        ? msg.sender_name || parsed.operatorName || 'Participante'
                        : msg.contact_name || msg.contact_number

                    return (
                      <React.Fragment key={msg.id}>
                        {/* Separador de data no meio da conversa (estilo WhatsApp Dark) */}
                        {isNewDay && dateDividerLabel && (
                          <div className="flex items-center justify-center my-3 select-none">
                            <span className="px-3 py-1 rounded-lg bg-[#161922] text-[11px] font-semibold text-[#94A3B8] uppercase tracking-wide shadow-2xs border border-white/10">
                              {dateDividerLabel}
                            </span>
                          </div>
                        )}

                        {/* Linha do Balão com botão Responder no hover */}
                        {(() => {
                          const contactData = parseVCardFromMessage({
                            vcard_name: msg.vcard_name,
                            vcard_phone: msg.vcard_phone,
                            vcard_raw: msg.vcard_raw,
                            text: msg.text,
                          })

                          return (
                            <div
                              id={`wa-msg-${msg.id}`}
                              className={`group/msg relative flex flex-col ${
                                isOutbound ? 'items-end' : 'items-start'
                              } my-1 w-full`}
                            >
                              {/* Balão escuro unificado: recebidos #161922 com border-white/10, enviados bg-emerald-500/20 com border-emerald-500/30 */}
                              <div
                                // Desktop: clique com o botão direito abre o menu de ações (Responder)
                                onContextMenu={(e) => {
                                  e.preventDefault()
                                  openMessageActionMenu(msg, e.clientX, e.clientY)
                                }}
                                // Touch: toque longo (~500ms) abre o menu de ações
                                onTouchStart={
                                  isTouchDevice ? handleBubbleTouchStart(msg) : undefined
                                }
                                onTouchMove={isTouchDevice ? handleBubbleTouchMove : undefined}
                                onTouchEnd={isTouchDevice ? cancelLongPress : undefined}
                                onTouchCancel={isTouchDevice ? cancelLongPress : undefined}
                                className={`relative w-fit max-w-[95%] sm:max-w-[88%] md:max-w-[84%] lg:max-w-[80%] xl:max-w-[75%] px-3.5 pt-2 pb-1.5 shadow-2xs text-[13.5px] leading-relaxed break-words rounded-2xl transition-all ${
                                  highlightedMessageId === msg.id
                                    ? 'ring-2 ring-[#D4AF37] ring-offset-2 ring-offset-[#0B0C11]'
                                    : ''
                                } ${
                                  isOutbound
                                    ? 'bg-emerald-500/20 text-[#F3F4F6] rounded-tr-xs ml-auto border border-emerald-500/30'
                                    : 'bg-[#161922] text-[#F3F4F6] rounded-tl-xs mr-auto border border-white/10'
                                }`}
                              >
                                {/* Botão de Responder — DENTRO do balão (não cortado pelo container).
                                    Desktop: aparece no hover; Touch: sempre visível */}
                                {isAuthorizedToSendMessage && (
                                  <button
                                    type="button"
                                    onClick={() => setReplyingToMessage(msg)}
                                    title="Responder a esta mensagem"
                                    className={`absolute top-0.5 ${
                                      isOutbound ? 'left-1.5' : 'right-1.5'
                                    } p-1 rounded-full bg-black/25 hover:bg-[#D4AF37] hover:text-[#0B0C11] text-white/70 border border-white/15 shadow-md cursor-pointer z-10 transition-colors ${
                                      isTouchDevice
                                        ? 'opacity-60'
                                        : 'opacity-0 group-hover/msg:opacity-100 focus:opacity-100'
                                    }`}
                                  >
                                    <Reply className="w-3.5 h-3.5" />
                                  </button>
                                )}

                                {/* Cauda SVG do Balão escura */}
                                {isOutbound ? (
                                  <svg
                                    viewBox="0 0 8 13"
                                    width="8"
                                    height="13"
                                    className="absolute top-0 -right-2 text-emerald-950/60 fill-current pointer-events-none"
                                  >
                                    <path d="M0 0 L8 0 C4 5 1 10 0 13 Z" />
                                  </svg>
                                ) : (
                                  <svg
                                    viewBox="0 0 8 13"
                                    width="8"
                                    height="13"
                                    className="absolute top-0 -left-2 text-[#161922] fill-current pointer-events-none scale-x-[-1]"
                                  >
                                    <path d="M0 0 L8 0 C4 5 1 10 0 13 Z" />
                                  </svg>
                                )}

                                {/* Cabeçalho do Balão com Nome do Remetente (reserva espaço à esquerda
                                    p/ o botão Responder em outbound; à direita p/ inbound) */}
                                <div
                                  className={`flex items-center justify-between gap-3 text-[11px] font-bold mb-1 ${
                                    isOutbound ? 'pl-7' : 'pr-7'
                                  }`}
                                >
                                  <span
                                    className={`flex items-center gap-1.5 ${
                                      isOutbound
                                        ? msg.is_ai_response
                                          ? 'text-emerald-300'
                                          : 'text-emerald-400'
                                        : 'text-[#D4AF37]'
                                    }`}
                                  >
                                    {isOutbound ? (
                                      msg.is_ai_response ? (
                                        <>
                                          <Bot className="w-3.5 h-3.5 text-emerald-400" />
                                          <OutboundSenderBadge
                                            operatorName={senderHeader}
                                            isAi={true}
                                            suffix=""
                                            className="font-bold text-emerald-300"
                                          />
                                        </>
                                      ) : (
                                        <>
                                          <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                                          <strong className="font-bold text-emerald-400">
                                            {senderHeader}
                                          </strong>
                                          {msg.origin === 'celular' && (
                                            <span className="text-[9px] uppercase tracking-wider font-semibold text-emerald-400/80 bg-emerald-500/10 border border-emerald-500/20 px-1 py-0.2 rounded">
                                              via celular
                                            </span>
                                          )}
                                          {msg.origin === 'histórico' && (
                                            <span className="text-[9px] uppercase tracking-wider font-semibold text-slate-400 bg-slate-500/10 border border-slate-500/20 px-1 py-0.2 rounded">
                                              histórico
                                            </span>
                                          )}
                                        </>
                                      )
                                    ) : (
                                      <>
                                        <User className="w-3.5 h-3.5 text-[#94A3B8]" />
                                        <span className="font-bold">{senderHeader}</span>
                                        {msg.interest_detected && (
                                          <span className="bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[9px] font-extrabold px-1.5 py-0.2 rounded-full flex items-center gap-0.5 ml-1">
                                            <Flame className="w-2.5 h-2.5 text-rose-400" />
                                            Interesse
                                          </span>
                                        )}
                                      </>
                                    )}
                                  </span>
                                </div>

                                {/* Bloco de CITAÇÃO / QUOTE (se esta mensagem citar outra) */}
                                {(msg.quoted_text || msg.quoted_message_id) && (
                                  <div
                                    onClick={() => scrollToQuotedMessage(msg.quoted_message_id)}
                                    className={`mb-2 p-2 rounded-lg bg-black/35 border-l-4 border-[#D4AF37] text-left text-xs text-[#94A3B8] shadow-inner ${
                                      currentConversationMessages.some(
                                        (m) =>
                                          m.id === msg.quoted_message_id ||
                                          (m.wam_id && m.wam_id === msg.quoted_message_id),
                                      )
                                        ? 'cursor-pointer hover:bg-black/55 transition-colors'
                                        : ''
                                    }`}
                                  >
                                    <span className="block font-bold text-[#D4AF37] text-[11px] truncate">
                                      {msg.quoted_sender_name || 'Mensagem citada'}
                                    </span>
                                    <p className="line-clamp-2 text-[#CBD5E1] text-[11.5px] italic mt-0.5">
                                      {msg.quoted_text || 'Mensagem original'}
                                    </p>
                                  </div>
                                )}

                                {/* Cartão de Contato (vCard) quando presente */}
                                {contactData ? (
                                  <ContactCardBubble
                                    contact={contactData}
                                    channel="WhatsApp"
                                    sector={selectedNumber.sector}
                                    isOutbound={isOutbound}
                                    onAddedToInflow={() => {
                                      // Callback opcional após adicionar
                                    }}
                                  />
                                ) : (
                                  <>
                                    {/* Player ou visualizador de anexo de mídia */}
                                    {(msg.media_type || msg.media_file) && (
                                      <ChatMediaAttachment
                                        mediaType={msg.media_type}
                                        mediaFile={msg.media_file}
                                        mediaFilename={msg.media_filename}
                                        mediaMime={msg.media_mime}
                                        mediaSize={msg.media_size}
                                        mediaUrl={msg.media_url}
                                        record={{
                                          id: msg.id,
                                          collectionId: msg.collectionId,
                                          collectionName: msg.collectionName || 'whatsapp_messages',
                                        }}
                                        isOutbound={isOutbound}
                                      />
                                    )}

                                    {/* Corpo da Mensagem com prefixo em negrito e sem colchetes */}
                                    {(!msg.media_type ||
                                      (parsed.bodyText && !parsed.bodyText.startsWith('['))) && (
                                      <p className="whitespace-pre-wrap leading-relaxed select-text text-[13px] text-[#F3F4F6] pb-1">
                                        {isOutbound ? (
                                          <>
                                            <strong className="font-bold text-inherit">
                                              {parsed.operatorName ||
                                                normalizeOperatorName(msg.operator_name) ||
                                                (msg.is_ai_response
                                                  ? 'Íris'
                                                  : currentOperatorName || 'Atendente')}
                                              :{' '}
                                            </strong>
                                            <span>{parsed.bodyText}</span>
                                          </>
                                        ) : (
                                          <span>{parsed.bodyText}</span>
                                        )}
                                      </p>
                                    )}
                                  </>
                                )}

                                {/* Horário no canto inferior do balão + ticks de entrega adaptados para dark */}
                                <div className="flex items-center justify-end gap-1 text-[10px] text-[#94A3B8] select-none -mt-1">
                                  <span>{timeFormatted}</span>
                                  {isOutbound && (
                                    <>
                                      {msg.delivery_status === 'failed' ? (
                                        <span className="text-rose-400 flex items-center gap-0.5 font-medium">
                                          <AlertCircle className="w-3 h-3" /> Falha
                                        </span>
                                      ) : msg.delivery_status === 'read' ? (
                                        <CheckCheck className="w-3.5 h-3.5 text-sky-400" />
                                      ) : msg.delivery_status === 'delivered' ? (
                                        <CheckCheck className="w-3.5 h-3.5 text-[#94A3B8]" />
                                      ) : (
                                        <Check className="w-3.5 h-3.5 text-[#94A3B8]" />
                                      )}
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          )
                        })()}
                      </React.Fragment>
                    )
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Menu de ações da mensagem (Responder / futuro Apagar).
                  position:fixed na viewport — nunca é cortado pelo overflow do container. */}
              {messageActionMenu && (
                <>
                  {/* Camada que fecha ao tocar/clicar fora */}
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setMessageActionMenu(null)}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      setMessageActionMenu(null)
                    }}
                  />
                  <div
                    className="fixed z-50 w-48 rounded-xl bg-[#1B1F2A] border border-white/10 shadow-2xl py-1 overflow-hidden"
                    style={{ left: messageActionMenu.x, top: messageActionMenu.y }}
                  >
                    <div className="px-3 pt-1.5 pb-1 text-[10px] uppercase tracking-wider text-[#64748B] font-bold select-none">
                      Ações da mensagem
                    </div>
                    <button
                      type="button"
                      onClick={handleMenuReply}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#F3F4F6] hover:bg-[#D4AF37]/15 hover:text-[#D4AF37] transition-colors cursor-pointer text-left"
                    >
                      <Reply className="w-3.5 h-3.5 shrink-0" />
                      Responder
                    </button>
                    {/* Futuras ações (ex.: Apagar) entram aqui no mesmo menu */}
                  </div>
                </>
              )}

              {/* =========================================================================
                  ÁREA DE DIGITAÇÃO FIXA EMBAIXO (Estilo WhatsApp Web - Dark)
                 ========================================================================= */}
              <div className="bg-[#161922] border-t border-white/10 shrink-0 p-2 sm:px-4 sm:py-2.5">
                {isAuthorizedToSendMessage ? (
                  <form onSubmit={handleSendMessage} className="space-y-1.5">
                    {/* Aviso discreto "Enviando como" acima do campo */}
                    <div className="flex items-center justify-between text-[11px] text-[#94A3B8] px-1">
                      <span className="truncate">
                        Enviando como:{' '}
                        <strong className="text-emerald-400 font-bold">
                          {currentOperatorName}:
                        </strong>{' '}
                        pelo número oficial do setor{' '}
                        {getSectorDisplayName(selectedNumber.sector, allSectors)}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleSimulateInbound}
                          disabled={isTestModeSending}
                          className="text-[10px] text-emerald-400 hover:text-emerald-300 hover:underline font-medium"
                        >
                          + Simular texto
                        </button>
                        <span className="text-slate-600">•</span>
                        <button
                          type="button"
                          onClick={handleSimulateAudioInbound}
                          disabled={isTestModeSending}
                          className="text-[10px] text-amber-400 hover:text-amber-300 hover:underline font-medium"
                        >
                          + 🎤 Simular áudio
                        </button>
                        <span className="text-slate-600">•</span>
                        <button
                          type="button"
                          onClick={handleSimulateDocInbound}
                          disabled={isTestModeSending}
                          className="text-[10px] text-sky-400 hover:text-sky-300 hover:underline font-medium"
                        >
                          + 📄 Simular PDF
                        </button>
                        <span className="text-slate-600">•</span>
                        <button
                          type="button"
                          onClick={handleSimulateContactInbound}
                          disabled={isTestModeSending}
                          className="text-[10px] text-[#D4AF37] hover:text-[#E5C158] hover:underline font-medium flex items-center gap-0.5"
                        >
                          + <Contact className="w-3 h-3" /> Simular Contato
                        </button>
                      </div>
                    </div>

                    {/* Barra de Citação / Quote Ativa (estilo WhatsApp) */}
                    {replyingToMessage && (
                      <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#0F111A] border-l-4 border-[#D4AF37] border-y border-r border-white/10 shadow-sm animate-in fade-in slide-in-from-bottom-1 duration-150">
                        <div className="min-w-0 flex-1 pr-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#D4AF37]">
                            <Reply className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              Respondendo a{' '}
                              {replyingToMessage.direction === 'outbound' ||
                              replyingToMessage.direction === 'out'
                                ? replyingToMessage.operator_name || 'Atendente'
                                : replyingToMessage.contact_name ||
                                  selectedContactInfo?.contactName ||
                                  replyingToMessage.contact_number}
                            </span>
                          </div>
                          <p className="text-xs text-[#CBD5E1] line-clamp-1 italic mt-0.5">
                            {replyingToMessage.text || 'Anexo ou mensagem'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReplyingToMessage(null)}
                          className="p-1 rounded-full text-[#94A3B8] hover:text-white hover:bg-white/10 shrink-0 transition-colors"
                          title="Cancelar resposta"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {/* Barra de input: ícone de emoji + ícone de anexo + campo arredondado que cresce + botão circular verde */}
                    <div className="flex items-end gap-2">
                      {/* Seletor de Emojis Popover */}
                      <WhatsAppEmojiPicker
                        disabled={sending}
                        onSelectEmoji={(emoji) => {
                          setMessageInput((prev) => prev + emoji)
                          textareaRef.current?.focus()
                        }}
                      />

                      {/* Input oculto para seleção de anexo */}
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileSelected}
                        className="hidden"
                        accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar"
                      />

                      {/* Ícone de anexo estilo WhatsApp */}
                      <button
                        type="button"
                        disabled={uploadingAttachment || sending}
                        onClick={() => fileInputRef.current?.click()}
                        className="w-10 h-10 rounded-full text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1B1F2A] disabled:opacity-50 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        title="Anexar arquivo (imagem, PDF, documento, áudio, vídeo - até 16MB)"
                      >
                        {uploadingAttachment ? (
                          <RefreshCw className="w-5 h-5 animate-spin text-emerald-400" />
                        ) : (
                          <Paperclip className="w-5 h-5 rotate-45" />
                        )}
                      </button>

                      {/* Campo de mensagem arredondado que cresce até ~4 linhas */}
                      <div className="flex-1 bg-[#0F111A] rounded-2xl border border-white/10 focus-within:border-emerald-500/60 shadow-2xs px-4 py-2 flex items-center transition-all">
                        <textarea
                          ref={textareaRef}
                          rows={1}
                          placeholder={`Digite sua mensagem como ${currentOperatorName}...`}
                          value={messageInput}
                          onChange={(e) => setMessageInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault()
                              handleSendMessage()
                            }
                          }}
                          className="w-full text-xs sm:text-[13.5px] bg-transparent text-[#F8FAFC] placeholder-[#94A3B8] resize-none outline-none leading-relaxed max-h-[120px] custom-scrollbar"
                          style={{ minHeight: '36px' }}
                        />
                      </div>

                      {/* Botão de enviar em círculo verde — desabilitado durante o envio
                          (single-flight: duplo-clique não dispara segunda chamada) */}
                      <button
                        type="button"
                        onClick={() => handleSendMessage()}
                        disabled={sending || isSendingRef.current || !messageInput.trim()}
                        className="w-10 h-10 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-[#475569] text-white flex items-center justify-center shrink-0 shadow-xs transition-colors cursor-pointer disabled:cursor-not-allowed"
                        title="Enviar mensagem (Enter)"
                      >
                        <Send className="w-4 h-4 translate-x-0.5" />
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="p-3 bg-[#161922] rounded-xl text-xs text-[#94A3B8] flex items-center justify-between border border-white/10">
                    <div>
                      <p className="font-semibold text-[#F8FAFC]">
                        Você não está vinculado ao WhatsApp do Setor{' '}
                        {getSectorDisplayName(selectedNumber.sector, allSectors)}
                      </p>
                      <p className="text-[11px] text-[#94A3B8]">
                        Cadastre seu nome nesta linha do setor{' '}
                        {getSectorDisplayName(selectedNumber.sector, allSectors)} para responder as
                        mensagens em nome da empresa.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={onOpenAssign}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      Assumir Atendimento
                    </Button>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Estado quando nenhuma conversa está selecionada */
            <div className="h-full flex flex-col items-center justify-center text-center p-8 text-[#94A3B8]">
              <div className="w-16 h-16 rounded-2xl bg-[#161922] border border-white/10 text-emerald-400 flex items-center justify-center mb-3 shadow-xs">
                <Phone className="w-8 h-8" />
              </div>
              <h4 className="text-base font-bold text-[#F8FAFC]">
                {formatWhatsAppDisplayName(
                  selectedNumber.display_name,
                  selectedNumber.sector,
                  allSectors,
                )}
              </h4>
              <p className="text-xs text-[#94A3B8] max-w-md mt-1 leading-relaxed">
                Linha oficial do Setor {getSectorDisplayName(selectedNumber.sector, allSectors)}.
                Selecione uma conversa à esquerda para visualizar o histórico de mensagens e
                responder, ou inicie uma nova conversa com o telefone do cliente.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
