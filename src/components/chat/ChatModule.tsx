import React, { useState, useEffect, useCallback } from 'react'
import {
  MessageSquare,
  Hash,
  Users,
  Search,
  Plus,
  Shield,
  Building2,
  Sparkles,
  RefreshCw,
  Send,
  SlidersHorizontal,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { chatService } from '@/services/dataService'
import { useRealtime } from '@/hooks/use-realtime'
import { ConversationList } from './ConversationList'
import { ChatWindow } from './ChatWindow'
import { NewDirectChatModal } from './NewDirectChatModal'
import { CreateChannelModal } from './CreateChannelModal'
import { GlobalChatSearch } from './GlobalChatSearch'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { ChatConversationRecord, ChatMessageRecord } from '@/types'

export const ChatModule: React.FC = () => {
  const {
    currentUser,
    selectedConversationId,
    setSelectedConversationId,
    markConversationAsRead,
    getUserSectors,
  } = useAuth()

  const [conversations, setConversations] = useState<ChatConversationRecord[]>([])
  const [messages, setMessages] = useState<ChatMessageRecord[]>([])
  const [isLoadingConversations, setIsLoadingConversations] = useState(true)
  const [isLoadingMessages, setIsLoadingMessages] = useState(false)

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState<'all' | 'channels' | 'direct'>('all')
  const [showGlobalSearch, setShowGlobalSearch] = useState(false)
  const [globalSearchTerm, setGlobalSearchTerm] = useState('')
  const [globalSearchResults, setGlobalSearchResults] = useState<ChatMessageRecord[]>([])
  const [isSearchingGlobal, setIsSearchingGlobal] = useState(false)

  // Modals
  const [isNewDirectOpen, setIsNewDirectOpen] = useState(false)
  const [isCreateChannelOpen, setIsCreateChannelOpen] = useState(false)

  // Load all accessible conversations (silent = true when called from background realtime to avoid spinner flicker)
  const loadConversations = useCallback(
    async (silent = false) => {
      try {
        if (!silent) {
          setIsLoadingConversations(true)
        }
        const all = await chatService.getAllConversations()

        // Apply visibility rules:
        // 1. Gestor: vê todas as conversas individuais e todos os canais de grupos/setores + geral
        // 2. Colaborador comum: só vê conversas particulares das quais participa + canais de qualquer um dos seus setores + conversa geral
        const mySectorsNorm = getUserSectors(currentUser).map((s) => s.trim().toLowerCase())
        const visible = all.filter((conv) => {
          if (!currentUser) return true
          if (currentUser.role === 'gestor') return true

          if (conv.type === 'channel') {
            const sec = (conv.sector || '').trim().toLowerCase()
            // Canal Geral (sem setor, ou setor 'Geral', ou título contendo Geral)
            const isGeral =
              !sec || sec === 'geral' || (conv.title || '').toLowerCase().includes('geral')
            const isMySector = mySectorsNorm.includes(sec)
            return isGeral || isMySector
          } else {
            // Conversa particular: apenas se o colaborador atual for um dos participantes
            return Boolean(conv.participants && conv.participants.includes(currentUser.id))
          }
        })

        setConversations(visible)

        // Auto select first conversation if none selected
        if (!selectedConversationId && visible.length > 0) {
          setSelectedConversationId(visible[0].id)
        }
      } catch (err) {
        console.error('Error loading conversations:', err)
      } finally {
        if (!silent) {
          setIsLoadingConversations(false)
        }
      }
    },
    [currentUser, selectedConversationId, setSelectedConversationId],
  )

  useEffect(() => {
    loadConversations()
  }, [currentUser?.id, currentUser?.role, currentUser?.sector])

  // Load messages for currently selected conversation (silent = true during background refresh)
  const loadMessages = useCallback(
    async (convId: string, silent = false) => {
      try {
        if (!silent) {
          setIsLoadingMessages(true)
        }
        const msgs = await chatService.getMessages(convId)
        setMessages(msgs)
        markConversationAsRead(convId)
      } catch (err) {
        console.error('Error loading messages:', err)
      } finally {
        if (!silent) {
          setIsLoadingMessages(false)
        }
      }
    },
    [markConversationAsRead],
  )

  useEffect(() => {
    if (selectedConversationId) {
      loadMessages(selectedConversationId)
    } else {
      setMessages([])
    }
  }, [selectedConversationId, loadMessages])

  // Realtime updates for conversations (silent refresh to prevent flickering)
  useRealtime<ChatConversationRecord>('chat_conversations', () => {
    loadConversations(true)
  })

  // Realtime updates for messages (silent & seamless state update)
  useRealtime<ChatMessageRecord>('chat_messages', (e) => {
    if (e.action === 'create' && e.record) {
      const newMsg = e.record
      if (newMsg.conversation === selectedConversationId) {
        if (newMsg.reply_to) {
          // Respostas chegam sem expand no payload realtime: recarrega em silêncio
          // para renderizar a citação completa para todos os participantes
          loadMessages(selectedConversationId, true)
        } else {
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev
            return [...prev, newMsg]
          })
        }
        markConversationAsRead(selectedConversationId)
      }
      // Update last message in local conversation list silently without full unmount/flicker
      loadConversations(true)
    }
    // Edição de mensagem: atualiza texto/indicador "editada" em tempo real
    if (e.action === 'update' && e.record) {
      const edited = e.record
      if (edited.conversation === selectedConversationId) {
        loadMessages(selectedConversationId, true)
      }
    }
  })

  // Global search handler
  useEffect(() => {
    if (!globalSearchTerm.trim()) {
      setGlobalSearchResults([])
      return
    }

    const timer = setTimeout(async () => {
      try {
        setIsSearchingGlobal(true)
        const results = await chatService.searchMessages(globalSearchTerm)

        // Filter results according to user permissions
        const accessibleResults = results.filter((msg) => {
          if (!currentUser) return true
          if (currentUser.role === 'gestor') return true
          // If message is in a conversation the user can access
          const parentConv = conversations.find((c) => c.id === msg.conversation)
          return Boolean(parentConv)
        })

        setGlobalSearchResults(accessibleResults)
      } catch (err) {
        console.error('Search error:', err)
      } finally {
        setIsSearchingGlobal(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [globalSearchTerm, currentUser, conversations])

  const handleSelectConversation = (conv: ChatConversationRecord) => {
    setSelectedConversationId(conv.id)
    setShowGlobalSearch(false)
  }

  const handleSendMessage = async (text?: string, files?: File[]) => {
    if (!selectedConversationId || !currentUser) return
    await chatService.sendMessage({
      conversationId: selectedConversationId,
      senderId: currentUser.id,
      text,
      files,
    })
  }

  const handleEditMessage = async (messageId: string, text: string) => {
    await chatService.editMessage(messageId, text)
  }

  const handleReplyMessage = async (text: string, files: File[] | undefined, replyToId: string) => {
    if (!selectedConversationId || !currentUser) return
    await chatService.replyToMessage({
      conversationId: selectedConversationId,
      senderId: currentUser.id,
      text,
      files,
      replyToId,
    })
  }

  const handleSelectSearchResult = (msg: ChatMessageRecord) => {
    setSelectedConversationId(msg.conversation)
    setShowGlobalSearch(false)
  }

  const selectedConversation = conversations.find((c) => c.id === selectedConversationId)

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 w-full gap-2 sm:gap-3 overflow-hidden">
      {/* Top Banner explaining Chat Module (hidden on mobile when viewing conversation to maximize space) */}
      <div
        className={`bg-[#161922] px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl border border-white/10 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 sm:gap-3 w-full shrink-0 ${
          selectedConversationId ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-500 flex items-center justify-center text-white shadow-md shadow-indigo-600/20 shrink-0">
            <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-[#F8FAFC] truncate">
                Chat Interno da Equipe
              </h2>
              <Badge
                variant="outline"
                className="bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/25 text-[10px] font-semibold uppercase shrink-0"
              >
                Tempo Real
              </Badge>
            </div>
            <p className="text-xs text-[#94A3B8] truncate sm:whitespace-normal">
              {currentUser?.role === 'gestor'
                ? 'Painel de Gestão: Visibilidade de todas as conversas e canais da empresa.'
                : `Painel do Colaborador: Visualizando ${getUserSectors(currentUser).length > 1 ? `setores (${getUserSectors(currentUser).join(', ')})` : `setor ${getUserSectors(currentUser)[0] || currentUser?.sector || 'Geral'}`} e chats diretos.`}
            </p>
          </div>
        </div>

        {/* Action button to open global search or refresh */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowGlobalSearch(!showGlobalSearch)}
            className={`h-8 sm:h-9 px-3 text-xs gap-1.5 rounded-xl border-white/10 ${
              showGlobalSearch
                ? 'bg-[#1B1F2A] text-[#D4AF37] border-[#D4AF37]/30'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <Search className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Buscar Histórico</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => loadConversations()}
            disabled={isLoadingConversations}
            className="h-8 sm:h-9 px-2.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] rounded-xl"
            title="Atualizar lista"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingConversations ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Main Chat Interface Layout */}
      <div className="bg-[#161922] rounded-xl border border-white/10 shadow-sm overflow-hidden flex w-full flex-1 min-h-0">
        {/* Left Column: Conversation List or Global Search (responsive: hidden on mobile when viewing a conversation) */}
        <div
          className={`w-full md:w-72 lg:w-80 shrink-0 h-full min-h-0 ${
            selectedConversationId ? 'hidden md:flex flex-col' : 'flex flex-col'
          }`}
        >
          {showGlobalSearch ? (
            <GlobalChatSearch
              searchResults={globalSearchResults}
              isSearching={isSearchingGlobal}
              searchTerm={globalSearchTerm}
              setSearchTerm={setGlobalSearchTerm}
              onSelectResult={handleSelectSearchResult}
              onClose={() => setShowGlobalSearch(false)}
            />
          ) : (
            <ConversationList
              conversations={conversations}
              selectedConversationId={selectedConversationId}
              onSelectConversation={handleSelectConversation}
              onOpenNewDirect={() => setIsNewDirectOpen(true)}
              onOpenCreateChannel={() => setIsCreateChannelOpen(true)}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              activeFilter={activeFilter}
              setActiveFilter={setActiveFilter}
            />
          )}
        </div>

        {/* Right Column: Chat Window (responsive: flex when conversation selected) */}
        <div
          className={`flex-1 h-full min-h-0 min-w-0 w-full flex-col ${!selectedConversationId ? 'hidden md:flex' : 'flex'}`}
        >
          {selectedConversation ? (
            <ChatWindow
              conversation={selectedConversation}
              messages={messages}
              isLoadingMessages={isLoadingMessages}
              onSendMessage={handleSendMessage}
              onEditMessage={handleEditMessage}
              onReplyMessage={handleReplyMessage}
              onBackMobile={() => setSelectedConversationId(null)}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#0B0C11] text-[#94A3B8] space-y-3 w-full">
              <div className="w-16 h-16 rounded-3xl bg-[#0F111A] border border-white/10 flex items-center justify-center text-[#D4AF37] shadow-sm">
                <MessageSquare className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-[#F8FAFC]">Nenhuma conversa selecionada</h3>
              <p className="text-xs max-w-sm text-[#94A3B8]">
                Selecione um canal de setor ou conversa direta no menu lateral para iniciar a
                interação da equipe em tempo real.
              </p>
              <Button
                type="button"
                onClick={() => setIsNewDirectOpen(true)}
                className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs font-semibold rounded-xl shimmer-sheen"
              >
                <Plus className="w-4 h-4 mr-1.5" />
                Iniciar Nova Conversa
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <NewDirectChatModal
        isOpen={isNewDirectOpen}
        onClose={() => setIsNewDirectOpen(false)}
        onSelectConversation={(conv) => {
          handleSelectConversation(conv)
          loadConversations()
        }}
      />

      <CreateChannelModal
        isOpen={isCreateChannelOpen}
        onClose={() => setIsCreateChannelOpen(false)}
        onCreated={(channel) => {
          handleSelectConversation(channel)
          loadConversations()
        }}
      />
    </div>
  )
}
