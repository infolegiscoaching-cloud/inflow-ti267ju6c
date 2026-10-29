import React, { useState, useEffect, useRef } from 'react'
import {
  QrCode,
  Loader2,
  RefreshCw,
  CheckCircle2,
  Unlink,
  Copy,
  Smartphone,
  ShieldAlert,
  History,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { whatsappService } from '@/services/dataService'
import { extractUserSectors, userMatchesSector } from '@/lib/formatters'
import type { WhatsAppNumberRecord, UserRecord } from '@/types'

interface WhatsAppQrModalProps {
  isOpen: boolean
  onClose: () => void
  numberRecord: WhatsAppNumberRecord | null
  isGestor?: boolean
  currentUser?: UserRecord | null
  allSectors?: Array<{ id: string; name: string }>
  onStatusChange: () => void
}

// Conexão do WhatsApp por QR code:
// cria a instância na Evolution API, mostra o QR/código de pareamento na tela
// e verifica a conexão a cada 5 segundos até o chip parear.
// Regras de permissão: gestor conecta qualquer linha; colaborador conecta as linhas
// dos seus setores (array 'setores', fallback 'sector', equivalências) ou atribuições ativas.
export const WhatsAppQrModal: React.FC<WhatsAppQrModalProps> = ({
  isOpen,
  onClose,
  numberRecord,
  isGestor = true,
  currentUser = null,
  allSectors = [],
  onStatusChange,
}) => {
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)
  const [qrImg, setQrImg] = useState('')
  const [pairingCode, setPairingCode] = useState('')
  const [status, setStatus] = useState<string>('')
  const [instanceName, setInstanceName] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [copiedWebhook, setCopiedWebhook] = useState(false)
  const [syncingHistory, setSyncingHistory] = useState(false)
  const [webhookInfo, setWebhookInfo] = useState<{
    status: string
    url: string
    error?: string
  } | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }

  // Lista unificada de setores do usuário atual para validação de permissão
  const rawUserSectors: string[] = extractUserSectors(currentUser)
  if (rawUserSectors.length === 0) {
    rawUserSectors.push('Geral')
  }

  const isUserSector = (numSector?: string): boolean => {
    if (!numSector) return false
    return userMatchesSector(currentUser, numSector, allSectors)
  }

  // Permissão para conectar QR: gestor conecta qualquer um; colaborador conecta se for do seu setor
  const hasPermission = isGestor || !currentUser || isUserSector(numberRecord?.sector)

  const conectar = async () => {
    if (!numberRecord) return

    if (!hasPermission) {
      const permMsg = `Você não possui permissão para conectar o WhatsApp do setor ${numberRecord.sector || 'selecionado'}. Apenas colaboradores deste setor ou gestores podem parear.`
      setError(permMsg)
      toast({
        title: 'Permissão negada',
        description: permMsg,
        variant: 'destructive',
      })
      return
    }

    setLoading(true)
    setError('')
    setQrImg('')
    setPairingCode('')
    try {
      const res = await whatsappService.obterQrConexao(numberRecord.id)
      if (res.success) {
        setInstanceName(res.instance_name || '')
        setStatus(res.status || '')
        if (res.webhook) {
          setWebhookInfo(res.webhook)
        }
        if (res.status === 'conectado') {
          setQrImg('')
          setPairingCode('')
        } else {
          setQrImg(res.qr || '')
          setPairingCode(res.pairingCode || '')
        }
      } else {
        const errMsg = res.error || 'Falha ao comunicar com a Evolution API.'
        setError(errMsg)
        toast({
          title: 'Erro ao gerar QR Code',
          description: errMsg,
          variant: 'destructive',
        })
      }
    } catch (err: any) {
      const realError =
        err?.response?.data?.error ||
        err?.response?.message ||
        err?.data?.error ||
        err?.message ||
        String(err)
      setError(realError)
      toast({
        title: 'Falha na conexão com a Evolution API',
        description: realError,
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  // Ao abrir: conecta e inicia o polling de status
  useEffect(() => {
    if (isOpen && numberRecord) {
      setError('')
      setStatus(numberRecord.status || '')
      setInstanceName(numberRecord.evolution_instance_name || '')
      setWebhookInfo(
        numberRecord.evolution_webhook_status
          ? {
              status: numberRecord.evolution_webhook_status,
              url:
                numberRecord.evolution_webhook_url ||
                `${(import.meta.env.VITE_POCKETBASE_URL || '').replace(/\/$/, '')}/backend/v1/whatsapp/webhook`,
              error: numberRecord.evolution_webhook_error || '',
            }
          : null,
      )
      setQrImg('')
      setPairingCode('')
      conectar()
      stopPolling()
      pollRef.current = setInterval(async () => {
        try {
          const st = await whatsappService.sincronizarStatusConexao(numberRecord.id)
          if (st.success) {
            if (st.webhook) {
              setWebhookInfo(st.webhook)
            }
            if (st.status === 'conectado') {
              setStatus('conectado')
              setQrImg('')
              setPairingCode('')
              stopPolling()
              if (st.webhook?.status === 'falha') {
                toast({
                  title: 'WhatsApp conectado, mas webhook falhou',
                  description:
                    'Cadastre manualmente o webhook MESSAGES_UPSERT na Evolution com o botão abaixo.',
                  variant: 'destructive',
                })
              } else {
                toast({
                  title: '✅ WhatsApp conectado!',
                  description: `Instância ${st.instance_name || ''} pareada e webhook configurado com sucesso.`,
                })
              }
              onStatusChange()
            }
          }
        } catch (_) {
          // silencioso — tenta de novo no próximo ciclo
        }
      }, 5000)
    }
    return stopPolling
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, numberRecord?.id])

  const handleCopiarPairing = () => {
    if (!pairingCode) return
    navigator.clipboard.writeText(pairingCode)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
    toast({ title: 'Código copiado!' })
  }

  const handleCopiarWebhook = () => {
    const targetUrl =
      webhookInfo?.url ||
      `${(import.meta.env.VITE_POCKETBASE_URL || '').replace(/\/$/, '')}/backend/v1/whatsapp/webhook`
    navigator.clipboard.writeText(targetUrl)
    setCopiedWebhook(true)
    setTimeout(() => setCopiedWebhook(false), 2000)
    toast({
      title: 'Webhook copiado!',
      description: 'URL do Webhook copiada para a área de transferência.',
    })
  }

  const handleDesconectar = async () => {
    if (!numberRecord) return
    if (
      !confirm(
        'Desconectar o WhatsApp deste setor? A instância será removida da Evolution API e o chip precisará parear de novo com um novo QR.',
      )
    )
      return
    try {
      await whatsappService.desconectarInstancia(numberRecord.id)
      toast({
        title: 'Instância desconectada',
        description: 'Gere um novo QR para parear outro chip neste número.',
      })
      setStatus('aguardando_credenciais')
      setQrImg('')
      setPairingCode('')
      onStatusChange()
      onClose()
    } catch (err: any) {
      toast({
        title: 'Erro ao desconectar',
        description: err.message,
        variant: 'destructive',
      })
    }
  }

  const conectado = status === 'conectado'

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md bg-[#161922] border-white/10">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-[#F8FAFC]">
                Conectar WhatsApp • {numberRecord?.sector}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#94A3B8]">
                {numberRecord?.display_name} — escaneie com o chip do setor
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          {/* Status da instância */}
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#0F111A] border border-white/10 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  conectado ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                }`}
              />
              <span className="font-semibold text-[#CBD5E1] truncate">
                {conectado ? 'Conectado' : 'Aguardando pareamento'}
                {instanceName ? ` • ${instanceName}` : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={conectar}
              disabled={loading}
              title="Atualizar QR"
              className="p-1.5 rounded-lg text-[#64748B] hover:text-emerald-400 hover:bg-[#1B1F2A] transition-colors shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold block">Erro ao conectar</span>
                <span className="leading-relaxed">{error}</span>
              </div>
            </div>
          )}

          {loading && (
            <div className="p-10 text-center">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-400 mx-auto" />
              <p className="text-xs text-[#94A3B8] mt-3">
                Criando instância e gerando QR na Evolution API...
              </p>
            </div>
          )}

          {!loading && conectado && (
            <div className="space-y-3">
              <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-center space-y-2">
                <CheckCircle2 className="w-9 h-9 text-emerald-400 mx-auto" />
                <p className="text-sm font-bold text-emerald-400">WhatsApp conectado!</p>
                <p className="text-xs text-emerald-400/90 leading-relaxed">
                  A instância <strong>{instanceName}</strong> está pareada e pronta para receber
                  mensagens na Fila Central de Atendimentos.
                </p>
              </div>

              {/* Sincronização manual de histórico recente */}
              <div className="p-3.5 rounded-xl bg-[#0F111A] border border-white/10 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <span className="font-semibold text-[#CBD5E1] block text-[11px]">
                        Histórico de Conversas do WhatsApp
                      </span>
                      <span className="text-[10px] text-[#64748B]">
                        Importa conversas anteriores registradas no chip para o Inflow
                      </span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      if (!numberRecord || syncingHistory) return
                      setSyncingHistory(true)
                      try {
                        const res = await whatsappService.importarHistorico(numberRecord.id)
                        if (res.imported > 0) {
                          toast({
                            title: 'Histórico sincronizado!',
                            description: `${res.imported} mensagem${res.imported === 1 ? '' : 's'} importada${res.imported === 1 ? '' : 's'} com sucesso do WhatsApp.`,
                          })
                        } else {
                          toast({
                            title: 'Nenhuma mensagem importada',
                            description:
                              res.explanation ||
                              'Não foram encontradas mensagens anteriores na Evolution API para este número.',
                            variant: 'default',
                          })
                        }
                        onStatusChange()
                      } catch (err: any) {
                        toast({
                          title: 'Erro ao sincronizar histórico',
                          description:
                            err?.message || 'Falha ao buscar histórico na Evolution API.',
                          variant: 'destructive',
                        })
                      } finally {
                        setSyncingHistory(false)
                      }
                    }}
                    disabled={syncingHistory}
                    className="h-7 text-[11px] px-2.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/30 gap-1 font-semibold shrink-0 cursor-pointer"
                  >
                    {syncingHistory ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <History className="w-3 h-3" />
                    )}
                    <span>{syncingHistory ? 'Sincronizando...' : 'Sincronizar histórico'}</span>
                  </Button>
                </div>
              </div>

              {/* Status do Webhook MESSAGES_UPSERT */}
              {webhookInfo?.status === 'falha' ? (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs space-y-2">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block text-amber-400">
                        Atenção: Registro automático do Webhook falhou
                      </span>
                      <p className="text-[11px] text-amber-400/90 leading-relaxed mt-0.5">
                        A instância conectou, mas a Evolution API não respondeu ao registro do
                        webhook. Cadastre manualmente a URL abaixo na sua Evolution API com o evento{' '}
                        <strong>MESSAGES_UPSERT</strong>:
                      </p>
                    </div>
                  </div>

                  {webhookInfo.error && (
                    <p className="text-[10px] text-rose-400 font-mono bg-[#0F111A] p-1.5 rounded border border-white/10">
                      Motivo: {webhookInfo.error}
                    </p>
                  )}

                  <div className="bg-[#0F111A] p-2 rounded-lg border border-white/10 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-[#CBD5E1] truncate select-all">
                      {webhookInfo.url ||
                        `${(import.meta.env.VITE_POCKETBASE_URL || '').replace(/\/$/, '')}/backend/v1/whatsapp/webhook`}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleCopiarWebhook}
                      className="h-6 text-[10px] px-2 bg-amber-600 hover:bg-amber-500 text-white shrink-0 gap-1 font-semibold"
                    >
                      {copiedWebhook ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedWebhook ? 'Copiado!' : 'Copiar Webhook'}</span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[#0F111A] border border-white/10 text-[#CBD5E1] text-xs flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-semibold text-emerald-400 block text-[11px]">
                        Webhook configurado automaticamente
                      </span>
                      <span className="text-[10px] text-[#64748B] font-mono truncate block">
                        Evento MESSAGES_UPSERT ativo na Evolution
                      </span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleCopiarWebhook}
                    className="h-7 text-[11px] text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-[#1B1F2A] shrink-0 gap-1 px-2"
                  >
                    {copiedWebhook ? (
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedWebhook ? 'Copiado' : 'Copiar URL'}</span>
                  </Button>
                </div>
              )}
            </div>
          )}

          {!loading && !conectado && qrImg && (
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-center space-y-3">
              <img
                src={qrImg}
                alt="QR Code WhatsApp"
                className="mx-auto rounded-lg bg-white p-2 keep-white"
              />
              {pairingCode && (
                <div className="rounded-xl bg-[#161922] border border-white/10 p-3">
                  <p className="text-[11px] text-[#94A3B8] flex items-center justify-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5" />
                    Ou digite no celular (Aparelhos conectados → Conectar com número):
                  </p>
                  <div className="flex items-center justify-center gap-2 mt-1">
                    <p className="text-lg font-black tracking-widest text-emerald-400">
                      {pairingCode}
                    </p>
                    <button
                      type="button"
                      onClick={handleCopiarPairing}
                      className="p-1.5 rounded-md text-[#64748B] hover:text-emerald-400 hover:bg-[#1B1F2A] transition-colors"
                      title="Copiar código"
                    >
                      {copied ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}
              <div className="text-[11px] text-[#94A3B8] space-y-0.5">
                <p>
                  <strong>1.</strong> Abra o WhatsApp do chip no celular
                </p>
                <p>
                  <strong>2.</strong> Aparelhos conectados → Conectar aparelho
                </p>
                <p>
                  <strong>3.</strong> Aponte a câmera para o QR (expira em ~1 min — clique em
                  atualizar para renovar)
                </p>
              </div>
              <p className="text-[10px] text-[#64748B] flex items-center justify-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Verificando conexão automaticamente a cada 5 segundos...
              </p>
            </div>
          )}

          {!loading && !conectado && !qrImg && !error && (
            <div className="p-6 rounded-2xl bg-[#0F111A] border border-dashed border-white/15 text-center">
              <QrCode className="w-8 h-8 text-[#475569] mx-auto" />
              <p className="text-xs text-[#94A3B8] mt-2">
                QR não disponível agora — clique em atualizar para gerar novamente.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {conectado && isGestor ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDesconectar}
                className="text-xs text-rose-400 border-rose-500/30 hover:bg-rose-500/10 gap-1.5"
              >
                <Unlink className="w-3.5 h-3.5" />
                Desconectar
              </Button>
            ) : (
              <span />
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="text-xs border-white/10 bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC] hover:border-white/20"
            >
              Fechar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
