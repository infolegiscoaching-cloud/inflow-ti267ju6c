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
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { InstagramChannelRecord } from '@/types'
import { instagramService } from '@/services/dataService'
import { useToast } from '@/hooks/use-toast'
import { Instagram, Copy, Check, Server, Key, ShieldCheck, Globe, Radio, Info } from 'lucide-react'

interface InstagramConfigModalProps {
  isOpen: boolean
  onClose: () => void
  channelRecord: InstagramChannelRecord | null
  onSaved: () => Promise<void>
}

export const InstagramConfigModal: React.FC<InstagramConfigModalProps> = ({
  isOpen,
  onClose,
  channelRecord,
  onSaved,
}) => {
  const { toast } = useToast()
  const [activeTab, setActiveTab] = useState<'evolution' | 'meta'>('evolution')
  const [isSaving, setIsSaving] = useState(false)
  const [copiedWebhook, setCopiedWebhook] = useState(false)
  const [copiedToken, setCopiedToken] = useState(false)

  // Meta Graph API fields
  const [username, setUsername] = useState(channelRecord?.username || 'inflow.gestao')
  const [displayName, setDisplayName] = useState(
    channelRecord?.display_name || 'Instagram Oficial • Inflow Gestão',
  )
  const [instagramAccountId, setInstagramAccountId] = useState(
    channelRecord?.instagram_account_id || '',
  )
  const [accessToken, setAccessToken] = useState(channelRecord?.access_token || '')
  const [verifyToken, setVerifyToken] = useState(
    channelRecord?.webhook_verify_token || 'inflow_ig_webhook_token_2026',
  )

  // Evolution API Gateway fields
  const [apiServerUrl, setApiServerUrl] = useState(channelRecord?.api_server_url || '')
  const [instanceName, setInstanceName] = useState(
    channelRecord?.instance_name || 'inflow_instagram',
  )
  const [apiKey, setApiKey] = useState(channelRecord?.api_key || '')
  const [notes, setNotes] = useState(channelRecord?.notes || '')

  React.useEffect(() => {
    if (channelRecord) {
      setUsername(channelRecord.username || 'inflow.gestao')
      setDisplayName(channelRecord.display_name || 'Instagram Oficial • Inflow Gestão')
      setInstagramAccountId(channelRecord.instagram_account_id || '')
      setAccessToken(channelRecord.access_token || '')
      setVerifyToken(channelRecord.webhook_verify_token || 'inflow_ig_webhook_token_2026')
      setApiServerUrl(channelRecord.api_server_url || '')
      setInstanceName(channelRecord.instance_name || 'inflow_instagram')
      setApiKey(channelRecord.api_key || '')
      setNotes(channelRecord.notes || '')
      if (channelRecord.access_token || channelRecord.instagram_account_id) {
        setActiveTab('meta')
      } else if (channelRecord.api_server_url || channelRecord.instance_name) {
        setActiveTab('evolution')
      }
    }
  }, [channelRecord])

  const backendBase = (import.meta.env.VITE_POCKETBASE_URL || '').replace(/\/$/, '')
  const webhookUrl = `${backendBase}/backend/v1/instagram/webhook`

  const handleCopyWebhook = () => {
    navigator.clipboard.writeText(webhookUrl)
    setCopiedWebhook(true)
    setTimeout(() => setCopiedWebhook(false), 2000)
    toast({
      title: 'URL do Webhook copiada!',
      description: 'Cole no campo Callback URL da Meta ou no Webhook da Evolution.',
    })
  }

  const handleCopyToken = () => {
    navigator.clipboard.writeText(verifyToken)
    setCopiedToken(true)
    setTimeout(() => setCopiedToken(false), 2000)
    toast({
      title: 'Verify Token copiado!',
    })
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!channelRecord?.id) return

    setIsSaving(true)
    try {
      const hasEvoCreds = Boolean(apiServerUrl && apiKey && instanceName)
      const hasMetaCreds = Boolean(accessToken && instagramAccountId)
      const isConnected = hasEvoCreds || hasMetaCreds

      await instagramService.updateChannelConfig(channelRecord.id, {
        username: username.replace('@', '').trim(),
        display_name: displayName.trim(),
        instagram_account_id: instagramAccountId.trim(),
        access_token: accessToken.trim(),
        webhook_verify_token: verifyToken.trim(),
        api_server_url: apiServerUrl.trim(),
        instance_name: instanceName.trim(),
        api_key: apiKey.trim(),
        status: isConnected ? 'conectado' : 'aguardando_credenciais',
        notes: notes.trim(),
      })

      toast({
        title: isConnected
          ? 'Instagram conectado com sucesso!'
          : 'Credenciais salvas (Aguardando preenchimento)',
        description: isConnected
          ? 'As mensagens do Instagram Direct serão recebidas e enviadas pelo sistema.'
          : 'Complete os campos de credenciais para conectar o canal à API.',
      })

      await onSaved()
      onClose()
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar credenciais',
        description: err.message || 'Verifique os dados preenchidos.',
        variant: 'destructive',
      })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-pink-500/10 border border-pink-500/30 flex items-center justify-center text-pink-400">
              <Instagram className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-[#F8FAFC]">
                Configuração do Instagram Direct
              </DialogTitle>
              <DialogDescription className="text-xs text-[#94A3B8]">
                Conecte a conta comercial do Instagram via Evolution API Gateway ou Meta Graph API.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Informações do Webhook */}
        <div className="p-3.5 rounded-xl bg-slate-900 text-slate-200 space-y-2 border border-slate-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-semibold text-white">
                Webhook do Instagram (Inflow)
              </span>
            </div>
            <Badge className="bg-emerald-500/20 text-emerald-300 text-[10px] border-emerald-400/30">
              Ativo
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <code className="text-xs font-mono bg-[#0B0C11] px-2.5 py-1.5 rounded flex-1 text-emerald-300 break-all select-all">
              {webhookUrl}
            </code>
            <Button
              type="button"
              size="sm"
              onClick={handleCopyWebhook}
              className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 gap-1.5"
            >
              {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedWebhook ? 'Copiado' : 'Copiar URL'}
            </Button>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs font-medium text-[#94A3B8]">Nome de Exibição</Label>
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ex: Instagram Oficial • Inflow"
                className="mt-1 h-9 text-xs"
                required
              />
            </div>
            <div>
              <Label className="text-xs font-medium text-[#94A3B8]">Usuário do Instagram (@)</Label>
              <div className="relative mt-1">
                <span className="absolute left-3 top-2 text-xs text-[#64748B]">@</span>
                <Input
                  value={username.replace('@', '')}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="inflow.gestao"
                  className="pl-7 h-9 text-xs"
                  required
                />
              </div>
            </div>
          </div>

          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as 'evolution' | 'meta')}
            className="w-full"
          >
            <TabsList className="grid grid-cols-2 w-full">
              <TabsTrigger value="evolution" className="text-xs flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5" />
                Evolution API (Recomendado)
              </TabsTrigger>
              <TabsTrigger value="meta" className="text-xs flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Meta Graph API Oficial
              </TabsTrigger>
            </TabsList>

            {/* TAB EVOLUTION API */}
            <TabsContent value="evolution" className="space-y-3 pt-3">
              <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-xs text-blue-400 flex items-start gap-2">
                <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <span>
                  Configure seu servidor da Evolution API conectado à conta de Instagram Direct para
                  envio e recebimento unificado com os números de WhatsApp.
                </span>
              </div>

              <div>
                <Label className="text-xs font-medium text-[#94A3B8]">
                  URL do Servidor Evolution
                </Label>
                <Input
                  value={apiServerUrl}
                  onChange={(e) => setApiServerUrl(e.target.value)}
                  placeholder="https://api-evolution.seuservidor.com"
                  className="mt-1 h-9 text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-medium text-[#94A3B8]">Nome da Instância</Label>
                  <Input
                    value={instanceName}
                    onChange={(e) => setInstanceName(e.target.value)}
                    placeholder="inflow_instagram"
                    className="mt-1 h-9 text-xs font-mono"
                  />
                </div>
                <div>
                  <Label className="text-xs font-medium text-[#94A3B8]">
                    Evolution API Key (Token)
                  </Label>
                  <Input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="••••••••••••••••••••••••"
                    className="mt-1 h-9 text-xs font-mono"
                  />
                </div>
              </div>
            </TabsContent>

            {/* TAB META GRAPH API OFICIAL */}
            <TabsContent value="meta" className="space-y-3 pt-3">
              <div className="p-3 bg-pink-500/10 border border-pink-500/30 rounded-xl text-xs text-pink-400 flex items-start gap-2">
                <Info className="w-4 h-4 text-pink-400 shrink-0 mt-0.5" />
                <span>
                  Integração oficial via Meta for Developers (Instagram Graph API). Cadastre o
                  webhook com as permissões <code>instagram_manage_messages</code>.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-medium text-[#94A3B8]">Instagram Account ID</Label>
                  <Input
                    value={instagramAccountId}
                    onChange={(e) => setInstagramAccountId(e.target.value)}
                    placeholder="Ex: 17841400000000000"
                    className="mt-1 h-9 text-xs font-mono"
                  />
                </div>
                <div>
                  <Label className="text-xs font-medium text-[#94A3B8]">Webhook Verify Token</Label>
                  <div className="relative mt-1">
                    <Input
                      value={verifyToken}
                      onChange={(e) => setVerifyToken(e.target.value)}
                      className="pr-16 h-9 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleCopyToken}
                      className="absolute right-1 top-1 px-2 py-1 text-[10px] bg-[#1B1F2A] hover:bg-[#222736] rounded text-[#94A3B8] font-semibold"
                    >
                      {copiedToken ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <Label className="text-xs font-medium text-[#94A3B8]">
                  Meta User / Page Access Token (Bearer)
                </Label>
                <Input
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder="EAA..."
                  className="mt-1 h-9 text-xs font-mono"
                />
              </div>
            </TabsContent>
          </Tabs>

          <div>
            <Label className="text-xs font-medium text-[#94A3B8]">
              Anotações / Instruções da Equipe
            </Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Instruções para o atendimento no Instagram Direct..."
              className="mt-1 text-xs resize-none h-16"
            />
          </div>

          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-400 flex items-start gap-2">
            <Radio className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Modo de Segurança:</strong> Se as credenciais não forem preenchidas, o canal
              permanecerá com status <strong>"Aguardando Credenciais"</strong> e nada quebrará no
              sistema. Simulações de mensagens podem ser testadas livremente na área de
              Atendimentos.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isSaving}
              className="text-xs h-9"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSaving}
              className="text-xs h-9 bg-pink-600 hover:bg-pink-700 text-white gap-1.5 shimmer-sheen"
            >
              <Key className="w-3.5 h-3.5" />
              {isSaving ? 'Salvando...' : 'Salvar Credenciais'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
