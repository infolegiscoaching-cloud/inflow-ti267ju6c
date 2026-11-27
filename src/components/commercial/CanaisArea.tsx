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
  ShieldAlert,
  History,
  Loader2,
  AlertCircle,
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
import {
  getSectorDisplayName,
  formatWhatsAppDisplayName,
  extractUserSectors,
  userMatchesSector,
  isSectorMatch,
} from '@/lib/formatters'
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
  const { allSectors, waUnreadCounts } = useAuth()
  const [activeChannelTab, setActiveChannelTab] = useState<'whatsapp' | 'outros'>('whatsapp')
  const [configModalNumber, setConfigModalNumber] = useState<WhatsAppNumberRecord | null>(null)
  const [assignModalNumber, setAssignModalNumber] = useState<WhatsAppNumberRecord | null>(null)
  const [historyModalNumber, setHistoryModalNumber] = useState<WhatsAppNumberRecord | null>(null)
  const [qrModalNumber, setQrModalNumber] = useState<WhatsAppNumberRecord | null>(null)
  const [copiedWebhook, setCopiedWebhook] = useState(false)
  const [syncingHistoryId, setSyncingHistoryId] = useState<string | null>(null)

  const handleSyncHistory = async (num: WhatsAppNumberRecord) => {
    if (syncingHistoryId) return
    setSyncingHistoryId(num.id)
    try {
      const res = await whatsappService.importarHistorico(num.id)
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
      await onReload()
    } catch (err: any) {
      toast({
        title: 'Erro ao sincronizar histórico',
        description: err?.message || 'Falha ao buscar histórico na Evolution API.',
        variant: 'destructive',
      })
    } finally {
      setSyncingHistoryId(null)
    }
  }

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

  // Estado local otimista do interruptor Íris por linha (B4): reflete na hora,
  // antes da confirmação do banco; revertido em caso de erro.
  const [aiOptimistic, setAiOptimistic] = useState<Record<string, boolean>>({})
  const [togglingAiId, setTogglingAiId] = useState<string | null>(null)

  const handleToggleAi = async (num: WhatsAppNumberRecord) => {
    if (togglingAiId) return
    const nextState = !(aiOptimistic[num.id] ?? num.ai_auto_reply !== false)
    // Atualização otimista: chip/faixa mudam imediatamente
    setAiOptimistic((prev) => ({ ...prev, [num.id]: nextState }))
    setTogglingAiId(num.id)
    try {
      await whatsappService.updateNumberConfig(num.id, {
        ai_auto_reply: nextState,
      })
      toast({
        title: nextState ? 'Íris ativada' : 'Íris pausada',
        description: `Resposta automática — Íris para o setor ${getSectorDisplayName(num.sector, allSectors)} ${
          nextState ? 'ligada' : 'desligada'
        }.`,
      })
      await onReload()
    } catch (err: any) {
      // Reverte a atualização otimista
      setAiOptimistic((prev) => {
        const next = { ...prev }
        delete next[num.id]
        return next
      })
      toast({
        title: 'Erro ao atualizar IA',
        description: err.message || 'Não foi possível alterar o interruptor da Íris.',
        variant: 'destructive',
      })
    } finally {
      setTogglingAiId(null)
    }
  }

  // Lista unificada de setores do usuário atual (array 'setores' ou JSON/string com fallback para o campo único 'sector')
  const rawUserSectors: string[] = extractUserSectors(currentUser)
  if (rawUserSectors.length === 0) {
    rawUserSectors.push('Geral')
  }

  // Helper defensivo e robusto para verificar se um número de WhatsApp pertence a algum dos setores do usuário
  const isUserSectorNumber = (numSector: string): boolean => {
    if (!numSector) return false
    return userMatchesSector(currentUser, numSector, allSectors)
  }

  // Visibilidade:
  // Gestor vê os números de todos os setores.
  // Colaborador vê TODAS as linhas dos seus setores + linhas com atribuição ativa.
  // NÃO mostrar ao colaborador linhas de setores que não são dele.
  const visibleNumbers = numbers.filter((num) => {
    if (isGestor) return true
    if (isUserSectorNumber(num.sector)) return true
    const hasAssignment = assignments.some(
      (a) => a.whatsapp_number === num.id && a.user === currentUser?.id && a.is_active,
    )
    return hasAssignment
  })

  // Permissões do usuário para o número selecionado:
  // Colaborador pode conectar QR code em qualquer linha do seu setor (ou se gestor).
  const canConnectQr = (num: WhatsAppNumberRecord) => {
    if (isGestor) return true
    return isUserSectorNumber(num.sector)
  }

  const selectedNumber = visibleNumbers.find((n) => n.id === selectedNumberId) || visibleNumbers[0]

  const getActiveAssignmentsForNumber = (numId: string) => {
    return assignments.filter((a) => a.whatsapp_number === numId && a.is_active)
  }

  const getHistoryForNumber = (numId: string) => {
    return assignments.filter((a) => a.whatsapp_number === numId)
  }

  // Total de não lidas estilo WhatsApp da linha (soma de todas as conversas do número)
  const waUnreadForNumber = (numId: string): number => {
    const prefix = `${numId}::`
    return Object.entries(waUnreadCounts).reduce(
      (acc, [key, value]) => (key.startsWith(prefix) ? acc + value : acc),
      0,
    )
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
    <div className="space-y-3 sm:space-y-3.5">
      {/* Sub-navegação interna de canais */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-[#161922] p-2.5 rounded-lg border border-white/10">
        <div className="flex items-center gap-1 p-0.5 bg-[#0B0C11] rounded-lg border border-white/10">
          <button
            type="button"
            onClick={() => setActiveChannelTab('whatsapp')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
              activeChannelTab === 'whatsapp'
                ? 'bg-[#161922] text-[#10B981] border border-white/10'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#10B981]" />
            <span>WhatsApp por Setores</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 ml-0.5">
              {visibleNumbers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveChannelTab('outros')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
              activeChannelTab === 'outros'
                ? 'bg-[#161922] text-[#D4AF37] border border-white/10'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Demais Canais</span>
          </button>
        </div>

        {activeChannelTab === 'whatsapp' && (
          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => setCurrentView('cards')}
              className={`text-xs h-8 px-3 rounded-lg gap-1.5 font-semibold inline-flex items-center transition-colors cursor-pointer ${
                currentView === 'cards'
                  ? 'bg-[#1B1F2A] text-[#F8FAFC] border border-white/10'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1B1F2A]/60'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Painel de Números</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrentView('chat')}
              className={`text-xs h-8 px-3 rounded-lg gap-1.5 font-semibold inline-flex items-center transition-colors cursor-pointer ${
                currentView === 'chat'
                  ? 'bg-[#10B981] text-white'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1B1F2A]/60'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Conversas & Envio</span>
            </button>
          </div>
        )}
      </div>
      {activeChannelTab === 'whatsapp' ? (
        <div className="space-y-2.5">
          {/* Navegação entre Setores / Números */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full">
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
                    className={`flex items-center gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-[#161922] text-[#D4AF37] border border-[#D4AF37]/50'
                        : 'bg-[#161922] text-[#94A3B8] hover:text-[#F8FAFC] border border-white/10'
                    }`}
                  >
                    <div
                      className={`w-2 h-2 rounded-full ${
                        isConnected ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                    <span>{getSectorDisplayName(num.sector, allSectors)}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                        isSelected ? 'bg-indigo-500 text-white' : 'bg-[#1B1F2A] text-[#94A3B8]'
                      }`}
                    >
                      {activeList.length} {activeList.length === 1 ? 'atendente' : 'atendentes'}
                    </span>
                    {num.ai_auto_reply !== false && (
                      <span
                        className={`text-[9px] px-1 rounded font-bold ${
                          isSelected
                            ? 'bg-emerald-500 text-white'
                            : 'bg-emerald-500/10 text-emerald-400'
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
              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                {selectedNumber.status === 'conectado' &&
                  (isGestor || isUserSectorNumber(selectedNumber.sector)) && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleSyncHistory(selectedNumber)}
                      disabled={syncingHistoryId === selectedNumber.id}
                      className="text-xs h-7.5 px-2.5 border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 gap-1 font-semibold cursor-pointer"
                      title="Puxar mensagens e histórico recente do WhatsApp"
                    >
                      {syncingHistoryId === selectedNumber.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <History className="w-3.5 h-3.5" />
                      )}
                      <span>
                        <span className="hidden sm:inline">
                          {syncingHistoryId === selectedNumber.id ? 'Sincronizando' : 'Sincronizar'}
                        </span>{' '}
                        Histórico
                      </span>
                    </Button>
                  )}
                {canConnectQr(selectedNumber) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setQrModalNumber(selectedNumber)}
                    className="text-xs h-7.5 px-2.5 border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 gap-1 font-semibold"
                    title={
                      isGestor
                        ? 'Conectar WhatsApp via QR Code'
                        : `Conectar celular do setor ${getSectorDisplayName(selectedNumber.sector, allSectors)} via QR Code`
                    }
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>
                      <span className="hidden sm:inline">Conectar</span> QR
                    </span>
                  </Button>
                )}
                {isGestor && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setConfigModalNumber(selectedNumber)}
                    className="text-xs h-7.5 px-2.5 border-white/15 gap-1 font-medium bg-[#161922]"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#94A3B8]" />
                    <span>
                      Configurar <span className="hidden sm:inline">API</span>
                    </span>
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={() => setAssignModalNumber(selectedNumber)}
                  className="text-xs h-7.5 px-2.5 bg-indigo-500 hover:bg-indigo-600 text-white gap-1"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{isGestor ? 'Alocar' : 'Assumir'}</span>
                </Button>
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
                const isMySector = isUserSectorNumber(num.sector)
                const amIAssigned = activeList.some((a) => a.user === currentUser?.id)
                const aiEnabled = num.ai_auto_reply !== false

                return (
                  <div
                    key={num.id}
                    className="bg-[#161922] rounded-lg border border-white/10 transition-all flex flex-col overflow-hidden"
                  >
                    {/* Header do Card */}
                    <div className="p-4 border-b border-white/10 bg-[#1B1F2A]/50">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <Badge
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-lg uppercase ${
                            num.sector === 'Administrativo'
                              ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                              : num.sector === 'Cursos'
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                : 'bg-sky-500/10 text-sky-400 border-sky-500/20'
                          }`}
                        >
                          SETOR {getSectorDisplayName(num.sector, allSectors).toUpperCase()}
                        </Badge>

                        {/* Status da Conexão */}
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                            }`}
                          />
                          <span className="text-[11px] font-semibold text-[#94A3B8]">
                            {isConnected ? 'Evolution Conectada' : 'Aguardando Credenciais'}
                          </span>
                        </div>
                      </div>

                      <h3 className="text-base font-bold text-[#F8FAFC] leading-tight">
                        {formatWhatsAppDisplayName(num.display_name, num.sector, allSectors)}
                      </h3>

                      <div className="flex items-center gap-1.5 text-xs text-[#94A3B8] mt-1">
                        <Phone className="w-3.5 h-3.5 text-[#10B981]" />
                        <span className="font-mono font-medium text-[#F8FAFC]">
                          {num.phone_number || 'Telefone não configurado'}
                        </span>
                        {/* Contador de não lidas estilo WhatsApp */}
                        {(() => {
                          const unread = waUnreadForNumber(num.id)
                          if (unread <= 0) return null
                          return (
                            <span
                              className="ml-auto text-[10px] font-bold min-w-[20px] h-5 px-1.5 rounded-full bg-[#EF4444] text-white flex items-center justify-center shadow-2xs"
                              title={`${unread} mensagem${unread === 1 ? '' : 's'} não lida${unread === 1 ? '' : 's'} nesta linha`}
                            >
                              {unread > 99 ? '99+' : unread}
                            </span>
                          )
                        })()}
                      </div>

                      {/* Controle do Agente de IA para este número — acessível a TODO
                          operador que já vê a linha (visibilidade por setor acima) */}
                      <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Bot className="w-3.5 h-3.5 shrink-0" />
                          <span className="text-xs font-semibold text-[#F8FAFC]/90">
                            Resposta automática — Íris:
                          </span>
                          {aiEnabled ? (
                            <span
                              className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1"
                              title="A Íris responde automaticamente os clientes nesta linha"
                            >
                              <Check className="w-2.5 h-2.5" />
                              Íris ativa
                            </span>
                          ) : (
                            <span
                              className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/40 flex items-center gap-1 animate-pulse"
                              title="As respostas automáticas estão DESLIGADAS — religar no fim do expediente"
                            >
                              <AlertCircle className="w-2.5 h-2.5" />
                              Íris pausada
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleAi(num)}
                          disabled={togglingAiId === num.id}
                          title={
                            aiEnabled
                              ? 'Pausar a Íris nesta linha (desliga as respostas automáticas)'
                              : 'Religar a Íris nesta linha (reativa as respostas automáticas)'
                          }
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                            aiEnabled
                              ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-500/40'
                          }`}
                        >
                          {togglingAiId === num.id ? '...' : aiEnabled ? 'Pausar' : 'Religar'}
                        </button>
                      </div>

                      {num.notes && (
                        <p className="text-[11px] text-[#64748B] mt-2 line-clamp-2 leading-relaxed">
                          {num.notes}
                        </p>
                      )}

                      {/* Confiabilidade: chip de recepção atrasada (sem webhook há > 15 min) */}
                      {(() => {
                        const evolutionLine =
                          Boolean(num.evolution_instance_name) ||
                          Boolean(num.evolution_server_url) ||
                          Boolean(num.evolution_api_key)
                        const lastAt = num.evolution_last_webhook_at
                        const lastMs = lastAt ? new Date(lastAt).getTime() : 0
                        const atrasada =
                          isConnected &&
                          evolutionLine &&
                          (!lastAt || !lastMs || Date.now() - lastMs > 15 * 60 * 1000)
                        if (!atrasada) return null
                        return (
                          <div
                            className="mt-2.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-center gap-1.5"
                            title={
                              lastAt
                                ? 'Último webhook recebido há mais de 15 minutos — o backfill automático está sincronizando as mensagens'
                                : 'Nenhum webhook recebido ainda nesta linha — o backfill automático está sincronizando as mensagens'
                            }
                          >
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 animate-pulse" />
                            Recepção atrasada — sincronizando
                          </div>
                        )
                      })()}

                      {/* Status de Sincronização e Botão de Histórico no Card */}
                      {num.status === 'conectado' && (
                        <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 text-[11px] text-[#94A3B8]">
                            <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                            <span className="text-emerald-400 font-medium">
                              Sincronização ativa
                            </span>
                          </div>

                          {(isGestor || isUserSectorNumber(num.sector)) && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleSyncHistory(num)}
                              disabled={syncingHistoryId === num.id}
                              className="text-[11px] h-6.5 px-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/30 gap-1 font-semibold shrink-0 cursor-pointer"
                              title="Puxar mensagens e conversas antigas do WhatsApp deste número"
                            >
                              {syncingHistoryId === num.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <History className="w-3 h-3" />
                              )}
                              <span>
                                {syncingHistoryId === num.id
                                  ? 'Sincronizando...'
                                  : 'Sincronizar histórico'}
                              </span>
                            </Button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Colaboradores Autorizados / Atendentes Ativos */}
                    <div className="p-4 flex-1 flex flex-col space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#F8FAFC]/90 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-indigo-400" />
                          Atendentes Autorizados ({activeList.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setHistoryModalNumber(num)}
                          className="text-[11px] text-[#64748B] hover:text-indigo-400 flex items-center gap-1"
                        >
                          <Clock className="w-3 h-3" />
                          Histórico ({historyList.length})
                        </button>
                      </div>

                      {activeList.length === 0 ? (
                        <div className="p-4 rounded-xl bg-[#0F111A] border border-dashed border-white/10 text-center text-xs text-[#94A3B8] space-y-2">
                          <p>Nenhum atendente alocado no momento.</p>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setAssignModalNumber(num)}
                            className="text-xs h-7 border-indigo-500/30 text-indigo-400 bg-[#161922]"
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
                                    ? 'bg-indigo-500/10 border-indigo-500/20'
                                    : 'bg-[#0F111A]/70 border-white/5'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <UserAvatar
                                    user={assignedUser}
                                    name={assign.operator_name}
                                    className="w-7 h-7 ring-1 ring-white/10 shrink-0"
                                    fallbackClassName="text-[10px] font-bold"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1">
                                      <span className="font-semibold text-xs text-[#F8FAFC] truncate">
                                        {assign.operator_name}
                                      </span>
                                      {isSelf && (
                                        <span className="text-[9px] font-bold bg-indigo-600 text-white px-1 rounded">
                                          Você
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[10px] text-[#64748B] block truncate">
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
                                    className="p-1 rounded-md text-[#64748B] hover:text-rose-400 hover:bg-[#161922] transition-colors"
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
                    <div className="p-3 bg-[#0F111A] border-t border-white/5 flex flex-wrap items-center justify-between gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedNumberId(num.id)
                          setCurrentView('chat')
                        }}
                        className="text-xs h-8 flex-1 min-w-[120px] px-2.5 sm:px-3 bg-[#161922] hover:bg-[#1B1F2A] text-[#F8FAFC] border-white/10 hover:border-[#D4AF37]/40 gap-1.5 shrink-0 whitespace-nowrap font-medium"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                        <span className="whitespace-nowrap">Abrir Conversas</span>
                      </Button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          onClick={() => setAssignModalNumber(num)}
                          className="text-xs h-8 px-2.5 bg-indigo-500 hover:bg-indigo-600 text-white gap-1 shrink-0 whitespace-nowrap font-medium"
                        >
                          <UserPlus className="w-3.5 h-3.5 shrink-0" />
                          <span>{isGestor ? 'Alocar' : 'Assumir'}</span>
                        </Button>

                        {canConnectQr(num) && (
                          <button
                            type="button"
                            title={
                              isGestor
                                ? 'Conectar WhatsApp via QR code'
                                : `Conectar celular do setor ${getSectorDisplayName(num.sector, allSectors)} via QR code`
                            }
                            onClick={() => setQrModalNumber(num)}
                            className="p-2 rounded-lg text-emerald-400 hover:bg-[#161922] border border-transparent hover:border-white/10 transition-colors cursor-pointer shrink-0"
                          >
                            <QrCode className="w-4 h-4 shrink-0" />
                          </button>
                        )}

                        {isGestor && (
                          <button
                            type="button"
                            title="Configurar credenciais Evolution API"
                            onClick={() => setConfigModalNumber(num)}
                            className="p-2 rounded-lg text-[#94A3B8] hover:text-indigo-400 hover:bg-[#161922] border border-transparent hover:border-white/10 transition-colors shrink-0"
                          >
                            <Settings className="w-4 h-4 shrink-0" />
                          </button>
                        )}
                      </div>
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
            <div className="p-5 rounded-xl bg-[#161922] border border-white/10 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-xl bg-pink-500/10 border border-pink-500/20 flex items-center justify-center text-pink-400">
                  <Instagram className="w-5 h-5" />
                </div>
                <Badge
                  variant="outline"
                  className="text-[10px] bg-amber-500/10 text-amber-300 border-amber-500/20"
                >
                  Aguardando Credenciais
                </Badge>
              </div>
              <div>
                <h4 className="text-sm font-bold text-[#F8FAFC]">Instagram Direct Oficial</h4>
                <p className="text-xs text-[#94A3B8] mt-1">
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
                  className="p-5 rounded-xl bg-[#161922] border border-white/10 shadow-2xs space-y-3.5 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-pink-500/10 border border-pink-500/20 flex items-center justify-center text-pink-400">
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
                            isConnected ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {isConnected ? 'Instagram Conectado' : 'Aguardando Credenciais'}
                        </span>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-[#F8FAFC]">{ig.display_name}</h4>
                      <p className="text-xs text-[#94A3B8] mt-0.5">
                        Mensagens diretas sincronizadas no CRM comercial e Atendimentos.
                      </p>
                    </div>

                    <div className="p-3 bg-[#0F111A] rounded-xl text-xs space-y-1.5 text-[#94A3B8] border border-white/5">
                      <div className="flex justify-between items-center">
                        <span className="text-[#94A3B8]">Perfil:</span>
                        <strong className="text-[#F8FAFC] font-mono">@{ig.username}</strong>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-[#94A3B8]">Setor:</span>
                        <span className="text-indigo-400 font-semibold">
                          {ig.sector || 'Comercial'}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-[#94A3B8]">Provedor:</span>
                        <span className="text-[#F8FAFC]/90 font-mono text-[11px]">
                          {ig.api_server_url
                            ? 'Evolution Gateway'
                            : ig.access_token
                              ? 'Meta Graph API'
                              : 'Não configurado'}
                        </span>
                      </div>
                    </div>

                    {/* Webhook copy pill */}
                    <div className="p-2 bg-[#0B0C11] text-[#CBD5E1] rounded-lg text-[11px] flex items-center justify-between gap-2">
                      <div className="truncate font-mono text-emerald-300">
                        /backend/v1/instagram/webhook
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(instagramWebhookUrl)
                          toast({ title: 'Webhook Instagram copiado!' })
                        }}
                        className="text-[10px] px-2 py-0.5 bg-[#1B1F2A] hover:bg-[#222736] text-white rounded shrink-0 flex items-center gap-1"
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
                      className="w-full text-xs h-8 border-pink-500/30 hover:bg-pink-500/10 text-pink-400 font-semibold gap-1.5"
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
          <div className="p-5 rounded-xl bg-[#161922] border border-white/10 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                <PhoneCall className="w-5 h-5" />
              </div>{' '}
              <Badge
                variant="outline"
                className="text-[10px] bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
              >
                Ativo
              </Badge>
            </div>
            <div>
              <h4 className="text-sm font-bold text-[#F8FAFC]">Linha Telefônica / PABX</h4>
              <p className="text-xs text-[#94A3B8] mt-1">
                Atendimento por voz com registro de recados, direcionamento para atendentes e
                retorno agendado.
              </p>
            </div>
            <div className="p-3 bg-[#0F111A] rounded-xl text-xs space-y-1 text-[#94A3B8]">
              <div className="flex justify-between">
                <span>Central Telefônica:</span>
                <strong className="text-[#F8FAFC]">(11) 3244-9900</strong>
              </div>
              <div className="flex justify-between">
                <span>Ramal Principal:</span>
                <span className="text-indigo-400 font-semibold">Ramal 101 - Recepção</span>
              </div>
            </div>
            <p className="text-[11px] text-[#64748B]">
              Permite registrar ligações diretamente como leads ou oportunidades comerciais.
            </p>
          </div>

          {/* Canal Presencial / Sede */}
          <div className="p-5 rounded-xl bg-[#161922] border border-white/10 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                <Users className="w-5 h-5" />
              </div>
              <Badge
                variant="outline"
                className="text-[10px] bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
              >
                Ativo
              </Badge>
            </div>
            <div>
              <h4 className="text-sm font-bold text-[#F8FAFC]">Atendimento Presencial</h4>
              <p className="text-xs text-[#94A3B8] mt-1">
                Recepção física na sede da empresa para entrega de documentos, alinhamentos e
                matrículas presenciais.
              </p>
            </div>
            <div className="p-3 bg-[#0F111A] rounded-xl text-xs space-y-1 text-[#94A3B8]">
              <div className="flex justify-between">
                <span>Balcão de Atendimento:</span>
                <strong className="text-[#F8FAFC]">Sede Administrativa</strong>
              </div>
              <div className="flex justify-between">
                <span>Horário Comercial:</span>
                <span className="text-indigo-400 font-semibold">08:00 às 18:00</span>
              </div>
            </div>
            <p className="text-[11px] text-[#64748B]">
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
      {/* Modal de Conexão por QR Code */}
      <WhatsAppQrModal
        isOpen={Boolean(qrModalNumber)}
        onClose={() => setQrModalNumber(null)}
        numberRecord={qrModalNumber}
        isGestor={isGestor}
        currentUser={currentUser}
        allSectors={allSectors}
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
          <div className="bg-[#161922] rounded-xl max-w-lg w-full max-h-[80vh] flex flex-col shadow-2xl border border-white/10">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#F8FAFC]">
                  Histórico de Atendentes •{' '}
                  {getSectorDisplayName(historyModalNumber.sector, allSectors)}
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  Registro de quem atendeu por esta linha e quando
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalNumber(null)}
                className="text-[#64748B] hover:text-[#F8FAFC]/90 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-4 flex-1 overflow-y-auto space-y-2.5">
              {getHistoryForNumber(historyModalNumber.id).map((assign) => (
                <div
                  key={assign.id}
                  className="p-3 rounded-xl border border-white/10 bg-[#0F111A] text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#F8FAFC]">{assign.operator_name}</span>
                    <Badge
                      variant="outline"
                      className={`text-[9px] ${
                        assign.is_active
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          : 'bg-[#1B1F2A] text-[#94A3B8]'
                      }`}
                    >
                      {assign.is_active ? 'Ativo Atualmente' : 'Encerrado'}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-[#94A3B8] flex items-center gap-2">
                    <Clock className="w-3 h-3 text-[#64748B]" />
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
                    <p className="text-[11px] text-[#94A3B8] italic">Nota: {assign.notes}</p>
                  )}
                </div>
              ))}
            </div>

            <div className="p-3 border-t border-white/10 text-right">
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
