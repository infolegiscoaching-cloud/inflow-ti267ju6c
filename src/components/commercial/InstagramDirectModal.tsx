import React, { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { InstagramMessageRecord, UserRecord, InstagramChannelRecord } from '@/types'
import { instagramService } from '@/services/dataService'
import { useToast } from '@/hooks/use-toast'
import { normalizeOperatorName, parseMessageText } from '@/lib/formatters'
import { OutboundSenderBadge } from '@/components/commercial/OutboundSenderBadge'
import { ChatMediaAttachment } from '@/components/commercial/ChatMediaAttachment'
import { ContactCardBubble, parseVCardFromMessage } from '@/components/commercial/ContactCardBubble'
import { WhatsAppEmojiPicker } from '@/components/whatsapp/WhatsAppEmojiPicker'
import {
  Instagram,
  Send,
  User,
  Clock,
  Sparkles,
  CheckCheck,
  AlertCircle,
  HelpCircle,
  Reply,
  X,
} from 'lucide-react'

interface InstagramDirectModalProps {
  isOpen: boolean
  onClose: () => void
  recipientId: string
  recipientUsername?: string
  recipientName?: string
  sector?: string
  allMessages: InstagramMessageRecord[]
  currentUser: UserRecord | null
  activeChannel?: InstagramChannelRecord | null
  onMessageSent: () => Promise<void>
}

export const InstagramDirectModal: React.FC<InstagramDirectModalProps> = ({
  isOpen,
  onClose,
  recipientId,
  recipientUsername,
  recipientName,
  sector = 'Cursos & Comercial',
  allMessages,
  currentUser,
  activeChannel,
  onMessageSent,
}) => {
  const { toast } = useToast()
  const [replyText, setReplyText] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [replyingToMessage, setReplyingToMessage] = useState<InstagramMessageRecord | null>(null)

  // Mensagens filtradas para este contato
  const conversation = allMessages
    .filter(
      (m) =>
        m.sender_id === recipientId ||
        (m.sender_username &&
          recipientUsername &&
          m.sender_username.toLowerCase() === recipientUsername.toLowerCase()),
    )
    .sort((a, b) => new Date(a.created).getTime() - new Date(b.created).getTime())

  const operatorDisplayName = normalizeOperatorName(currentUser?.name || 'Colaborador Comercial')

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!replyText.trim() || isSending) return

    setIsSending(true)
    // Se estiver respondendo a uma mensagem no Direct, embute o quote amigável no texto
    const textToSend = replyingToMessage
      ? `> ${replyingToMessage.sender_name || replyingToMessage.sender_username || 'Mensagem'}: ${replyingToMessage.text?.slice(0, 150) || ''}\n\n${replyText.trim()}`
      : replyText.trim()

    try {
      // Chama o hook backend que prefixa com [Nome Atendente]: e tenta envio real
      // Se não houver credenciais, salva com elegância no histórico do Instagram e CRM
      const res = await instagramService.sendMessage({
        channelId: activeChannel?.id,
        recipientId,
        recipientUsername: recipientUsername || `@${recipientId}`,
        recipientName: recipientName || recipientUsername || recipientId,
        text: textToSend,
        operatorName: operatorDisplayName,
      })

      if (res.success) {
        toast({
          title: 'Mensagem enviada no Instagram Direct!',
          description: `Identificada como enviada por ${operatorDisplayName}.`,
        })
        setReplyText('')
        setReplyingToMessage(null)
        await onMessageSent()
      } else {
        toast({
          title: 'Aviso de envio',
          description: res.error || 'Mensagem registrada localmente no histórico.',
          variant: 'destructive',
        })
      }
    } catch (err: any) {
      // Fallback seguro usando saveLocalMessage
      try {
        await instagramService.saveLocalMessage({
          channelId: activeChannel?.id,
          direction: 'outbound',
          senderId: recipientId,
          senderUsername: recipientUsername,
          senderName: recipientName,
          text: textToSend,
          operatorUserId: currentUser?.id,
          operatorName: operatorDisplayName,
          sector,
        })
        toast({
          title: 'Resposta registrada com sucesso!',
          description: `Identificada no histórico como ${operatorDisplayName}.`,
        })
        setReplyText('')
        setReplyingToMessage(null)
        await onMessageSent()
      } catch (saveErr: any) {
        toast({
          title: 'Erro ao enviar mensagem',
          description: saveErr.message || err.message,
          variant: 'destructive',
        })
      }
    } finally {
      setIsSending(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
        {/* Header do Chat Instagram */}
        <div className="p-4 bg-gradient-to-r from-pink-600 via-rose-600 to-indigo-600 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0 border border-white/30">
              <Instagram className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <DialogTitle className="text-base font-bold text-white truncate">
                  {recipientName || recipientUsername || `@${recipientId}`}
                </DialogTitle>
                <Badge className="bg-white/25 text-white border-white/40 text-[10px]">Direct</Badge>
              </div>
              <DialogDescription className="text-xs text-pink-100 flex items-center gap-1.5 mt-0.5">
                <span>{recipientUsername || `@${recipientId}`}</span>
                <span>•</span>
                <span>Setor: {sector}</span>
              </DialogDescription>
            </div>
          </div>

          <div className="text-right text-xs text-white/90 hidden sm:block">
            <span className="text-[11px] block text-pink-100">Atendendo agora:</span>
            <strong className="font-bold text-white">{operatorDisplayName}</strong>
          </div>
        </div>

        {/* Histórico das Mensagens */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0F111A] min-h-[260px] max-h-[380px]">
          {conversation.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B] space-y-2">
              <Instagram className="w-8 h-8 text-pink-400/70 mx-auto" />
              <p className="font-medium text-[#94A3B8]">Nenhuma mensagem neste chat ainda</p>
              <p className="text-[11px] text-[#64748B]">
                Envie uma resposta abaixo para iniciar o atendimento pelo Direct.
              </p>
            </div>
          ) : (
            conversation.map((msg) => {
              const isOutbound = msg.direction === 'outbound'
              return (
                <div
                  key={msg.id}
                  className={`group/igmsg relative flex flex-col ${isOutbound ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`relative max-w-[80%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs leading-relaxed ${
                      isOutbound
                        ? 'bg-gradient-to-r from-pink-600 to-rose-600 text-white rounded-tr-xs'
                        : 'bg-[#1B1F2A] text-[#F8FAFC] border border-white/10 rounded-tl-xs'
                    }`}
                  >
                    {/* Botão de Responder na mensagem do Direct */}
                    <button
                      type="button"
                      onClick={() => setReplyingToMessage(msg)}
                      title="Responder a esta mensagem"
                      className={`absolute -top-2.5 ${
                        isOutbound ? '-left-7' : '-right-7'
                      } opacity-0 group-hover/igmsg:opacity-100 focus:opacity-100 transition-opacity p-1.5 rounded-full bg-[#161922] hover:bg-pink-600 hover:text-white text-[#94A3B8] border border-white/10 shadow-md cursor-pointer z-10`}
                    >
                      <Reply className="w-3 h-3" />
                    </button>
                    {!isOutbound && (
                      <span className="text-[10px] font-bold text-pink-600 block mb-0.5">
                        {msg.sender_name || msg.sender_username || `@${msg.sender_id}`}
                      </span>
                    )}

                    {(() => {
                      const contactData = parseVCardFromMessage({
                        text: msg.text,
                      })

                      if (contactData) {
                        return (
                          <ContactCardBubble
                            contact={contactData}
                            channel="Instagram"
                            sector={sector}
                            isOutbound={isOutbound}
                          />
                        )
                      }

                      return (
                        <>
                          {/* Exibir mídia se presente */}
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
                                collectionName: msg.collectionName || 'instagram_messages',
                              }}
                              isOutbound={isOutbound}
                            />
                          )}

                          {(() => {
                            const parsed = parseMessageText(
                              msg.text,
                              msg.operator_name || (isOutbound ? operatorDisplayName : undefined),
                            )
                            // Se tem mídia e o texto é apenas o placeholder [Áudio recebido...], omitir o texto redundante
                            if (
                              msg.media_type &&
                              parsed.bodyText &&
                              parsed.bodyText.startsWith('[')
                            ) {
                              return null
                            }
                            return (
                              <p className="whitespace-pre-wrap">
                                {isOutbound && (parsed.hasOperatorPrefix || parsed.operatorName) ? (
                                  <>
                                    <OutboundSenderBadge
                                      operatorName={parsed.operatorName || operatorDisplayName}
                                      className="font-bold text-white"
                                    />
                                    <span>{parsed.bodyText}</span>
                                  </>
                                ) : (
                                  <span>{parsed.bodyText}</span>
                                )}
                              </p>
                            )
                          })()}
                        </>
                      )
                    })()}

                    <div
                      className={`flex items-center gap-1 text-[9px] mt-1.5 justify-end ${
                        isOutbound ? 'text-pink-100' : 'text-[#64748B]'
                      }`}
                    >
                      <Clock className="w-2.5 h-2.5" />
                      <span>
                        {new Date(msg.created).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {isOutbound && <CheckCheck className="w-3 h-3 text-pink-200 inline ml-0.5" />}
                    </div>
                  </div>

                  {isOutbound && (msg.operator_name || operatorDisplayName) && (
                    <span className="text-[10px] text-[#64748B] mt-0.5 pr-1 flex items-center gap-1">
                      <User className="w-3 h-3 text-[#64748B]" />
                      Enviado por{' '}
                      <OutboundSenderBadge
                        operatorName={msg.operator_name || operatorDisplayName}
                        suffix=""
                        className="font-bold text-[#94A3B8]"
                      />
                    </span>
                  )}
                </div>
              )
            })
          )}
        </div>

        {/* Input e Envio de Resposta */}
        <form onSubmit={handleSend} className="p-3 bg-[#161922] border-t border-white/10 space-y-2">
          {/* Barra de Citação / Quote Ativa no Instagram Direct */}
          {replyingToMessage && (
            <div className="flex items-center justify-between p-2 rounded-xl bg-[#0F111A] border-l-4 border-pink-500 border-y border-r border-white/10 shadow-sm animate-in fade-in slide-in-from-bottom-1 duration-150">
              <div className="min-w-0 flex-1 pr-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-pink-400">
                  <Reply className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    Respondendo a{' '}
                    {replyingToMessage.sender_name ||
                      replyingToMessage.sender_username ||
                      'Mensagem'}
                  </span>
                </div>
                <p className="text-xs text-[#CBD5E1] line-clamp-1 italic mt-0.5">
                  {replyingToMessage.text || 'Anexo ou mídia'}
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

          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
            <span className="flex items-center gap-1 font-medium">
              <Sparkles className="w-3.5 h-3.5 text-pink-600" />
              Sua resposta será assinada com:{' '}
              <strong className="text-[#F8FAFC] font-bold">{operatorDisplayName}:</strong>
            </span>
            <span className="text-[10px] text-[#64748B]">Pressione Enviar</span>
          </div>

          <div className="flex items-end gap-2">
            <WhatsAppEmojiPicker
              disabled={isSending}
              onSelectEmoji={(emoji) => setReplyText((prev) => prev + emoji)}
              buttonClassName="w-10 h-10 rounded-xl text-[#94A3B8] hover:text-pink-400 hover:bg-[#1B1F2A] flex items-center justify-center shrink-0 transition-colors border border-white/10"
            />
            <Textarea
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Digite sua resposta para o Instagram Direct..."
              className="min-h-[50px] max-h-[100px] text-xs resize-none bg-[#0F111A] border-white/10"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSend(e)
                }
              }}
            />
            <Button
              type="submit"
              disabled={isSending || !replyText.trim()}
              className="h-10 bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-700 hover:to-rose-700 text-white px-4 shrink-0 gap-1.5"
            >
              <Send className="w-4 h-4" />
              <span>{isSending ? 'Enviando...' : 'Responder'}</span>
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
