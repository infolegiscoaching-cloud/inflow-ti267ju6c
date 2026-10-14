import React, { useState, useEffect } from 'react'
import {
  Phone,
  MessageSquare,
  Instagram,
  PhoneCall,
  Globe,
  Settings,
  UserPlus,
  Users,
  Shield,
  CheckCircle2,
  Clock,
  ArrowRight,
  UserX,
  ExternalLink,
  Bot,
  Sparkles,
  Server,
  Copy,
  Check,
  QrCode,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { UserAvatar } from '@/components/UserAvatar'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/hooks/use-toast'
import { whatsappService } from '@/services/dataService'
import { WhatsAppConfigModal } from '@/components/whatsapp/WhatsAppConfigModal'
import { WhatsAppQrModal } from '@/components/whatsapp/WhatsAppQrModal'
import { WhatsAppAssignModal } from '@/components/whatsapp/WhatsAppAssignModal'
import { WhatsAppChatView } from '@/components/whatsapp/WhatsAppChatView'
import { InstagramConfigModal } from '@/components/commercial/InstagramConfigModal'
import { instagramService } from '@/services/dataService'
import type {
  WhatsAppNumberRecord,
  WhatsAppAssignmentRecord,
  UserRecord,
  InstagramChannelRecord,
} from '@/types'

interface CanaisAreaProps {
  numbers: WhatsAppNumberRecord[]
  assignments: WhatsAppAssignmentRecord[]
  selectedNumberId: string
  setSelectedNumberId: (id: string) => void
  currentView: 'cards' | 'chat'
  setCurrentView: (view: 'cards' | 'chat') => void
  currentUser: UserRecord | null
  allUsers: UserRecord[]
  isGestor: boolean
  onReload: () => Promise<void>
  initialContactNumber?: string | null
}

export const CanaisArea: React.FC<CanaisAreaProps> = ({
  numbers,
  assignments,
  selectedNumberId,
  setSelectedNumberId,
  currentView,
  setCurrentView,
  currentUser,
  allUsers,
  isGestor,
  onReload,
  initialContactNumber,
}) => {
  const { toast } = useToast()
  const [activeChannelTab, setActiveChannelTab] = useState<'whatsapp' | 'outros'>('whatsapp')
  const [configModalNumber, setConfigModalNumber] = useState<WhatsAppNumberRecord | null>(null)
  const [assignModalNumber, setAssignModalNumber] = useState<WhatsAppNumberRecord | null>(null)
  const [historyModalNumber, setHistoryModalNumber] = useState<WhatsAppNumberRecord | null>(null)
  const [qrModalNumber, setQrModalNumber] = useState<WhatsAppNumberRecord | null>(null)
  const [copiedWebhook, setCopiedWebhook] = useState(false)
  const [showGuia, setShowGuia] = useState(false)

  // Instagram channels state
  const [igChannels, setIgChannels] = useState<InstagramChannelRecord[]>([])
  const [configModalIg, setConfigModalIg] = useState<InstagramChannelRecord | null>(null)

  useEffect(() => {
    loadInstagramChannels()
  }, [])

  const loadInstagramChannels = async () => {
    try {
      const list = await instagramService.getAllChannels()
      setIgChannels(list)
    } catch (err) {
      console.warn('Erro ao carregar canais Instagram:', err)
    }
  }

  const backendBase = (import.meta.env.VITE_POCKETBASE_URL || '').replace(/\/$/, '')
  const webhookUrl = `${backendBase}/backend/v1/whatsapp/webhook`
  const instagramWebhookUrl = `${backendBase}/backend/v1/instagram/webhook`

  const handleCopyWebhookUrl = () => {
    navigator.clipboard.writeText(webhookUrl)
    setCopiedWebhook(true)
    setTimeout(() => setCopiedWebhook(false), 2000)
    toast({
      title: 'URL do Webhook copiada!',
      description: 'Pronta para cadastrar no seu servidor da Evolution API.',
    })
  }

  const handleToggleAi = async (num: WhatsAppNumberRecord) => {
    if (!isGestor) return
    const nextState = !num.ai_auto_reply
    try {
      await whatsappService.updateNumberConfig(num.id, {
        ai_auto_reply: nextState,
      })
      toast({
        title: nextState ? 'Íris ativada' : 'Íris pausada',
        description: `Resposta automática — Íris para o setor ${num.sector} ${
          nextState ? 'ligada' : 'desligada'
        }.`,
      })
      await onReload()
    } catch (err: any) {
      toast({
        title: 'Erro ao atualizar IA',
        description: err.message,
        variant: 'destructive',
      })
    }
  }

  const userSector = currentUser?.sector || 'Geral'

  // Visibilidade:
  // Gestor vê os 3 números de setores.
  // Colaborador vê o número do seu setor ou os aos quais tem atribuição ativa.
  const visibleNumbers = numbers.filter((num) => {
    if (isGestor) return true
    if (num.sector.toLowerCase() === userSector.toLowerCase()) return true
    const hasAssignment = assignments.some(
      (a) => a.whatsapp_number === num.id && a.user === currentUser?.id && a.is_active,
    )
    return hasAssignment
  })

  const selectedNumber = numbers.find((n) => n.id === selectedNumberId) || visibleNumbers[0]

  const getActiveAssignmentsForNumber = (numId: string) => {
    return assignments.filter((a) => a.whatsapp_number === numId && a.is_active)
  }

  const getHistoryForNumber = (numId: string) => {
    return assignments.filter((a) => a.whatsapp_number === numId)
  }

  const handleDeactivate = async (assignmentId: string, operatorName: string) => {
    if (!confirm(`Deseja desvincular o atendente ${operatorName} deste número?`)) return
    try {
      await whatsappService.deactivateAssignment(assignmentId)
      toast({
        title: 'Atendente desvinculado',
        description: `O colaborador ${operatorName} não responderá mais por esta linha.`,
      })
      await onReload()
    } catch (err: any) {
      toast({
        title: 'Erro ao desvincular',
        description: err.message || 'Falha ao encerrar vínculo.',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="space-y-5">
      {/* Sub-navegação interna de canais */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveChannelTab('whatsapp')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeChannelTab === 'whatsapp'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
            <span>WhatsApp por Setores (Oficial)</span>
            <Badge className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200 ml-1">
              {visibleNumbers.length} números
            </Badge>
          </button>

          <button
            type="button"
            onClick={() => setActiveChannelTab('outros')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeChannelTab === 'outros'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-indigo-600" />
            <span>Demais Canais (Instagram, Voz, Recepção)</span>
          </button>
        </div>

        {activeChannelTab === 'whatsapp' && (
          <div className="flex items-center gap-2">
            <Button
              variant={currentView === 'cards' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setCurrentView('cards')}
              className={`text-xs h-8 gap-1.5 font-semibold ${
                currentView === 'cards'
                  ? 'bg-slate-900 text-white hover:bg-slate-800'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Painel de Números
            </Button>
            <Button
              variant={currentView === 'chat' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setCurrentView('chat')}
              className={`text-xs h-8 gap-1.5 font-semibold ${
                currentView === 'chat'
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Conversas & Envio
            </Button>
          </div>
        )}
      </div>
      {activeChannelTab === 'whatsapp' ? (
        <div className="space-y-5">
          {/* GUIA PASSO A PASSO (conectável) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuia(!showGuia)}
              className="w-full p-3.5 flex items-center justify-between gap-3 text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 block">
                    Guia: conectar o WhatsApp de um setor em 2 minutos
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Passo a passo para o time configurar sozinho — QR code, teste e IA
                  </span>
                </div>
              </div>
              {showGuia ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>

            {showGuia && (
              <div className="px-4 pb-4 pt-1 border-t border-slate-100">
                <ol className="mt-3 space-y-2.5">
                  <li className="flex items-start gap-2.5 text-xs text-slate-600">
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      <strong className="text-slate-800">Escolha o setor</strong> no seletor abaixo
                      (Administrativo, Cursos ou Contábil). Cada setor tem seu próprio número e sua
                      própria instância.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 text-xs text-slate-600">
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      <strong className="text-slate-800">Clique em "Conectar QR"</strong> no card do
                      setor. O sistema cria a instância na Evolution API e mostra o QR code — não
                      precisa preencher credenciais manualmente.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 text-xs text-slate-600">
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      <strong className="text-slate-800">Pareie o chip</strong>: no celular, abra o
                      WhatsApp → <em>Aparelhos conectados</em> → <em>Conectar aparelho</em> → aponte
                      para o QR. Sem camera? Use o código de pareamento que aparece abaixo do QR.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 text-xs text-slate-600">
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      4
                    </span>
                    <span>
                      <strong className="text-slate-800">Teste de ponta a ponta</strong>: de outro
                      celular, mande uma mensagem para o número do setor. Em segundos ela deve
                      aparecer na Fila Central (Atendimentos). Se a Íris estiver ativa, ela responde
                      automaticamente.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 text-xs text-slate-600">
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      5
                    </span>
                    <span>
                      <strong className="text-slate-800">Aloque a equipe</strong>: em "Alocar
                      Colaborador", defina quem atende por este número — as mensagens saem com o
                      nome do atendente em negrito (<strong>Nome:</strong> mensagem).
                    </span>
                  </li>
                </ol>
                <div className="mt-3 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                  <strong>Importante:</strong> para "deslogar" um chip, faça pelo celular (Aparelhos
                  conectados → Desconectar). O botão "Desconectar" aqui remove a instância inteira
                  da Evolution API — use só para trocar de chip.
                </div>
              </div>
            )}
          </div>

          {/* Caixa de Informação do Webhook da Evolution API com Botão de Copiar */}
          <div className="p-3.5 rounded-2xl bg-slate-900 text-slate-200 border border-slate-800 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white">
                    Webhook Oficial da Evolution API
                  </span>
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/30 text-[9px]">
                    v2 Ready
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-400 truncate">
                  Cadastre no servidor Evolution (evento <code>messages.upsert</code>) para receber
                  mensagens na Fila Central
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-mono bg-slate-950 px-2.5 py-1 rounded-md text-emerald-300 border border-slate-800 hidden md:inline-block max-w-xs truncate">
                {webhookUrl}
              </span>
              <Button
                size="sm"
                onClick={handleCopyWebhookUrl}
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 font-medium shrink-0"
              >
                {copiedWebhook ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedWebhook ? 'Copiado!' : 'Copiar Webhook'}</span>
              </Button>
            </div>
          </div>

          {/* Navegação entre Setores / Números */}
          <div className="flex items-center justify-between gap-3 overflow-x-auto pb-1">
            <div className="flex items-center gap-2">
              {visibleNumbers.map((num) => {
                const isSelected = selectedNumber?.id === num.id
                const activeList = getActiveAssignmentsForNumber(num.id)
                const isConnected =
                  num.status === 'conectado' &&
                  Boolean(
                    (num.evolution_server_url && num.evolution_api_key) ||
                    (num.access_token && num.phone_number_id),
                  )

                return (
                  <button
                    key={num.id}
                    type="button"
                    onClick={() => setSelectedNumberId(num.id)}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all shrink-0 ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-xs shadow-indigo-600/30 ring-2 ring-indigo-400/30'
                        : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    <div
                      className={`w-2.5 h-2.5 rounded-full ${
                        isConnected ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                    <span>{num.sector}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                        isSelected ? 'bg-indigo-700 text-indigo-100' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {activeList.length} {activeList.length === 1 ? 'atendente' : 'atendentes'}
                    </span>
                    {num.ai_auto_reply !== false && (
                      <span
                        className={`text-[9px] px-1 rounded font-bold ${
                          isSelected
                            ? 'bg-emerald-500 text-white'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                        title="Resposta automática — Íris ativa"
                      >
                        Íris
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            {selectedNumber && (
              <div className="flex items-center gap-2 shrink-0">
                {isGestor && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setQrModalNumber(selectedNumber)}
                    className="text-xs h-8 border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 gap-1.5 font-semibold"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Conectar QR
                  </Button>
                )}
                {isGestor && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setConfigModalNumber(selectedNumber)}
                    className="text-xs h-8 border-slate-300 gap-1.5 font-medium"
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-600" />
                    Configurar Evolution API
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={() => setAssignModalNumber(selectedNumber)}
                  className="text-xs h-8 bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {isGestor ? 'Alocar Colaborador' : 'Assumir Atendimento'}
                </Button>{' '}
              </div>
            )}
          </div>

          {/* Cards ou Chat */}
          {currentView === 'cards' ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {visibleNumbers.map((num) => {
                const activeList = getActiveAssignmentsForNumber(num.id)
                const historyList = getHistoryForNumber(num.id)
                const isConnected =
                  num.status === 'conectado' &&
                  Boolean(
                    (num.evolution_server_url && num.evolution_api_key) ||
                    (num.access_token && num.phone_number_id),
                  )
                const isMySector = num.sector.toLowerCase() === userSector.toLowerCase()
                const amIAssigned = activeList.some((a) => a.user === currentUser?.id)
                const aiEnabled = num.ai_auto_reply !== false

                return (
                  <div
                    key={num.id}
                    className="bg-white rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md transition-all flex flex-col overflow-hidden"
                  >
                    {/* Header do Card */}
                    <div className="p-4 border-b border-slate-100 bg-slate-50/70">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <Badge
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-lg uppercase ${
                            num.sector === 'Administrativo'
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : num.sector === 'Cursos'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-sky-50 text-sky-700 border-sky-200'
                          }`}
                        >
                          Setor {num.sector}
                        </Badge>

                        {/* Status da Conexão */}
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                            }`}
                          />
                          <span className="text-[11px] font-semibold text-slate-600">
                            {isConnected ? 'Evolution Conectada' : 'Aguardando Credenciais'}
                          </span>
                        </div>
                      </div>

                      <h3 className="text-base font-bold text-slate-900 leading-tight">
                        {num.display_name}
                      </h3>

                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                        <Phone className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="font-mono font-medium">
                          {num.phone_number || 'Telefone não configurado'}
                        </span>
                      </div>

                      {/* Controle do Agente de IA para este número */}
                      <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Bot className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-xs font-semibold text-slate-700">
                            Resposta automática — Íris:
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                              aiEnabled
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {aiEnabled ? 'Ativa' : 'Pausada'}
                          </span>
                        </div>

                        {isGestor && (
                          <button
                            type="button"
                            onClick={() => handleToggleAi(num)}
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-md transition-colors ${
                              aiEnabled
                                ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            }`}
                          >
                            {aiEnabled ? 'Pausar' : 'Ligar'}
                          </button>
                        )}
                      </div>

                      {num.notes && (
                        <p className="text-[11px] text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                          {num.notes}
                        </p>
                      )}

                      {/* Status do Webhook MESSAGES_UPSERT no Card */}
                      {num.status === 'conectado' && (
                        <div className="mt-2.5 pt-2 border-t border-slate-200/70">
                          {num.evolution_webhook_status === 'falha' ? (
                            <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] space-y-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-semibold flex items-center gap-1 text-amber-800">
                                  <ShieldAlert className="w-3 h-3 text-amber-600" /> Webhook
                                  pendente
                                </span>
                                <button
                                  type="button"
                                  onClick={handleCopyWebhookUrl}
                                  className="text-[10px] font-semibold text-amber-700 hover:text-amber-900 underline"
                                >
                                  Copiar Webhook
                                </button>
                              </div>
                              <p className="text-[10px] text-amber-700 leading-tight">
                                Cadastre manualmente o evento MESSAGES_UPSERT na Evolution.
                              </p>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between text-[11px] text-slate-500">
                              <span className="flex items-center gap-1 text-emerald-700 font-medium">
                                <Check className="w-3 h-3 text-emerald-600" /> Webhook
                                MESSAGES_UPSERT ativo
                              </span>
                              <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[9px] px-1 py-0">
                                Automático
                              </Badge>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Colaboradores Autorizados / Atendentes Ativos */}
                    <div className="p-4 flex-1 flex flex-col space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-indigo-600" />
                          Atendentes Autorizados ({activeList.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setHistoryModalNumber(num)}
                          className="text-[11px] text-slate-400 hover:text-indigo-600 flex items-center gap-1"
                        >
                          <Clock className="w-3 h-3" />
                          Histórico ({historyList.length})
                        </button>
                      </div>

                      {activeList.length === 0 ? (
                        <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500 space-y-2">
                          <p>Nenhum atendente alocado no momento.</p>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setAssignModalNumber(num)}
                            className="text-xs h-7 border-indigo-200 text-indigo-600 bg-white"
                          >
                            {isGestor ? 'Alocar Colaborador' : 'Cadastrar Meu Nome'}
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {activeList.map((assign) => {
                            const assignedUser = allUsers.find((u) => u.id === assign.user)
                            const isSelf = assign.user === currentUser?.id

                            return (
                              <div
                                key={assign.id}
                                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2.5 transition-colors ${
                                  isSelf
                                    ? 'bg-indigo-50/70 border-indigo-200/80'
                                    : 'bg-slate-50/70 border-slate-200/70'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <UserAvatar
                                    user={assignedUser}
                                    name={assign.operator_name}
                                    className="w-7 h-7 ring-1 ring-slate-200 shrink-0"
                                    fallbackClassName="text-[10px] font-bold"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1">
                                      <span className="font-semibold text-xs text-slate-800 truncate">
                                        {assign.operator_name}
                                      </span>
                                      {isSelf && (
                                        <span className="text-[9px] font-bold bg-indigo-600 text-white px-1 rounded">
                                          Você
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[10px] text-slate-400 block truncate">
                                      Desde{' '}
                                      {assign.started_at
                                        ? new Date(assign.started_at).toLocaleDateString('pt-BR')
                                        : 'hoje'}
                                    </span>
                                  </div>
                                </div>

                                {(isGestor || isSelf) && (
                                  <button
                                    type="button"
                                    title="Encerrar atendimento neste número"
                                    onClick={() =>
                                      handleDeactivate(assign.id, assign.operator_name)
                                    }
                                    className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-white transition-colors"
                                  >
                                    <UserX className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    {/* Footer do Card */}
                    <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedNumberId(num.id)
                          setCurrentView('chat')
                        }}
                        className="text-xs h-8 flex-1 bg-white hover:bg-slate-100 text-slate-700 gap-1.5"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                        Abrir Conversas
                      </Button>

                      <Button
                        size="sm"
                        onClick={() => setAssignModalNumber(num)}
                        className="text-xs h-8 bg-indigo-600 hover:bg-indigo-700 text-white gap-1"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        {isGestor ? 'Alocar' : 'Assumir'}
                      </Button>

                      {isGestor && (
                        <button
                          type="button"
                          title="Conectar WhatsApp via QR code"
                          onClick={() => setQrModalNumber(num)}
                          className="p-2 rounded-lg text-emerald-600 hover:bg-white border border-transparent hover:border-slate-200 transition-colors"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                      )}

                      {isGestor && (
                        <button
                          type="button"
                          title="Configurar credenciais Evolution API"
                          onClick={() => setConfigModalNumber(num)}
                          className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-white border border-transparent hover:border-slate-200 transition-colors"
                        >
                          <Settings className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            selectedNumber && (
              <WhatsAppChatView
                selectedNumber={selectedNumber}
                activeAssignments={getActiveAssignmentsForNumber(selectedNumber.id)}
                currentUser={currentUser}
                isGestor={isGestor}
                onOpenConfig={() => setConfigModalNumber(selectedNumber)}
                onOpenAssign={() => setAssignModalNumber(selectedNumber)}
                initialContactNumber={initialContactNumber}
              />
            )
          )}
        </div>
      ) : (
        /* Demais Canais (Instagram, Telefone, Presencial) */
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Canal Instagram */}
          {igChannels.length === 0 ? (
            <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-xl bg-pink-50 border border-pink-200 flex items-center justify-center text-pink-600">
                  <Instagram className="w-5 h-5" />
                </div>
                <Badge
                  variant="outline"
                  className="text-[10px] bg-amber-50 text-amber-700 border-amber-200"
                >
                  Aguardando Credenciais
                </Badge>
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">Instagram Direct Oficial</h4>
                <p className="text-xs text-slate-500 mt-1">
                  Captação automática de interessados que enviam mensagens no Direct.
                </p>
              </div>
              {isGestor && (
                <Button
                  size="sm"
                  onClick={() =>
                    setConfigModalIg({
                      id: '',
                      collectionId: '',
                      collectionName: '',
                      created: '',
                      updated: '',
                      username: 'inflow.gestao',
                      display_name: 'Instagram Oficial • Inflow Gestão',
                      status: 'aguardando_credenciais',
                      sector: 'Cursos & Comercial',
                    })
                  }
                  className="w-full text-xs h-8 bg-pink-600 hover:bg-pink-700 text-white gap-1.5"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Configurar Instagram Direct
                </Button>
              )}
            </div>
          ) : (
            igChannels.map((ig) => {
              const isConnected =
                ig.status === 'conectado' &&
                Boolean(
                  (ig.api_server_url && ig.api_key) || (ig.access_token && ig.instagram_account_id),
                )

              return (
                <div
                  key={ig.id}
                  className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3.5 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-pink-50 border border-pink-200 flex items-center justify-center text-pink-600">
                        <Instagram className="w-5 h-5" />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                          }`}
                        />
                        <span
                          className={`text-[11px] font-semibold ${
                            isConnected ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {isConnected ? 'Instagram Conectado' : 'Aguardando Credenciais'}
                        </span>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{ig.display_name}</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Mensagens diretas sincronizadas no CRM comercial e Atendimentos.
                      </p>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl text-xs space-y-1.5 text-slate-600 border border-slate-100">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Perfil:</span>
                        <strong className="text-slate-800 font-mono">@{ig.username}</strong>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Setor:</span>
                        <span className="text-indigo-600 font-semibold">
                          {ig.sector || 'Comercial'}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Provedor:</span>
                        <span className="text-slate-700 font-mono text-[11px]">
                          {ig.api_server_url
                            ? 'Evolution Gateway'
                            : ig.access_token
                              ? 'Meta Graph API'
                              : 'Não configurado'}
                        </span>
                      </div>
                    </div>

                    {/* Webhook copy pill */}
                    <div className="p-2 bg-slate-900 text-slate-200 rounded-lg text-[11px] flex items-center justify-between gap-2">
                      <div className="truncate font-mono text-emerald-300">
                        /backend/v1/instagram/webhook
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(instagramWebhookUrl)
                          toast({ title: 'Webhook Instagram copiado!' })
                        }}
                        className="text-[10px] px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-white rounded shrink-0 flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> Copiar
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConfigModalIg(ig)}
                      className="w-full text-xs h-8 border-pink-200 hover:bg-pink-50 text-pink-700 font-semibold gap-1.5"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      {isGestor ? 'Configurar Credenciais' : 'Ver Credenciais'}
                    </Button>
                  </div>
                </div>
              )
            })
          )}

          {/* Canal Telefone / Voz */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                <PhoneCall className="w-5 h-5" />
              </div>
              <Badge
                variant="outline"
                className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200"
              >
                Ativo
              </Badge>
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">Linha Telefônica / PABX</h4>
              <p className="text-xs text-slate-500 mt-1">
                Atendimento por voz com registro de recados, direcionamento para atendentes e
                retorno agendado.
              </p>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl text-xs space-y-1 text-slate-600">
              <div className="flex justify-between">
                <span>Central Telefônica:</span>
                <strong className="text-slate-800">(11) 3244-9900</strong>
              </div>
              <div className="flex justify-between">
                <span>Ramal Principal:</span>
                <span className="text-indigo-600 font-semibold">Ramal 101 - Recepção</span>
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              Permite registrar ligações diretamente como leads ou oportunidades comerciais.
            </p>
          </div>

          {/* Canal Presencial / Sede */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600">
                <Users className="w-5 h-5" />
              </div>
              <Badge
                variant="outline"
                className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200"
              >
                Ativo
              </Badge>
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">Atendimento Presencial</h4>
              <p className="text-xs text-slate-500 mt-1">
                Recepção física na sede da empresa para entrega de documentos, alinhamentos e
                matrículas presenciais.
              </p>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl text-xs space-y-1 text-slate-600">
              <div className="flex justify-between">
                <span>Balcão de Atendimento:</span>
                <strong className="text-slate-800">Sede Administrativa</strong>
              </div>
              <div className="flex justify-between">
                <span>Horário Comercial:</span>
                <span className="text-indigo-600 font-semibold">08:00 às 18:00</span>
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              Atendimento registrado na aba de Atendimentos para manter o histórico unificado do
              cliente.
            </p>
          </div>
        </div>
      )}
      {/* Modal de Configuração de Credenciais Meta API (Gestor) */}
      <WhatsAppConfigModal
        isOpen={Boolean(configModalNumber)}
        onClose={() => setConfigModalNumber(null)}
        numberRecord={configModalNumber}
        onSaved={onReload}
      />
      {/* Modal de Conexão por QR Code (padrão Financeiro) */}
      <WhatsAppQrModal
        isOpen={Boolean(qrModalNumber)}
        onClose={() => setQrModalNumber(null)}
        numberRecord={qrModalNumber}
        onStatusChange={onReload}
      />
      {/* Modal de Configuração do Instagram (Gestor) */}{' '}
      <InstagramConfigModal
        isOpen={Boolean(configModalIg)}
        onClose={() => setConfigModalIg(null)}
        channelRecord={configModalIg}
        onSaved={async () => {
          await loadInstagramChannels()
          await onReload()
        }}
      />
      {/* Modal de Alocação / Assumir Atendimento */}
      <WhatsAppAssignModal
        isOpen={Boolean(assignModalNumber)}
        onClose={() => setAssignModalNumber(null)}
        numberRecord={assignModalNumber}
        allUsers={allUsers}
        currentUserId={currentUser?.id}
        isGestor={isGestor}
        onSuccess={onReload}
      />
      {/* Modal de Histórico de Atendentes do Número */}
      {historyModalNumber && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[80vh] flex flex-col shadow-2xl border border-slate-200">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Histórico de Atendentes • {historyModalNumber.sector}
                </h3>
                <p className="text-xs text-slate-500">
                  Registro de quem atendeu por esta linha e quando
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalNumber(null)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-4 flex-1 overflow-y-auto space-y-2.5">
              {getHistoryForNumber(historyModalNumber.id).map((assign) => (
                <div
                  key={assign.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">{assign.operator_name}</span>
                    <Badge
                      variant="outline"
                      className={`text-[9px] ${
                        assign.is_active
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {assign.is_active ? 'Ativo Atualmente' : 'Encerrado'}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-2">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>
                      Início:{' '}
                      {assign.started_at
                        ? new Date(assign.started_at).toLocaleString('pt-BR')
                        : '—'}
                    </span>
                    {assign.ended_at && (
                      <span>• Fim: {new Date(assign.ended_at).toLocaleString('pt-BR')}</span>
                    )}
                  </div>
                  {assign.notes && (
                    <p className="text-[11px] text-slate-600 italic">Nota: {assign.notes}</p>
                  )}
                </div>
              ))}
            </div>

            <div className="p-3 border-t border-slate-200 text-right">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setHistoryModalNumber(null)}
                className="text-xs"
              >
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
