import React, { useState, useEffect } from 'react'
import {
  Briefcase,
  Headphones,
  UserCheck,
  TrendingUp,
  Share2,
  Plus,
  PhoneCall,
  Sparkles,
  Compass,
  Building2,
  Calendar,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'
import { useRealtime } from '@/hooks/use-realtime'
import { useToast } from '@/hooks/use-toast'
import { whatsappService } from '@/services/dataService'
import { AtendimentosArea } from './AtendimentosArea'
import { LeadsArea } from './LeadsArea'
import { VendasArea } from './VendasArea'
import { ClientsArea } from './ClientsArea'
import { CanaisArea } from './CanaisArea'
import { SdrArea } from './SdrArea'
import { OperatorManagementModal } from '@/components/OperatorManagementModal'
import type { WhatsAppNumberRecord, WhatsAppAssignmentRecord } from '@/types'

export type CommercialSubArea = 'atendimentos' | 'sdr' | 'leads' | 'vendas' | 'clientes' | 'canais'

interface CommercialSubAreaConfig {
  id: CommercialSubArea
  label: string
  icon: React.ComponentType<{ className?: string }>
  badgeText?: string
  description: string
}

const COMMERCIAL_AREAS: CommercialSubAreaConfig[] = [
  {
    id: 'atendimentos',
    label: 'Atendimentos',
    icon: Headphones,
    badgeText: 'Omnichannel',
    description: 'Atendimentos vindos dos canais (WhatsApp, Instagram, telefone e presencial)',
  },
  {
    id: 'sdr',
    label: 'SDR / Captação',
    icon: Compass,
    badgeText: 'Outbound',
    description: 'Prospecção ativa, abordagens externas e agendamentos comerciais',
  },
  {
    id: 'leads',
    label: 'Leads',
    icon: UserCheck,
    description: 'Leads captados, informações de contato, origem e status de qualificação',
  },
  {
    id: 'vendas',
    label: 'Vendas',
    icon: TrendingUp,
    description: 'Pipeline de oportunidades em Kanban e fechamentos em andamento',
  },
  {
    id: 'clientes',
    label: 'Clientes',
    icon: Building2,
    badgeText: 'Carteira',
    description: 'Carteira de empresas clientes — entra aqui quando a venda é Ganha',
  },
  {
    id: 'canais',
    label: 'Canais',
    icon: Share2,
    badgeText: 'WhatsApp Oficial',
    description: 'WhatsApp por setores (Administrativo, Cursos e Contábil) e Evolution API',
  },
]

export const CommercialModule: React.FC = () => {
  const { currentUser, allUsers, setWhatsAppNavigationHandler } = useAuth()
  const { toast } = useToast()

  const [activeArea, setActiveArea] = useState<CommercialSubArea>('atendimentos')
  const [operatorModalOpen, setOperatorModalOpen] = useState(false)

  // Estado do WhatsApp mantido com integridade total
  const [numbers, setNumbers] = useState<WhatsAppNumberRecord[]>([])
  const [assignments, setAssignments] = useState<WhatsAppAssignmentRecord[]>([])
  const [selectedNumberId, setSelectedNumberId] = useState<string>('')
  const [currentView, setCurrentView] = useState<'cards' | 'chat'>('cards')
  const [loading, setLoading] = useState(true)

  // Debounce/merge do refetch de assignments: o realtime pode entregar vários
  // eventos em rajada (ex.: backfill gravando vínculos em lote); sem coalescer,
  // cada evento disparava um GET full-list (rajada de 16:26 nos logs).
  const assignmentsTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const assignmentsInFlightRef = React.useRef(false)
  const assignmentsPendingRef = React.useRef(false)
  const refreshAssignments = async () => {
    if (assignmentsInFlightRef.current) {
      assignmentsPendingRef.current = true
      return
    }
    assignmentsInFlightRef.current = true
    try {
      const allAssigns = await whatsappService.getAssignments()
      setAssignments(allAssigns)
    } catch {
      /* mantém o cache anterior */
    } finally {
      assignmentsInFlightRef.current = false
      if (assignmentsPendingRef.current) {
        assignmentsPendingRef.current = false
        setTimeout(() => {
          refreshAssignments()
        }, 0)
      }
    }
  }

  const isGestor = currentUser?.role === 'gestor'
  const loadData = async () => {
    try {
      setLoading(true)
      const [allNums, allAssigns] = await Promise.all([
        whatsappService.getAllNumbers(),
        whatsappService.getAssignments(),
      ])

      setNumbers(allNums)
      setAssignments(allAssigns)

      if (!selectedNumberId && allNums.length > 0) {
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

        const mySectorNumber = allNums.find((n) => {
          const sec = n.sector.toLowerCase()
          return userSectorsList.some((us) => {
            const usLower = us.toLowerCase()
            return (
              usLower === sec ||
              ((usLower.includes('administrativo') || usLower.includes('financeiro')) &&
                (sec.includes('administrativo') || sec.includes('financeiro')))
            )
          })
        })
        setSelectedNumberId(mySectorNumber ? mySectorNumber.id : allNums[0].id)
      }
    } catch (err) {
      console.error('Erro ao carregar dados do módulo comercial:', err)
      toast({
        title: 'Erro ao carregar dados',
        description: 'Não foi possível carregar os canais de atendimento.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    // Sem polling de assignments: uma carga ao entrar + realtime da coleção
    // mantém Canais/WhatsApp atualizados sem rajadas de GET (causa dos 429).
  }, [])

  // Atualização push: criação/alteração de vínculo reflete em todas as telas
  // abertas sem refetch em cadeia.
  useRealtime<WhatsAppAssignmentRecord>(
    'whatsapp_assignments',
    () => {
      // Coalescido: vários eventos em rajada viram no máx. 1 GET após 1,5s
      if (assignmentsTimerRef.current) clearTimeout(assignmentsTimerRef.current)
      assignmentsTimerRef.current = setTimeout(() => {
        refreshAssignments()
      }, 1500)
    },
    true,
  )

  // Registrar handler para abrir o canal WhatsApp certo quando clicar no popup
  useEffect(() => {
    if (setWhatsAppNavigationHandler) {
      setWhatsAppNavigationHandler((numberId: string) => {
        if (numberId) {
          setSelectedNumberId(numberId)
        }
        setCurrentView('chat')
        setActiveArea('canais')
      })
    }
  }, [setWhatsAppNavigationHandler])

  const [initialContactNumber, setInitialContactNumber] = useState<string | null>(null)

  // Ação para abrir diretamente uma conversa no WhatsApp a partir da tela de Atendimentos
  const handleOpenWhatsAppChannel = (numberId?: string, contactNumber?: string) => {
    if (numberId) {
      setSelectedNumberId(numberId)
    }
    if (contactNumber) {
      setInitialContactNumber(contactNumber)
    }
    setCurrentView('chat')
    setActiveArea('canais')
  }

  // Período atual formatado (ex: "Outubro de 2026") para fallback em telas pequenas
  const currentPeriodLabel = new Date().toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  })
  const formattedPeriod = currentPeriodLabel.charAt(0).toUpperCase() + currentPeriodLabel.slice(1)

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Controles mobile (em telas pequenas < sm onde a topbar esconde os botões para não estourar) */}
      <div className="flex sm:hidden items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161922] border border-white/10 text-[11px] text-[#94A3B8]">
          <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span className="font-medium text-[#F8FAFC]">{formattedPeriod}</span>
        </div>
        {isGestor && (
          <button
            type="button"
            onClick={() => setOperatorModalOpen(true)}
            className="shimmer-sheen inline-flex items-center justify-center gap-1 px-3 py-1 rounded-lg bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold text-xs transition-colors shadow-xs shrink-0 min-w-fit whitespace-nowrap"
            title="Cadastrar novos operadores da equipe"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
            <span className="shrink-0 whitespace-nowrap">Cadastrar operadores</span>
          </button>
        )}
      </div>

      {/* ABAS COM ÍCONES E ROLAGEM HORIZONTAL PRÓPRIA (SEM ESTOURAR A PÁGINA) */}
      <div className="border-b border-white/10 pb-1">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth py-1">
          {COMMERCIAL_AREAS.map((area) => {
            const Icon = area.icon
            const isActive = activeArea === area.id
            return (
              <button
                key={area.id}
                type="button"
                onClick={() => setActiveArea(area.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold shrink-0 transition-all cursor-pointer min-h-[40px] ${
                  isActive
                    ? 'bg-[#161922] text-[#D4AF37] border border-white/10 shadow-xs'
                    : 'text-[#94A3B8] hover:bg-[#161922]/60 hover:text-[#F8FAFC] border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive ? 'text-[#D4AF37]' : 'text-[#94A3B8]'
                  }`}
                />
                <span className="whitespace-nowrap">{area.label}</span>

                {area.badgeText && (
                  <span
                    className={`hidden lg:inline-block text-[9px] font-bold px-1.5 py-0.2 rounded uppercase tracking-wider ${
                      isActive
                        ? 'bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30'
                        : 'bg-[#1B1F2A] text-[#94A3B8] border border-white/10'
                    }`}
                  >
                    {area.badgeText}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* CONTEÚDO DA ABA ATIVA */}
      <div className="animate-fade-in">
        {activeArea === 'atendimentos' && (
          <AtendimentosArea
            currentUser={currentUser}
            isGestor={isGestor}
            onOpenWhatsAppChannel={handleOpenWhatsAppChannel}
          />
        )}

        {activeArea === 'sdr' && (
          <SdrArea
            currentUser={currentUser}
            allUsers={allUsers}
            isGestor={isGestor}
            onConvertToDeal={() => setActiveArea('vendas')}
          />
        )}

        {activeArea === 'leads' && (
          <LeadsArea
            currentUser={currentUser}
            allUsers={allUsers}
            isGestor={isGestor}
            onConvertToDeal={() => setActiveArea('vendas')}
          />
        )}

        {activeArea === 'vendas' && (
          <VendasArea currentUser={currentUser} allUsers={allUsers} isGestor={isGestor} />
        )}

        {activeArea === 'clientes' && (
          <ClientsArea currentUser={currentUser} allUsers={allUsers} isGestor={isGestor} />
        )}

        {activeArea === 'canais' && (
          <CanaisArea
            numbers={numbers}
            assignments={assignments}
            selectedNumberId={selectedNumberId}
            setSelectedNumberId={setSelectedNumberId}
            currentView={currentView}
            setCurrentView={setCurrentView}
            currentUser={currentUser}
            allUsers={allUsers}
            isGestor={isGestor}
            onReload={loadData}
            initialContactNumber={initialContactNumber}
          />
        )}
      </div>

      {/* Modal de Gestão de Operadores para abertura pelo botão Cadastrar operadores */}
      <OperatorManagementModal
        isOpen={operatorModalOpen}
        onClose={() => setOperatorModalOpen(false)}
      />
    </div>
  )
}
