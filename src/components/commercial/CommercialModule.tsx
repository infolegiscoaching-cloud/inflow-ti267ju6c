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
  ChevronRight,
  Layers,
  ArrowRight,
  Compass,
  Building2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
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
import type {
  WhatsAppNumberRecord,
  WhatsAppAssignmentRecord,
  LeadRecord,
  SdrProspectionRecord,
} from '@/types'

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
    label: 'Base da Infolegis',
    icon: Sparkles,
    badgeText: 'Agente IA',
    description: 'Conhecimento treinado da Infolegis, serviços, cursos e script de vendas',
  },
]

export const CommercialModule: React.FC = () => {
  const { currentUser, allUsers } = useAuth()
  const { toast } = useToast()

  const [activeArea, setActiveArea] = useState<CommercialSubArea>('atendimentos')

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

  return (
    <div className="space-y-6">
      {/* Top Banner Operação Comercial */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 text-white p-5 sm:p-6 shadow-md">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold backdrop-blur-xs">
              <Briefcase className="w-3.5 h-3.5" />
              Operação Comercial & Atendimento
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              Central Comercial Integrada
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed">
              Gestão completa de <strong>Atendimentos</strong> omnichannel, captação de{' '}
              <strong>Leads</strong>, pipeline de <strong>Vendas</strong> e gestão oficial de{' '}
              <strong>Canais</strong> (WhatsApp dos setores, Instagram e telefone).
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto shrink-0 flex-wrap">
            <div className="px-3 py-1.5 rounded-xl bg-white/10 backdrop-blur-xs text-xs font-medium border border-white/20 text-white flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>3 Setores Oficiais Conectados</span>
            </div>
          </div>
        </div>
      </div>

      {/* Navegação Extensível por Áreas da Operação Comercial */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200/90 shadow-2xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2">
          {COMMERCIAL_AREAS.map((area) => {
            const Icon = area.icon
            const isActive = activeArea === area.id
            return (
              <button
                key={area.id}
                type="button"
                onClick={() => setActiveArea(area.id)}
                className={`p-3 rounded-xl text-left transition-all flex flex-col gap-1.5 ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-sm ring-1 ring-slate-800'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-transparent'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      isActive
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white text-slate-700 border border-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  {area.badgeText && (
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md ${
                        isActive
                          ? 'bg-emerald-500/30 text-emerald-300 border border-emerald-400/30'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      {area.badgeText}
                    </span>
                  )}
                </div>

                <div>
                  <span className="block text-sm font-bold leading-tight">{area.label}</span>
                  <span
                    className={`text-[11px] line-clamp-1 ${
                      isActive ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {area.description}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* ÁREA ATIVA */}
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
  )
}
