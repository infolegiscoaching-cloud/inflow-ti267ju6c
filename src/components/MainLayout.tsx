import React, { useState, useEffect, useRef } from 'react'
import {
  KanbanSquare,
  CalendarDays,
  CheckSquare2,
  BarChart3,
  PhoneCall,
  MessageSquare,
  Headphones,
  ShieldCheck,
  FileText,
  BookOpen,
  Youtube,
  Layers,
  LogOut,
  Camera,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Search,
  Bell,
  Building2,
  Sparkles,
  Calendar,
  Plus,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { OperatorManagementModal } from '@/components/OperatorManagementModal'
import { Badge } from '@/components/ui/badge'
import { UserAvatar } from '@/components/UserAvatar'
import { UserProfileModal } from '@/components/UserProfileModal'
import { FloatingAIAssistant } from '@/components/chat/FloatingAIAssistant'
import { ChatNotificationStack } from '@/components/chat/ChatNotificationPopup'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

export type ActiveTabType =
  | 'tasks'
  | 'agenda'
  | 'checklists'
  | 'productivity'
  | 'commercial'
  | 'whatsapp'
  | 'agent'
  | 'chat'
  | 'sector_rules'
  | 'reports'
  | 'knowledge_base'
  | 'youtube'

interface LayoutProps {
  children: React.ReactNode
  activeTab: ActiveTabType
  setActiveTab: (tab: ActiveTabType) => void
}

interface NavItemConfig {
  id: ActiveTabType
  label: string
  sublabel?: string
  icon: React.ComponentType<{ className?: string }>
  badge?: string
  gestorOnly?: boolean
}

interface NavGroupConfig {
  title: string
  items: NavItemConfig[]
}

export const MainLayout: React.FC<LayoutProps> = ({ children, activeTab, setActiveTab }) => {
  const {
    currentUser,
    totalUnreadCount,
    logout,
    chatNotifications,
    dismissChatNotification,
    openChatConversation,
  } = useAuth()

  const [operatorsModalOpen, setOperatorsModalOpen] = useState<boolean>(false)
  const [profileModalOpen, setProfileModalOpen] = useState<boolean>(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('inflow_sidebar_collapsed') === 'true'
    } catch {
      return false
    }
  })
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false)
  const mobileToggleBtnRef = useRef<HTMLButtonElement | null>(null)
  const [globalSearch, setGlobalSearch] = useState('')

  const { getUserSectors } = useAuth()
  const isGestor = currentUser?.role === 'gestor'
  const userName = currentUser?.name || 'Operador Inflow'
  const userSectorsList = getUserSectors(currentUser)
  const userSector =
    userSectorsList.length > 0 ? userSectorsList.join(', ') : currentUser?.sector || 'Geral'
  const userRole = (currentUser?.role as 'gestor' | 'colaborador') || 'colaborador'

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem('inflow_sidebar_collapsed', String(next))
      } catch {
        // no-op
      }
      return next
    })
  }

  // Grupos organizados conforme a especificação do usuário
  const navigationGroups: NavGroupConfig[] = [
    {
      title: 'PRODUTIVIDADE',
      items: [
        {
          id: 'tasks',
          label: 'Tarefas e Checklists',
          sublabel: 'Kanban, Cartões & Disponíveis',
          icon: KanbanSquare,
        },
        {
          id: 'agenda',
          label: 'Agenda de Compromissos',
          sublabel: 'Prazos e Urgência',
          icon: CalendarDays,
        },
        {
          id: 'checklists',
          label: 'Checklists Mensais',
          sublabel: 'Fiscal, Contábil e RH',
          icon: CheckSquare2,
        },
        {
          id: 'productivity',
          label: 'Dashboard de Produtividade',
          sublabel: 'Métricas da Equipe',
          icon: BarChart3,
        },
      ],
    },
    {
      title: 'COMUNICAÇÃO',
      items: [
        {
          id: 'commercial',
          label: 'Comercial',
          sublabel: 'Atendimentos, leads e vendas',
          icon: PhoneCall,
        },
        {
          id: 'chat',
          label: 'Chat Interno',
          sublabel: 'Canais & Mensagens Diretas',
          icon: MessageSquare,
        },
        {
          id: 'agent',
          label: 'Secretária Infolegis',
          sublabel: 'Íris • Atendente Virtual',
          icon: Headphones,
        },
      ],
    },
    {
      title: 'GESTÃO',
      items: [
        {
          id: 'sector_rules',
          label: 'Regras de Setor',
          sublabel: 'Departamentos & Membros',
          icon: ShieldCheck,
          badge: 'Gestor',
          gestorOnly: true,
        },
        {
          id: 'reports',
          label: 'Relatórios',
          sublabel: 'Desempenho & Análise',
          icon: FileText,
          badge: 'Gestor',
          gestorOnly: true,
        },
      ],
    },
    {
      title: 'CONHECIMENTO',
      items: [
        {
          id: 'knowledge_base',
          label: 'Base de Conhecimento',
          sublabel: 'Íris & Secretária Infolegis',
          icon: BookOpen,
          badge: 'Gestor',
          gestorOnly: true,
        },
        {
          id: 'youtube',
          label: 'YouTube',
          sublabel: 'Extração & Legendas',
          icon: Youtube,
        },
      ],
    },
  ]

  // Breadcrumb dinâmico conforme a aba ativa
  const getBreadcrumbTitle = () => {
    switch (activeTab) {
      case 'tasks':
        return 'Tarefas e Checklists'
      case 'agenda':
        return 'Agenda de Compromissos'
      case 'checklists':
        return 'Checklists Mensais'
      case 'productivity':
        return 'Dashboard de Produtividade'
      case 'commercial':
      case 'whatsapp':
        return 'Comercial'
      case 'chat':
        return 'Chat Interno'
      case 'agent':
        return 'Secretária Infolegis'
      case 'sector_rules':
        return 'Regras de Setor'
      case 'reports':
        return 'Relatórios de Gestão'
      case 'knowledge_base':
        return 'Base de Conhecimento'
      case 'youtube':
        return 'YouTube'
      default:
        return 'Inflow'
    }
  }

  // Período atual formatado (ex: "Outubro de 2026")
  const currentPeriodLabel = new Date().toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  })
  const formattedPeriod = currentPeriodLabel.charAt(0).toUpperCase() + currentPeriodLabel.slice(1)

  // Fechar gaveta no mobile ao pressionar Escape e devolver foco
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileDrawerOpen) {
        setMobileDrawerOpen(false)
        mobileToggleBtnRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileDrawerOpen])

  const handleSelectTab = (tab: ActiveTabType) => {
    setActiveTab(tab)
    if (mobileDrawerOpen) {
      setMobileDrawerOpen(false)
      mobileToggleBtnRef.current?.focus()
    }
  }

  return (
    <TooltipProvider delayDuration={150}>
      <div
        className={`flex bg-[#0B0C11] text-[#F8FAFC] font-sans selection:bg-[#D4AF37]/20 selection:text-[#D4AF37] ${
          activeTab === 'chat' ? 'h-[100dvh] max-h-[100dvh] overflow-hidden' : 'min-h-screen'
        }`}
      >
        {/* DESKTOP SIDEBAR - SAFI Infolegis Pattern */}
        <aside
          aria-label="Menu lateral de navegação"
          className={`hidden md:flex flex-col bg-[#0B0C11] text-[#F3F4F6] border-r border-[#222736] shrink-0 sticky top-0 h-screen z-30 transition-[width] duration-200 ease-in-out ${
            sidebarCollapsed ? 'w-[72px]' : 'w-[250px]'
          }`}
        >
          {/* Brand Header */}
          <div className="h-16 px-4 flex items-center justify-between border-b border-[#222736]/80 shrink-0">
            <div className="flex items-center gap-3 overflow-hidden min-w-0">
              {/* Símbolo do Inflow com o dourado oficial #D4AF37 mantido */}
              <div
                className="w-9 h-9 rounded-lg bg-[#161922] border border-[#222736] flex items-center justify-center text-[#D4AF37] shrink-0 shadow-xs transition-colors hover:border-[#D4AF37]/40"
                title="Inflow"
              >
                <Layers className="w-5 h-5 text-[#D4AF37]" />
              </div>

              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1 animate-fade-in">
                  <div className="flex items-center gap-1.5 leading-tight">
                    <span className="text-lg font-black tracking-tight inflow-brand-shimmer">
                      Inflow
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Botão de colapsar / expandir acessível */}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
              aria-expanded={!sidebarCollapsed}
              className="p-1.5 rounded-md text-[#A7ADBA] hover:text-[#D4AF37] hover:bg-[#151821] transition-colors cursor-pointer shrink-0"
              title={sidebarCollapsed ? 'Expandir menu (Ctrl+B)' : 'Recolher menu'}
            >
              {sidebarCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Navigation Groups */}
          <div className="flex-1 px-2.5 py-4 space-y-5 overflow-y-auto custom-scrollbar">
            {navigationGroups.map((group) => {
              const visibleItems = group.items.filter((item) => !item.gestorOnly || isGestor)
              if (visibleItems.length === 0) return null

              return (
                <div key={group.title} className="space-y-1">
                  {!sidebarCollapsed ? (
                    <div className="px-3 pt-2 pb-1 flex items-center gap-2 select-none group/header">
                      <span className="w-1 h-3 rounded-full bg-[#D4AF37]/80 shrink-0 shadow-xs shadow-[#D4AF37]/30" />
                      <span className="text-[10px] font-extrabold tracking-wider text-[#F8FAFC]/90 uppercase">
                        {group.title}
                      </span>
                      <span className="flex-1 h-px bg-gradient-to-r from-[#D4AF37]/30 via-white/10 to-transparent ml-1" />
                    </div>
                  ) : (
                    <div className="h-2 border-t border-[#222736]/40 mx-2 my-1" />
                  )}

                  {visibleItems.map((item) => {
                    const Icon = item.icon
                    const isTabActive =
                      activeTab === item.id ||
                      (item.id === 'commercial' && activeTab === 'whatsapp')
                    const isChat = item.id === 'chat'

                    const navButton = (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectTab(item.id)}
                        aria-current={isTabActive ? 'page' : undefined}
                        className={`w-full group relative flex items-center rounded-lg text-xs font-medium transition-all duration-150 text-left cursor-pointer min-h-[40px] ${
                          sidebarCollapsed ? 'justify-center p-2' : 'gap-3 px-3 py-2'
                        } ${
                          isTabActive
                            ? 'bg-[#D4AF37]/10 text-[#D4AF37] font-semibold border-l-2 border-[#D4AF37]'
                            : 'text-[#A7ADBA] hover:bg-[#151821] hover:text-[#F3F4F6] border-l-2 border-transparent'
                        }`}
                      >
                        {/* Ícone */}
                        <div className="relative shrink-0 flex items-center justify-center">
                          <Icon
                            className={`w-4 h-4 transition-colors ${
                              isTabActive
                                ? 'text-[#D4AF37]'
                                : 'text-[#A7ADBA] group-hover:text-[#F3F4F6]'
                            }`}
                          />
                          {isChat && totalUnreadCount > 0 && (
                            <span className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-[#EF4444] animate-pulse" />
                          )}
                        </div>

                        {/* Rótulo completo quando expandido */}
                        {!sidebarCollapsed && (
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate leading-tight">{item.label}</span>
                              {item.badge && (
                                <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded bg-[#1B1F2A] text-[#A7ADBA] border border-[#222736]">
                                  {item.badge}
                                </span>
                              )}
                              {isChat && totalUnreadCount > 0 && (
                                <span className="text-[10px] font-bold px-1.5 py-0.2 bg-[#EF4444] text-white rounded-full">
                                  {totalUnreadCount}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </button>
                    )

                    if (sidebarCollapsed) {
                      return (
                        <Tooltip key={item.id}>
                          <TooltipTrigger asChild>{navButton}</TooltipTrigger>
                          <TooltipContent
                            side="right"
                            className="bg-[#1B1F2A] text-[#F3F4F6] border border-[#222736] text-xs font-semibold px-2.5 py-1.5 shadow-xl"
                          >
                            <p>{item.label}</p>
                            {item.sublabel && (
                              <p className="text-[10px] font-normal text-[#A7ADBA]">
                                {item.sublabel}
                              </p>
                            )}
                          </TooltipContent>
                        </Tooltip>
                      )
                    }

                    return navButton
                  })}
                </div>
              )
            })}
          </div>

          {/* User Account & Exit Footer - Área inferior independente */}
          <div className="p-3 border-t border-[#222736]/80 bg-[#151821]/60 shrink-0">
            {sidebarCollapsed ? (
              <div className="flex flex-col items-center gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setProfileModalOpen(true)}
                      className="relative rounded-full focus:outline-hidden"
                      aria-label="Perfil do usuário"
                    >
                      <UserAvatar
                        user={currentUser}
                        name={userName}
                        className="w-8 h-8 ring-1 ring-[#222736] hover:ring-[#D4AF37]/50 transition-all cursor-pointer"
                        fallbackClassName="text-[10px] font-bold"
                      />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent
                    side="right"
                    className="bg-[#1B1F2A] text-[#F3F4F6] border border-[#222736] text-xs"
                  >
                    <p className="font-semibold">{userName}</p>
                    <p className="text-[10px] text-[#A7ADBA]">
                      {userRole} • {userSector}
                    </p>
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={logout}
                      aria-label="Sair do sistema"
                      className="p-1.5 rounded-md text-[#A7ADBA] hover:text-[#EF4444] hover:bg-[#1B1F2A] transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent
                    side="right"
                    className="bg-[#1B1F2A] text-[#EF4444] border border-[#222736] text-xs"
                  >
                    Sair do Inflow
                  </TooltipContent>
                </Tooltip>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(true)}
                  className="relative group focus:outline-hidden shrink-0"
                  title="Alterar foto / perfil"
                  aria-label="Alterar foto de perfil"
                >
                  <UserAvatar
                    user={currentUser}
                    name={userName}
                    className="w-8 h-8 ring-1 ring-[#222736] group-hover:ring-[#D4AF37]/50 transition-all cursor-pointer"
                    fallbackClassName="text-xs font-bold"
                  />
                  <span className="absolute inset-0 bg-black/60 rounded-full opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                    <Camera className="w-3 h-3 text-[#D4AF37]" />
                  </span>
                </button>

                <div
                  className="flex-1 min-w-0 cursor-pointer"
                  onClick={() => setProfileModalOpen(true)}
                >
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-xs font-bold text-[#F3F4F6] truncate hover:text-[#D4AF37] transition-colors">
                      {userName}
                    </h4>
                    <span className="text-[9px] px-1 py-0.2 rounded uppercase font-bold bg-[#1B1F2A] text-[#D4AF37] border border-[#222736] shrink-0">
                      {userRole}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                    <Building2 className="w-3 h-3 text-[#A7ADBA]/60 shrink-0" />
                    {userSectorsList.length > 0 ? (
                      userSectorsList.map((sec) => (
                        <span
                          key={sec}
                          className="text-[10px] px-1 py-0.2 rounded bg-[#0B0C11] text-[#A7ADBA] border border-[#222736]"
                        >
                          {sec}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-[#A7ADBA]">{userSector}</span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={logout}
                  aria-label="Sair do sistema"
                  title="Sair do sistema"
                  className="p-1.5 rounded-md text-[#A7ADBA] hover:text-[#EF4444] hover:bg-[#1B1F2A] transition-colors shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* MOBILE DRAWER (Gaveta de Navegação Completa) */}
        {mobileDrawerOpen && (
          <div
            className="md:hidden fixed inset-0 z-50 flex"
            role="dialog"
            aria-modal="true"
            aria-label="Gaveta de navegação móvel"
          >
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-black/80 backdrop-blur-xs transition-opacity animate-fade-in"
              onClick={() => {
                setMobileDrawerOpen(false)
                mobileToggleBtnRef.current?.focus()
              }}
              aria-hidden="true"
            />

            {/* Gaveta */}
            <div className="relative w-72 max-w-[85vw] bg-[#0B0C11] text-[#F3F4F6] border-r border-[#222736] flex flex-col h-full z-10 shadow-2xl animate-fade-in">
              <div className="h-14 px-4 flex items-center justify-between border-b border-[#222736]">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#151821] border border-[#222736] flex items-center justify-center text-[#D4AF37]">
                    <Layers className="w-4 h-4 text-[#D4AF37]" />
                  </div>
                  <div className="flex items-center">
                    <span className="font-black text-base inflow-brand-shimmer block leading-tight">
                      Inflow
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false)
                    mobileToggleBtnRef.current?.focus()
                  }}
                  aria-label="Fechar menu"
                  className="p-2 rounded-md text-[#A7ADBA] hover:text-[#F3F4F6] hover:bg-[#151821]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 px-3 py-4 space-y-4 overflow-y-auto custom-scrollbar">
                {navigationGroups.map((group) => {
                  const visibleItems = group.items.filter((item) => !item.gestorOnly || isGestor)
                  if (visibleItems.length === 0) return null

                  return (
                    <div key={group.title} className="space-y-1">
                      <div className="px-3 pt-2 pb-1 flex items-center gap-2 select-none">
                        <span className="w-1 h-3 rounded-full bg-[#D4AF37]/80 shrink-0 shadow-xs shadow-[#D4AF37]/30" />
                        <span className="text-[10px] font-extrabold tracking-wider text-[#F8FAFC]/90 uppercase">
                          {group.title}
                        </span>
                        <span className="flex-1 h-px bg-gradient-to-r from-[#D4AF37]/30 via-white/10 to-transparent ml-1" />
                      </div>
                      {visibleItems.map((item) => {
                        const Icon = item.icon
                        const isTabActive =
                          activeTab === item.id ||
                          (item.id === 'commercial' && activeTab === 'whatsapp')
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectTab(item.id)}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-left min-h-[44px] ${
                              isTabActive
                                ? 'bg-[#D4AF37]/10 text-[#D4AF37] font-semibold border-l-2 border-[#D4AF37]'
                                : 'text-[#A7ADBA] hover:bg-[#151821] hover:text-[#F3F4F6]'
                            }`}
                          >
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isTabActive ? 'text-[#D4AF37]' : 'text-[#A7ADBA]'
                              }`}
                            />
                            <div className="flex-1 min-w-0">
                              <span className="block leading-tight truncate">{item.label}</span>
                              {item.sublabel && (
                                <span className="text-[10px] text-[#A7ADBA]/70 truncate block">
                                  {item.sublabel}
                                </span>
                              )}
                            </div>
                            {item.badge && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded uppercase font-bold bg-[#1B1F2A] text-[#A7ADBA] border border-[#222736]">
                                {item.badge}
                              </span>
                            )}
                            {item.id === 'chat' && totalUnreadCount > 0 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.2 bg-[#EF4444] text-white rounded-full shrink-0">
                                {totalUnreadCount}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )
                })}
              </div>

              {/* Footer da gaveta */}
              <div className="p-3 border-t border-[#222736] bg-[#151821]/80">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <UserAvatar
                      user={currentUser}
                      name={userName}
                      className="w-8 h-8 ring-1 ring-[#222736]"
                      fallbackClassName="text-xs font-bold"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#F3F4F6] truncate">{userName}</p>
                      <p className="text-[10px] text-[#A7ADBA] truncate">
                        {userRole} • {userSector}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={logout}
                    className="p-2 rounded-md text-[#A7ADBA] hover:text-[#EF4444]"
                    title="Sair"
                    aria-label="Sair"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MAIN WRAPPER */}
        <div
          className={`flex-1 flex flex-col min-w-0 ${
            activeTab === 'chat' ? 'h-full max-h-full overflow-hidden' : ''
          }`}
        >
          {/* TOPBAR COMPACTO - SAFI Infolegis Pattern */}
          <header className="sticky top-0 z-20 bg-[#0B0C11]/95 backdrop-blur-md text-[#F3F4F6] border-b border-[#222736] shrink-0">
            <div className="px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3">
              {/* Esquerda: Gaveta Mobile + Breadcrumb tipo "Infolegis / Comercial" */}
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                  ref={mobileToggleBtnRef}
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  aria-label="Abrir menu de navegação"
                  aria-expanded={mobileDrawerOpen}
                  className="md:hidden p-2 rounded-md text-[#A7ADBA] hover:text-[#F3F4F6] hover:bg-[#151821] transition-colors"
                >
                  <Menu className="w-5 h-5" />
                </button>

                {/* Breadcrumb oficial: "Infolegis / [Módulo]" */}
                <nav
                  aria-label="Trilha de navegação"
                  className="flex items-center gap-1.5 text-xs font-medium"
                >
                  <span className="text-[#A7ADBA] hover:text-[#F3F4F6] transition-colors">
                    Infolegis
                  </span>
                  <span className="text-[#222736]">/</span>
                  <span className="text-[#F3F4F6] font-semibold truncate">
                    {getBreadcrumbTitle()}
                  </span>
                </nav>
              </div>

              {/* Centro: Busca existente discreta */}
              <div className="hidden lg:flex items-center flex-1 max-w-xs mx-4">
                <div className="relative w-full">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#A7ADBA]" />
                  <input
                    type="text"
                    value={globalSearch}
                    onChange={(e) => setGlobalSearch(e.target.value)}
                    placeholder="Buscar no Inflow..."
                    aria-label="Buscar no Inflow"
                    className="w-full h-8 pl-8 pr-3 rounded-lg bg-[#151821] border border-[#222736] text-xs text-[#F3F4F6] placeholder:text-[#A7ADBA]/60 focus:border-[#D4AF37]/50 transition-colors"
                  />
                </div>
              </div>

              {/* Controles contextuais compactos do Comercial (Período + Cadastrar operadores) */}
              {(activeTab === 'commercial' || activeTab === 'whatsapp') && (
                <div className="hidden sm:flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#151821] border border-[#222736] text-[11px] text-[#A7ADBA]">
                    <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span className="font-medium text-[#F3F4F6]">{formattedPeriod}</span>
                  </div>

                  {isGestor && (
                    <button
                      type="button"
                      onClick={() => setOperatorsModalOpen(true)}
                      className="shimmer-sheen inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-lg bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-bold text-xs transition-colors shadow-xs active:translate-y-0.5 cursor-pointer h-7.5 shrink-0 min-w-fit whitespace-nowrap"
                      title="Cadastrar novos operadores da equipe"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                      <span className="shrink-0 whitespace-nowrap">Cadastrar operadores</span>
                    </button>
                  )}
                </div>
              )}

              {/* Direita: Notificações, Perfil e Sair */}
              <div className="flex items-center gap-2 shrink-0">
                {/* Notificações de chat / alertas */}
                <button
                  type="button"
                  onClick={() => handleSelectTab('chat')}
                  aria-label="Notificações de mensagens"
                  className="relative p-2 rounded-md text-[#A7ADBA] hover:text-[#D4AF37] hover:bg-[#151821] transition-colors"
                  title="Chat e Notificações"
                >
                  <Bell className="w-4 h-4" />
                  {totalUnreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#EF4444]" />
                  )}
                </button>

                {/* Usuário logado com badge de perfil */}
                {currentUser && (
                  <button
                    type="button"
                    onClick={() => setProfileModalOpen(true)}
                    aria-label="Gerenciar perfil de usuário"
                    className="flex items-center gap-2 px-2 py-1 rounded-lg bg-[#151821] hover:bg-[#1B1F2A] border border-[#222736] hover:border-[#D4AF37]/40 transition-colors text-left"
                    title="Clique para ver seu perfil"
                  >
                    <UserAvatar
                      user={currentUser}
                      name={userName}
                      className="w-6 h-6 ring-1 ring-[#222736]"
                      fallbackClassName="text-[10px] font-bold"
                    />
                    <span className="hidden sm:inline-block text-xs font-semibold text-[#F3F4F6] max-w-[120px] truncate">
                      {userName}
                    </span>
                    <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded bg-[#1B1F2A] text-[#D4AF37] border border-[#222736]">
                      {userRole}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </header>

          {/* MAIN CONTENT VIEW */}
          <main
            className={`flex-1 w-full bg-[#0B0C11] text-[#F3F4F6] animate-fade-in ${
              activeTab === 'chat'
                ? 'p-2 sm:p-3 lg:p-4 max-w-none h-full overflow-hidden flex flex-col'
                : activeTab === 'commercial' || activeTab === 'whatsapp'
                  ? 'p-3 sm:p-5 lg:p-6 max-w-[1600px] mx-auto w-full'
                  : activeTab === 'agent'
                    ? 'p-3 sm:p-5 lg:p-6 max-w-none'
                    : 'p-3.5 sm:p-6 lg:p-8 max-w-7xl mx-auto'
            }`}
          >
            {children}
          </main>

          {/* Floating AI Assistant (quando não estiver na aba Secretária) */}
          {activeTab !== 'agent' && (
            <FloatingAIAssistant onOpenFullModule={() => handleSelectTab('agent')} />
          )}

          {/* Popup de Mensagens de Chat */}
          <ChatNotificationStack
            notifications={chatNotifications}
            onDismiss={dismissChatNotification}
            onOpen={openChatConversation}
          />

          {/* Modal de Gestão de Operadores */}
          <OperatorManagementModal
            isOpen={operatorsModalOpen}
            onClose={() => setOperatorsModalOpen(false)}
          />

          {/* Modal de Perfil */}
          <UserProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
        </div>
      </div>
    </TooltipProvider>
  )
}
