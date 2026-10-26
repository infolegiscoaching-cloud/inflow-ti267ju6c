import React, { useState, useEffect } from 'react'
import {
  Phone,
  Settings,
  UserPlus,
  Users,
  Shield,
  ShieldAlert,
  CheckCircle2,
  Clock,
  ArrowRight,
  MessageSquare,
  Building2,
  History,
  PhoneForwarded,
  Info,
  UserX,
  PhoneCall,
  Check,
  Send,
  Globe,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { UserAvatar } from '@/components/UserAvatar'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/hooks/use-toast'
import { whatsappService } from '@/services/dataService'
import { WhatsAppConfigModal } from './WhatsAppConfigModal'
import { WhatsAppAssignModal } from './WhatsAppAssignModal'
import { WhatsAppChatView } from './WhatsAppChatView'
import { getSectorDisplayName, formatWhatsAppDisplayName } from '@/lib/formatters'
import type { WhatsAppNumberRecord, WhatsAppAssignmentRecord, UserRecord } from '@/types'

export const WhatsAppModule: React.FC = () => {
  const { currentUser, allUsers, allSectors } = useAuth()
  const { toast } = useToast()

  const [numbers, setNumbers] = useState<WhatsAppNumberRecord[]>([])
  const [assignments, setAssignments] = useState<WhatsAppAssignmentRecord[]>([])
  const [selectedNumberId, setSelectedNumberId] = useState<string>('')
  const [currentView, setCurrentView] = useState<'cards' | 'chat'>('cards')
  const [loading, setLoading] = useState(true)

  // Modais
  const [configModalNumber, setConfigModalNumber] = useState<WhatsAppNumberRecord | null>(null)
  const [assignModalNumber, setAssignModalNumber] = useState<WhatsAppNumberRecord | null>(null)
  const [historyModalNumber, setHistoryModalNumber] = useState<WhatsAppNumberRecord | null>(null)

  const isGestor = currentUser?.role === 'gestor'
  const userSector = currentUser?.sector || 'Geral'

  const loadData = async () => {
    try {
      setLoading(true)
      const [allNums, allAssigns] = await Promise.all([
        whatsappService.getAllNumbers(),
        whatsappService.getAssignments(),
      ])

      setNumbers(allNums)
      setAssignments(allAssigns)

      // Se ainda não tem selecionado, escolhe o do setor do colaborador ou o primeiro para gestor
      if (!selectedNumberId && allNums.length > 0) {
        const mySectorNumber = allNums.find(
          (n) => n.sector.toLowerCase() === userSector.toLowerCase(),
        )
        setSelectedNumberId(mySectorNumber ? mySectorNumber.id : allNums[0].id)
      }
    } catch (err) {
      console.error('Erro ao carregar módulo de WhatsApp:', err)
      toast({
        title: 'Erro ao carregar dados',
        description: 'Não foi possível carregar os números de WhatsApp dos setores.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const userSectorsList: string[] = []
  if (Array.isArray(currentUser?.setores) && currentUser.setores.length > 0) {
    currentUser.setores.forEach((s) => {
      const t = (s || '').trim()
      if (t && !userSectorsList.includes(t)) userSectorsList.push(t)
    })
  }
  if (currentUser?.sector && !userSectorsList.includes(currentUser.sector.trim())) {
    userSectorsList.push(currentUser.sector.trim())
  }
  if (userSectorsList.length === 0) userSectorsList.push('Geral')

  const isUserSectorNumber = (sec: string) => {
    const secLower = (sec || '').toLowerCase()
    return userSectorsList.some((us) => {
      const usLower = us.toLowerCase()
      return (
        usLower === secLower ||
        ((usLower.includes('administrativo') || usLower.includes('financeiro')) &&
          (secLower.includes('administrativo') || secLower.includes('financeiro')))
      )
    })
  }

  // Filtragem de visibilidade:
  // Gestor vê todos os 3 números (Administrativo, Cursos, Contábil).
  // Colaborador vê os números/setores aos quais está vinculado ou autorizado, ou de seus setores.
  const visibleNumbers = numbers.filter((num) => {
    if (isGestor) return true
    if (isUserSectorNumber(num.sector)) return true
    // Se o colaborador tem atribuição ativa neste número, também vê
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
      await loadData()
    } catch (err: any) {
      toast({
        title: 'Erro ao desvincular',
        description: err.message || 'Falha ao encerrar vínculo.',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Banner Explicativo - Fim dos telefones particulares */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 text-white p-5 sm:p-6 shadow-md">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold backdrop-blur-xs">
              <PhoneCall className="w-3.5 h-3.5" />
              Atendimento Corporativo Centralizado
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              WhatsApp Oficial por Setor
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed">
              Os atendimentos passam a ser realizados exclusivamente pelos números oficiais da
              empresa nos setores{' '}
              <strong>{getSectorDisplayName('Administrativo', allSectors)}</strong>,{' '}
              <strong>{getSectorDisplayName('Cursos', allSectors)}</strong> e{' '}
              <strong>{getSectorDisplayName('Contábil', allSectors)}</strong>. Cada colaborador se
              identifica pelo nome nas mensagens, eliminando o uso de celulares particulares.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
            <Button
              variant={currentView === 'cards' ? 'secondary' : 'ghost'}
              onClick={() => setCurrentView('cards')}
              className={`text-xs font-semibold gap-1.5 h-9 ${
                currentView === 'cards'
                  ? 'bg-[#1B1F2A] text-[#F8FAFC] hover:bg-[#222736] border border-white/10'
                  : 'text-white hover:bg-white/10'
              }`}
            >
              <Users className="w-4 h-4" />
              Painel de Números
            </Button>
            <Button
              variant={currentView === 'chat' ? 'secondary' : 'ghost'}
              onClick={() => setCurrentView('chat')}
              className={`text-xs font-semibold gap-1.5 h-9 ${
                currentView === 'chat'
                  ? 'bg-[#1B1F2A] text-[#F8FAFC] hover:bg-[#222736] border border-white/10'
                  : 'text-white hover:bg-white/10'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              Atendimento & Mensagens
            </Button>
          </div>
        </div>
      </div>

      {/* Navegação entre Setores / Números */}
      <div className="flex items-center justify-between gap-3 overflow-x-auto pb-1">
        <div className="flex items-center gap-2">
          {visibleNumbers.map((num) => {
            const isSelected = selectedNumber?.id === num.id
            const activeList = getActiveAssignmentsForNumber(num.id)
            const isConnected = num.status === 'conectado' && Boolean(num.access_token)

            return (
              <button
                key={num.id}
                type="button"
                onClick={() => setSelectedNumberId(num.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all shrink-0 ${
                  isSelected
                    ? 'bg-[#D4AF37] text-[#0B0C11] shadow-sm shadow-[#D4AF37]/30 ring-2 ring-[#D4AF37]/40'
                    : 'bg-[#1B1F2A] text-[#94A3B8] hover:bg-[#222736] hover:text-[#F8FAFC] border border-white/10'
                }`}
              >
                <div
                  className={`w-2.5 h-2.5 rounded-full ${
                    isConnected ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span>{getSectorDisplayName(num.sector, allSectors)}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    isSelected ? 'bg-[#0B0C11] text-[#D4AF37]' : 'bg-white/10 text-[#94A3B8]'
                  }`}
                >
                  {activeList.length} {activeList.length === 1 ? 'atendente' : 'atendentes'}
                </span>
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
                onClick={() => setConfigModalNumber(selectedNumber)}
                className="text-xs h-8 border-white/10 text-[#94A3B8] hover:bg-[#1B1F2A] hover:text-[#F8FAFC] gap-1.5"
              >
                <Settings className="w-3.5 h-3.5 text-[#94A3B8]" />
                Configurar WhatsApp Cloud API
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => setAssignModalNumber(selectedNumber)}
              className="text-xs h-8 bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] gap-1.5 font-semibold"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {isGestor ? 'Alocar Colaborador' : 'Assumir Atendimento'}
            </Button>
          </div>
        )}
      </div>

      {/* CONTEÚDO PRINCIPAL: PAINEL DE NÚMEROS OU ATENDIMENTO */}
      {currentView === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {visibleNumbers.map((num) => {
            const activeList = getActiveAssignmentsForNumber(num.id)
            const historyList = getHistoryForNumber(num.id)
            const isConnected = num.status === 'conectado' && Boolean(num.access_token)
            const isMySector = num.sector.toLowerCase() === userSector.toLowerCase()
            const amIAssigned = activeList.some((a) => a.user === currentUser?.id)

            return (
              <div
                key={num.id}
                className="bg-[#161922] rounded-2xl border border-white/10 shadow-xs hover:shadow-md hover:border-[#D4AF37]/30 transition-all flex flex-col overflow-hidden"
              >
                {/* Header do Card */}
                <div className="p-4 border-b border-white/5 bg-[#0F111A]">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <Badge
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-lg uppercase ${
                        num.sector === 'Administrativo'
                          ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30'
                          : num.sector === 'Cursos'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                      }`}
                    >
                      SETOR {getSectorDisplayName(num.sector, allSectors).toUpperCase()}
                    </Badge>

                    {/* Status da API da Meta */}
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                        }`}
                      />
                      <span className="text-[11px] font-semibold text-[#94A3B8]">
                        {isConnected ? 'API Conectada' : 'Aguardando Credenciais'}
                      </span>
                    </div>
                  </div>

                  <h3 className="text-base font-bold text-[#F8FAFC] leading-tight">
                    {formatWhatsAppDisplayName(num.display_name, num.sector, allSectors)}
                  </h3>

                  <div className="flex items-center gap-1.5 text-xs text-[#94A3B8] mt-1">
                    <Phone className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="font-mono font-medium">
                      {num.phone_number || 'Telefone não cadastrado'}
                    </span>
                  </div>

                  {num.notes && (
                    <p className="text-[11px] text-[#64748B] mt-2 line-clamp-2 leading-relaxed">
                      {num.notes}
                    </p>
                  )}
                </div>

                {/* Colaboradores Autorizados / Atendentes Ativos */}
                <div className="p-4 flex-1 flex flex-col space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#F8FAFC] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#D4AF37]" />
                      Atendentes Autorizados ({activeList.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setHistoryModalNumber(num)}
                      className="text-[11px] text-[#64748B] hover:text-[#D4AF37] flex items-center gap-1"
                    >
                      <History className="w-3 h-3" />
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
                        className="text-xs h-7 border-[#D4AF37]/40 text-[#D4AF37] hover:bg-[#D4AF37]/10"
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
                                ? 'bg-[#D4AF37]/10 border-[#D4AF37]/30'
                                : 'bg-[#0F111A] border-white/10'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <UserAvatar
                                user={assignedUser}
                                name={assign.operator_name}
                                className="w-7 h-7 ring-1 ring-[#222736] shrink-0"
                                fallbackClassName="text-[10px] font-bold"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1">
                                  <span className="font-semibold text-xs text-[#F8FAFC] truncate">
                                    {assign.operator_name}
                                  </span>
                                  {isSelf && (
                                    <span className="text-[9px] font-bold bg-[#D4AF37] text-[#0B0C11] px-1 rounded">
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
                                onClick={() => handleDeactivate(assign.id, assign.operator_name)}
                                className="p-1 rounded-md text-[#64748B] hover:text-rose-400 hover:bg-white/10 transition-colors"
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

                {/* Footer do Card com Ações Rápidas */}
                <div className="p-3 bg-[#0F111A] border-t border-white/5 flex items-center justify-between gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedNumberId(num.id)
                      setCurrentView('chat')
                    }}
                    className="text-xs h-8 flex-1 min-w-fit px-3 bg-[#161922] hover:bg-[#1B1F2A] text-[#F8FAFC] hover:text-[#D4AF37] border border-white/10 hover:border-[#D4AF37]/40 gap-1.5 shrink-0 whitespace-nowrap font-medium"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span className="shrink-0 whitespace-nowrap">Abrir Conversas</span>
                  </Button>

                  <Button
                    size="sm"
                    onClick={() => setAssignModalNumber(num)}
                    className="text-xs h-8 bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] gap-1 font-semibold"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {isGestor ? 'Alocar' : 'Assumir'}
                  </Button>

                  {isGestor && (
                    <button
                      type="button"
                      title="Configurar credenciais WhatsApp Meta"
                      onClick={() => setConfigModalNumber(num)}
                      className="p-2 rounded-lg text-[#64748B] hover:text-[#D4AF37] hover:bg-white/5 border border-transparent hover:border-white/10 transition-colors"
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
          />
        )
      )}

      {/* Modal de Configuração de Credenciais Meta API (Gestor) */}
      <WhatsAppConfigModal
        isOpen={Boolean(configModalNumber)}
        onClose={() => setConfigModalNumber(null)}
        numberRecord={configModalNumber}
        onSaved={loadData}
      />

      {/* Modal de Alocação / Assumir Atendimento */}
      <WhatsAppAssignModal
        isOpen={Boolean(assignModalNumber)}
        onClose={() => setAssignModalNumber(null)}
        numberRecord={assignModalNumber}
        allUsers={allUsers}
        currentUserId={currentUser?.id}
        isGestor={isGestor}
        onSuccess={loadData}
      />

      {/* Modal de Histórico de Atendentes do Número */}
      {historyModalNumber && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#161922] rounded-2xl max-w-lg w-full max-h-[80vh] flex flex-col shadow-2xl border border-white/10">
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
                className="text-[#64748B] hover:text-[#F8FAFC] text-sm font-bold"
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
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : 'bg-white/5 text-[#94A3B8] border-white/10'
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
