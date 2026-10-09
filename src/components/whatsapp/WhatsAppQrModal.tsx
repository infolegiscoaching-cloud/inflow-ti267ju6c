import React, { useState, useEffect, useRef } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import {
  QrCode,
  Loader2,
  RefreshCw,
  CheckCircle2,
  Unlink,
  Copy,
  Smartphone,
  ShieldAlert,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { whatsappService } from '@/services/dataService'
import type { WhatsAppNumberRecord } from '@/types'

interface WhatsAppQrModalProps {
  isOpen: boolean
  onClose: () => void
  numberRecord: WhatsAppNumberRecord | null
  onStatusChange: () => void
}

// Conexão do WhatsApp por QR code (padrão do Sistema Financeiro):
// cria a instância na Evolution API, mostra o QR/código de pareamento na tela
// e verifica a conexão a cada 5 segundos até o chip parear.
export const WhatsAppQrModal: React.FC<WhatsAppQrModalProps> = ({
  isOpen,
  onClose,
  numberRecord,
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
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }

  const conectar = async () => {
    if (!numberRecord) return
    setLoading(true)
    setError('')
    setQrImg('')
    setPairingCode('')
    try {
      const res = await whatsappService.obterQrConexao(numberRecord.id)
      if (res.success) {
        setInstanceName(res.instance_name || '')
        setStatus(res.status || '')
        if (res.status === 'conectado') {
          setQrImg('')
          setPairingCode('')
        } else {
          setQrImg(res.qr || '')
          setPairingCode(res.pairingCode || '')
        }
      } else {
        setError(res.error || 'Falha ao comunicar com a Evolution API.')
      }
    } catch (err: any) {
      setError(err?.response?.message || err?.message || String(err))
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
      setQrImg('')
      setPairingCode('')
      conectar()
      stopPolling()
      pollRef.current = setInterval(async () => {
        try {
          const st = await whatsappService.sincronizarStatusConexao(numberRecord.id)
          if (st.success && st.status === 'conectado') {
            setStatus('conectado')
            setQrImg('')
            setPairingCode('')
            stopPolling()
            toast({
              title: '✅ WhatsApp conectado!',
              description: `Instância ${st.instance_name || ''} pareada com sucesso.`,
            })
            onStatusChange()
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
      <DialogContent className="max-w-md bg-white">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/10 text-emerald-600 flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-slate-900">
                Conectar WhatsApp • {numberRecord?.sector}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                {numberRecord?.display_name} — escaneie com o chip do setor
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          {/* Status da instância */}
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  conectado ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                }`}
              />
              <span className="font-semibold text-slate-700 truncate">
                {conectado ? 'Conectado' : 'Aguardando pareamento'}
                {instanceName ? ` • ${instanceName}` : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={conectar}
              disabled={loading}
              title="Atualizar QR"
              className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-white transition-colors shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold block">Erro ao conectar</span>
                <span className="leading-relaxed">{error}</span>
              </div>
            </div>
          )}

          {loading && (
            <div className="p-10 text-center">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
              <p className="text-xs text-slate-500 mt-3">
                Criando instância e gerando QR na Evolution API...
              </p>
            </div>
          )}

          {!loading && conectado && (
            <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <p className="text-sm font-bold text-emerald-800">WhatsApp conectado!</p>
              <p className="text-xs text-emerald-700">
                As mensagens deste número já entram na Fila Central de Atendimentos. O webhook
                MESSAGES_UPSERT é registrado automaticamente na instância.
              </p>
            </div>
          )}

          {!loading && !conectado && qrImg && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-center space-y-3">
              <img src={qrImg} alt="QR Code WhatsApp" className="mx-auto rounded-lg bg-white p-2" />
              {pairingCode && (
                <div className="rounded-xl bg-white border border-emerald-100 p-3">
                  <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5" />
                    Ou digite no celular (Aparelhos conectados → Conectar com número):
                  </p>
                  <div className="flex items-center justify-center gap-2 mt-1">
                    <p className="text-lg font-black tracking-widest text-emerald-700">
                      {pairingCode}
                    </p>
                    <button
                      type="button"
                      onClick={handleCopiarPairing}
                      className="p-1.5 rounded-md text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors"
                      title="Copiar código"
                    >
                      {copied ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}
              <div className="text-[11px] text-slate-500 space-y-0.5">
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
              <p className="text-[10px] text-slate-400 flex items-center justify-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Verificando conexão automaticamente a cada 5 segundos...
              </p>
            </div>
          )}

          {!loading && !conectado && !qrImg && !error && (
            <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center">
              <QrCode className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs text-slate-500 mt-2">
                QR não disponível agora — clique em atualizar para gerar novamente.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {conectado ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDesconectar}
                className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 gap-1.5"
              >
                <Unlink className="w-3.5 h-3.5" />
                Desconectar
              </Button>
            ) : (
              <span />
            )}
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="text-xs">
              Fechar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
