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
import { useToast } from '@/hooks/use-toast'
import { whatsappService } from '@/services/dataService'
import { AtendimentosArea } from './AtendimentosArea'
import { LeadsArea } from './LeadsArea'
import { VendasArea } from './VendasArea'
import { ClientsArea } from './ClientsArea'
import { CanaisArea } from './CanaisArea'
import { SdrArea } from './SdrArea'
import { KnowledgeBaseArea } from './KnowledgeBaseArea'
import { OperatorManagementModal } from '@/components/OperatorManagementModal'
import type { WhatsAppNumberRecord, WhatsAppAssignmentRecord } from '@/types'

export type CommercialSubArea =
  | 'atendimentos'
  | 'sdr'
  | 'leads'
  | 'vendas'
  | 'clientes'
  | 'canais'
  | 'conhecimento'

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
  {
    id: 'conhecimento',
    label: 'Base de Conhecimento',
    icon: Sparkles,
    badgeText: 'Agente IA',
    description: 'Conhecimento treinado da Infolegis, serviços, cursos e script de vendas',
  },
]

export const CommercialModule: React.FC = () => {
  const { currentUser, allUsers } = useAuth()
  const { toast } = useToast()

  const [activeArea, setActiveArea] = useState<CommercialSubArea>('atendimentos')
  const [operatorModalOpen, setOperatorModalOpen] = useState(false)

  // Estado do WhatsApp mantido com integridade total
  const [numbers, setNumbers] = useState<WhatsAppNumberRecord[]>([])
  const [assignments, setAssignments] = useState<WhatsAppAssignmentRecord[]>([])
  const [selectedNumberId, setSelectedNumberId] = useState<string>('')
  const [currentView, setCurrentView] = useState<'cards' | 'chat'>('cards')
  const [loading, setLoading] = useState(true)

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

      if (!selectedNumberId && allNums.length > 0) {
        const mySectorNumber = allNums.find(
          (n) => n.sector.toLowerCase() === userSector.toLowerCase(),
        )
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
  }, [])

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

  // Período atual formatado (ex: "Outubro 2026" ou mês/ano corrente)
  const currentPeriodLabel = new Date().toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  })
  const formattedPeriod = currentPeriodLabel.charAt(0).toUpperCase() + currentPeriodLabel.slice(1)

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* CABEÇALHO DA PÁGINA COMERCIAL (Conforme a imagem de referência do Inflow) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-1">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-[#F8FAFC] tracking-tight leading-tight">
            Comercial
          </h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
            Atendimentos, leads, vendas e canais
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Indicador de período */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#161922] border border-white/10 text-xs text-[#94A3B8]">
            <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="font-medium text-[#F8FAFC]">{formattedPeriod}</span>
          </div>

          {/* Botão Principal: Cadastrar operadores em dourado (#D4AF37) com texto escuro (#0B0C11) */}
          {isGestor && (
            <button
              type="button"
              onClick={() => setOperatorModalOpen(true)}
              className="shimmer-sheen inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold text-xs transition-colors shadow-xs active:translate-y-0.5 cursor-pointer min-h-[36px]"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Cadastrar operadores</span>
            </button>
          )}
        </div>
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

        {activeArea === 'conhecimento' && <KnowledgeBaseArea isGestor={isGestor} />}
      </div>

      {/* Modal de Gestão de Operadores para abertura pelo botão Cadastrar operadores */}
      <OperatorManagementModal
        isOpen={operatorModalOpen}
        onClose={() => setOperatorModalOpen(false)}
      />
    </div>
  )
}
