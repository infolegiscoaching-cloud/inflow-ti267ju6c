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
import { KeyRound, ShieldAlert, CheckCircle2, Globe, Copy, Check } from 'lucide-react'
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
  const [phoneNumberId, setPhoneNumberId] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [wabaId, setWabaId] = useState('')
  const [webhookVerifyToken, setWebhookVerifyToken] = useState('')
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState<'aguardando_credenciais' | 'conectado' | 'inativo'>(
    'aguardando_credenciais',
  )
  const [isSaving, setIsSaving] = useState(false)
  const [copiedWebhook, setCopiedWebhook] = useState(false)

  const webhookUrl = `${window.location.origin}/backend/v1/whatsapp/webhook`

  useEffect(() => {
    if (numberRecord) {
      setPhoneNumber(numberRecord.phone_number || '')
      setPhoneNumberId(numberRecord.phone_number_id || '')
      setAccessToken(numberRecord.access_token || '')
      setWabaId(numberRecord.waba_id || '')
      setWebhookVerifyToken(numberRecord.webhook_verify_token || 'inflow_wa_webhook_token_2026')
      setNotes(numberRecord.notes || '')
      setStatus(numberRecord.status || 'aguardando_credenciais')
    }
  }, [numberRecord])

  const handleCopyWebhook = () => {
    navigator.clipboard.writeText(webhookUrl)
    setCopiedWebhook(true)
    setTimeout(() => setCopiedWebhook(false), 2000)
    toast({
      title: 'URL copiada',
      description: 'URL de Webhook copiada para a área de transferência.',
    })
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!numberRecord) return

    setIsSaving(true)
    try {
      const hasCredentials = Boolean(phoneNumberId.trim() && accessToken.trim())
      const finalStatus = hasCredentials
        ? status === 'aguardando_credenciais'
          ? 'conectado'
          : status
        : 'aguardando_credenciais'

      await whatsappService.updateNumberConfig(numberRecord.id, {
        phone_number: phoneNumber.trim(),
        phone_number_id: phoneNumberId.trim(),
        access_token: accessToken.trim(),
        waba_id: wabaId.trim(),
        webhook_verify_token: webhookVerifyToken.trim() || 'inflow_wa_webhook_token_2026',
        status: finalStatus,
        notes: notes.trim(),
      })

      toast({
        title: 'Configurações salvas',
        description: `Configurações do WhatsApp (${numberRecord.sector}) atualizadas com sucesso.`,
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

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-white">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/10 text-emerald-600 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-900">
                Configurações da WhatsApp Cloud API • {numberRecord?.sector}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Credenciais oficiais da Meta (WhatsApp Business Platform) para o número da empresa
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Warning card when credentials are empty */}
        {(!numberRecord?.access_token || !numberRecord?.phone_number_id) && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block mb-0.5">Integração Real via Meta Cloud API</span>
              <p className="text-amber-700 leading-relaxed">
                As credenciais da Meta ainda não foram inseridas. O módulo funciona normalmente para
                alocação de equipe e histórico de mensagens. O disparo e recepção real para
                celulares externos serão ligados automaticamente assim que você preencher o{' '}
                <strong>Token de Acesso</strong> e o <strong>Phone Number ID</strong> abaixo.
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4 pt-1">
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
                Número que aparecerá para os contatos externos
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

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-700">
              Phone Number ID (Meta Graph API)
            </Label>
            <Input
              placeholder="Ex: 104928374829102"
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              className="font-mono text-xs h-9"
            />
            <span className="text-[11px] text-slate-400">
              Identificador do número no painel Meta for Developers (WhatsApp &gt; API Setup)
            </span>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-700">
              Token de Acesso Permanente (System User Token)
            </Label>
            <Textarea
              rows={3}
              placeholder="EAA..."
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              className="font-mono text-xs resize-none"
            />
            <span className="text-[11px] text-slate-400">
              Token com permissões <code>whatsapp_business_messaging</code> e{' '}
              <code>whatsapp_business_management</code>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                WhatsApp Business Account ID (WABA ID)
              </Label>
              <Input
                placeholder="Ex: 987654321098765"
                value={wabaId}
                onChange={(e) => setWabaId(e.target.value)}
                className="font-mono text-xs h-9"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Token de Verificação do Webhook
              </Label>
              <Input
                placeholder="inflow_wa_webhook_token_2026"
                value={webhookVerifyToken}
                onChange={(e) => setWebhookVerifyToken(e.target.value)}
                className="font-mono text-xs h-9"
              />
            </div>
          </div>

          {/* Webhook Configuration Guide */}
          <div className="p-3 rounded-xl bg-slate-900 text-slate-200 text-xs space-y-2">
            <div className="flex items-center justify-between text-slate-300 font-semibold">
              <span className="flex items-center gap-1.5 text-indigo-400">
                <Globe className="w-3.5 h-3.5" />
                Endpoint do Webhook para Recepção
              </span>
              <button
                type="button"
                onClick={handleCopyWebhook}
                className="flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 px-2 py-0.5 rounded bg-slate-800"
              >
                {copiedWebhook ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedWebhook ? 'Copiado!' : 'Copiar URL'}
              </button>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Cole esta URL no Meta Developer Console &gt; Webhooks &gt; WhatsApp Business Account
              &gt; Callback URL:
            </p>
            <div className="bg-slate-950 p-2 rounded-lg font-mono text-[11px] text-slate-300 break-all select-all border border-slate-800">
              {webhookUrl}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-700">
              Observações Internas do Número
            </Label>
            <Input
              placeholder="Ex: Linha principal da recepção, chip corporativo da empresa"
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
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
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
