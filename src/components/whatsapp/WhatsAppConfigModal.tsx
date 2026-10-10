import React, { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  KeyRound,
  ShieldAlert,
  CheckCircle2,
  Globe,
  Copy,
  Check,
  Sparkles,
  Server,
  Bot,
  ExternalLink,
  QrCode,
  Loader2,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { whatsappService } from '@/services/dataService'
import type { WhatsAppNumberRecord } from '@/types'

interface WhatsAppConfigModalProps {
  isOpen: boolean
  onClose: () => void
  numberRecord: WhatsAppNumberRecord | null
  onSaved: () => void
}

export const WhatsAppConfigModal: React.FC<WhatsAppConfigModalProps> = ({
  isOpen,
  onClose,
  numberRecord,
  onSaved,
}) => {
  const { toast } = useToast()
  const [phoneNumber, setPhoneNumber] = useState('')
  const [evolutionServerUrl, setEvolutionServerUrl] = useState('')
  const [evolutionApiKey, setEvolutionApiKey] = useState('')
  const [evolutionInstanceName, setEvolutionInstanceName] = useState('')
  const [aiAutoReply, setAiAutoReply] = useState<boolean>(true)
  const [webhookVerifyToken, setWebhookVerifyToken] = useState('')
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState<'aguardando_credenciais' | 'conectado' | 'inativo'>(
    'aguardando_credenciais',
  )
  const [showMetaFallback, setShowMetaFallback] = useState(false)
  const [phoneNumberId, setPhoneNumberId] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [wabaId, setWabaId] = useState('')

  const [qrCarregando, setQrCarregando] = useState(false)
  const [qrImg, setQrImg] = useState('')
  const [qrPairingCode, setQrPairingCode] = useState('')

  // Cria/obtém a instância na Evolution e mostra o QR para parear o chip do setor
  const handleConectarQr = async () => {
    if (!numberRecord) return
    setQrCarregando(true)
    setQrImg('')
    setQrPairingCode('')
    try {
      const res = await whatsappService.obterQrConexao(numberRecord.id)
      if (res.success) {
        setQrImg(res.qr || '')
        setQrPairingCode(res.pairingCode || '')
        if (res.status === 'conectado') {
          toast({ title: '✅ Número já conectado!', description: `Instância ${res.instance_name}` })
        } else if (!res.qr && !res.pairingCode) {
          toast({
            title: 'QR não disponível',
            description: 'Tente novamente em alguns segundos.',
            variant: 'destructive',
          })
        }
      } else {
        toast({ title: 'Erro ao conectar', description: res.error, variant: 'destructive' })
      }
    } catch (err: any) {
      toast({
        title: 'Erro ao conectar',
        description: err?.response?.message || err?.message || String(err),
        variant: 'destructive',
      })
    } finally {
      setQrCarregando(false)
    }
  }

  const [isSaving, setIsSaving] = useState(false)
  const [copiedWebhook, setCopiedWebhook] = useState(false)

  // Webhook oficial do Inflow para a Evolution API
  const backendBase = (import.meta.env.VITE_POCKETBASE_URL || '').replace(/\/$/, '')
  const webhookUrl = `${backendBase}/backend/v1/whatsapp/webhook`

  useEffect(() => {
    if (numberRecord) {
      setPhoneNumber(numberRecord.phone_number || '')
      setEvolutionServerUrl(numberRecord.evolution_server_url || '')
      setEvolutionApiKey(numberRecord.evolution_api_key || '')
      setEvolutionInstanceName(
        numberRecord.evolution_instance_name ||
          (numberRecord.sector ? `infolegis_${numberRecord.sector.toLowerCase()}` : ''),
      )
      setAiAutoReply(numberRecord.ai_auto_reply ?? true)
      setWebhookVerifyToken(numberRecord.webhook_verify_token || 'inflow_wa_webhook_token_2026')
      setNotes(numberRecord.notes || '')
      setStatus(numberRecord.status || 'aguardando_credenciais')

      // Meta fallback
      setPhoneNumberId(numberRecord.phone_number_id || '')
      setAccessToken(numberRecord.access_token || '')
      setWabaId(numberRecord.waba_id || '')
      if (numberRecord.phone_number_id && !numberRecord.evolution_server_url) {
        setShowMetaFallback(true)
      }
    }
  }, [numberRecord])

  const handleCopyWebhook = () => {
    navigator.clipboard.writeText(webhookUrl)
    setCopiedWebhook(true)
    setTimeout(() => setCopiedWebhook(false), 2000)
    toast({
      title: 'URL copiada!',
      description: 'URL do Webhook copiada para cadastrar no servidor da Evolution API.',
    })
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!numberRecord) return

    setIsSaving(true)
    try {
      const hasEvolutionCreds = Boolean(
        evolutionServerUrl.trim() && evolutionApiKey.trim() && evolutionInstanceName.trim(),
      )
      const hasMetaCreds = Boolean(phoneNumberId.trim() && accessToken.trim())
      const hasAnyCredentials = hasEvolutionCreds || hasMetaCreds

      const finalStatus = hasAnyCredentials
        ? status === 'aguardando_credenciais'
          ? 'conectado'
          : status
        : 'aguardando_credenciais'

      await whatsappService.updateNumberConfig(numberRecord.id, {
        phone_number: phoneNumber.trim(),
        evolution_server_url: evolutionServerUrl.trim(),
        evolution_api_key: evolutionApiKey.trim(),
        evolution_instance_name: evolutionInstanceName.trim(),
        ai_auto_reply: aiAutoReply,
        phone_number_id: phoneNumberId.trim(),
        access_token: accessToken.trim(),
        waba_id: wabaId.trim(),
        webhook_verify_token: webhookVerifyToken.trim() || 'inflow_wa_webhook_token_2026',
        status: finalStatus,
        notes: notes.trim(),
      })

      toast({
        title: 'Configurações salvas',
        description: `Configurações da Evolution API (${numberRecord.sector}) atualizadas com sucesso.`,
      })
      onSaved()
      onClose()
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar',
        description: err.message || 'Não foi possível atualizar as configurações.',
        variant: 'destructive',
      })
    } finally {
      setIsSaving(false)
    }
  }

  const isConfigured = Boolean(
    (numberRecord?.evolution_server_url && numberRecord?.evolution_api_key) ||
    (numberRecord?.access_token && numberRecord?.phone_number_id),
  )

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-white">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/10 text-emerald-600 flex items-center justify-center">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-900">
                Integração WhatsApp Evolution API • Setor {numberRecord?.sector}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Conexão do número da empresa via Evolution API v2 com suporte a múltiplos números e
                Agente de IA da Infolegis
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Warning card when credentials are empty */}
        {!isConfigured && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block mb-0.5">
                Aguardando Credenciais da Evolution API
              </span>
              <p className="text-amber-700 leading-relaxed">
                As credenciais da Evolution API ainda não foram configuradas para este número. O
                módulo permanece em modo seguro (aguardando credenciais) sem quebrar nada do
                sistema. Assim que você preencher a <strong>URL do Servidor</strong>,{' '}
                <strong>API Key</strong> e <strong>Nome da Instância</strong> abaixo, o status
                mudará para conectado.
              </p>
            </div>
          </div>
        )}

        {/* Box da URL de Webhook com botão de cópia com destaque */}
        <div className="p-3.5 rounded-xl bg-slate-900 text-slate-200 text-xs space-y-2 border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-emerald-400">
              <Globe className="w-4 h-4" />
              URL do Webhook para cadastrar na Evolution API
            </span>
            <Button
              type="button"
              size="sm"
              onClick={handleCopyWebhook}
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1 px-2.5 font-medium"
            >
              {copiedWebhook ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedWebhook ? 'Copiado!' : 'Copiar URL do Webhook'}</span>
            </Button>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Cadastre esta URL na sua instância da Evolution API (evento <code>messages.upsert</code>
            ) para que as mensagens dos clientes cheguem em tempo real na Fila de Atendimentos:
          </p>
          <div className="bg-slate-950 p-2.5 rounded-lg font-mono text-[11px] text-emerald-300 break-all select-all border border-slate-800 flex items-center justify-between">
            <span>{webhookUrl}</span>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4 pt-1">
          {/* Dados Principais do Número e Status */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Número de Telefone Comercial
              </Label>
              <Input
                placeholder="Ex: +55 67 99999-9999"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="text-xs h-9"
              />
              <span className="text-[11px] text-slate-400">
                Número oficial do setor {numberRecord?.sector}
              </span>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">Status da Conexão</Label>
              <Select value={status} onValueChange={(val: any) => setStatus(val)}>
                <SelectTrigger className="text-xs h-9">
                  <SelectValue placeholder="Selecione o status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="aguardando_credenciais">Aguardando Credenciais</SelectItem>
                  <SelectItem value="conectado">Conectado (Ativo)</SelectItem>
                  <SelectItem value="inativo">Inativo / Pausado</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Credenciais Evolution API */}
          <div className="p-3.5 rounded-xl border border-indigo-100 bg-indigo-50/40 space-y-3">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-indigo-600" />
              <h4 className="text-xs font-bold text-indigo-950">
                Credenciais da Evolution API (v2)
              </h4>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                URL do Servidor / Instância da Evolution API
              </Label>
              <Input
                placeholder="Ex: https://evolution.suaempresa.com.br"
                value={evolutionServerUrl}
                onChange={(e) => setEvolutionServerUrl(e.target.value)}
                className="font-mono text-xs h-9 bg-white"
              />
              <span className="text-[11px] text-slate-400">
                Endereço base onde sua Evolution API está hospedada (sem barra ao final)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Nome da Instância (Instance Name)
                </Label>
                <div className="flex gap-2">
                  <Input
                    placeholder={`Ex: inflow_${numberRecord?.sector.toLowerCase()}`}
                    value={evolutionInstanceName}
                    onChange={(e) => setEvolutionInstanceName(e.target.value)}
                    className="font-mono text-xs h-9 bg-white"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={qrCarregando}
                    onClick={handleConectarQr}
                    className="h-9 shrink-0 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                    title="Cria a instância na Evolution API e mostra o QR para escanear com o chip deste setor"
                  >
                    {qrCarregando ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                    ) : (
                      <QrCode className="h-3.5 w-3.5 mr-1" />
                    )}
                    Conectar via QR
                  </Button>
                </div>
                <span className="text-[11px] text-slate-400">
                  Deixe vazio para usar automático (inflow_setor) — ou clique em{' '}
                  <strong>Conectar via QR</strong> para criar a instância e escanear o chip na hora,
                  sem preencher credenciais manualmente.
                </span>
                {qrImg && (
                  <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-center">
                    <img
                      src={qrImg}
                      alt="QR Code WhatsApp"
                      className="mx-auto rounded-lg bg-white p-2"
                    />
                    {qrPairingCode && (
                      <div className="mt-2 rounded-lg bg-white border p-2">
                        <p className="text-[11px] text-slate-500">Ou digite no celular:</p>
                        <p className="text-base font-bold tracking-widest text-emerald-700">
                          {qrPairingCode}
                        </p>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      WhatsApp → Aparelhos conectados → Conectar aparelho. O QR expira em ~1 min —
                      clique em Conectar via QR de novo para renovar.
                    </p>
                  </div>
                )}
                <span className="text-[11px] text-slate-400">
                  Nome da instância criada na Evolution API para este número
                </span>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  API Key (Global ou da Instância)
                </Label>
                <Input
                  type="password"
                  placeholder="Chave secreta de autenticação da Evolution API"
                  value={evolutionApiKey}
                  onChange={(e) => setEvolutionApiKey(e.target.value)}
                  className="font-mono text-xs h-9 bg-white"
                />
                <span className="text-[11px] text-slate-400">
                  Guardada com segurança no banco de dados
                </span>
              </div>
            </div>
          </div>

          {/* Controle do Agente de IA da Infolegis */}
          <div className="p-3.5 rounded-xl border border-emerald-100 bg-emerald-50/40 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
              <Bot className="w-4 h-4" />
            </div>
            <div className="flex-1 space-y-1">
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="ai_switch"
                  className="text-xs font-bold text-slate-800 cursor-pointer"
                >
                  Resposta Automática com Agente de IA (Infolegis)
                </Label>
                <input
                  type="checkbox"
                  id="ai_switch"
                  checked={aiAutoReply}
                  onChange={(e) => setAiAutoReply(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                />
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Quando ativado, o agente nativo responde automaticamente mensagens de clientes novos
                apresentando a Infolegis, serviços e cursos. Ao detectar interesse comercial
                (valores, orçamento, contratação), sinaliza para a equipe humana e suspende o
                automático para aquele contato.
              </p>
            </div>
          </div>

          {/* Opção para Expandir Meta Cloud API Fallback */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowMetaFallback(!showMetaFallback)}
              className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 font-medium"
            >
              <span>
                {showMetaFallback ? '▾ Ocultar' : '▸ Ver'} configurações Meta Cloud API
                (legado/fallback)
              </span>
            </button>

            {showMetaFallback && (
              <div className="mt-3 p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700">
                    Phone Number ID (Meta)
                  </Label>
                  <Input
                    placeholder="Ex: 104928374829102"
                    value={phoneNumberId}
                    onChange={(e) => setPhoneNumberId(e.target.value)}
                    className="font-mono text-xs h-8 bg-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700">
                    Token Meta Permanent
                  </Label>
                  <Input
                    type="password"
                    placeholder="EAA..."
                    value={accessToken}
                    onChange={(e) => setAccessToken(e.target.value)}
                    className="font-mono text-xs h-8 bg-white"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-700">
              Observações Internas do Número
            </Label>
            <Input
              placeholder="Ex: Chip Evolution API conectado para atendimento comercial de cursos"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="text-xs h-9"
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSaving}
              className="text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 font-medium"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isSaving ? 'Salvando...' : 'Salvar Configurações'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
