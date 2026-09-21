import React, { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  KanbanSquare,
  CalendarDays,
  CheckSquare2,
  BarChart3,
  MessageSquare,
  Shield,
  ShieldCheck,
  Layers,
  Building2,
  Users,
  Sparkles,
  Headphones,
  ChevronRight,
  Info,
  LogOut,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { OperatorManagementModal } from '@/components/OperatorManagementModal'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { getAvatarUrl, getInitials, getSectorColor } from '@/lib/formatters'
import { FloatingAIAssistant } from '@/components/chat/FloatingAIAssistant'

export type ActiveTabType =
  | 'tasks'
  | 'agenda'
  | 'checklists'
  | 'productivity'
  | 'chat'
  | 'agent'
  | 'sector_rules'
  | 'kanban'
  | 'dashboard'
  | 'setores'

interface LayoutProps {
  children: React.ReactNode
  activeTab: ActiveTabType
  setActiveTab: (tab: ActiveTabType) => void
}

export const MainLayout: React.FC<LayoutProps> = ({ children, activeTab, setActiveTab }) => {
  const { currentUser, activePersona, totalUnreadCount, logout } = useAuth()
  const [showVisibilityExplainer, setShowVisibilityExplainer] = useState<boolean>(false)
  const [operatorsModalOpen, setOperatorsModalOpen] = useState<boolean>(false)

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Dark Sidebar (Desktop & Tablet) */}
      <aside className="hidden md:flex flex-col w-64 lg:w-72 bg-slate-950 text-slate-100 border-r border-slate-800 shrink-0 sticky top-0 h-screen z-20">
        {/* Brand Header */}
        <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-800/80">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-400 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20">
            <Layers className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xl font-black tracking-tight text-white">Inflow</span>
            </div>
            <p className="text-[11px] text-slate-400">Sistema de Gestão & Produtividade</p>
          </div>
        </div>

        {/* Navigation Modules */}
        <div className="flex-1 px-4 py-6 space-y-6 overflow-y-auto">
          <div className="space-y-1">
            <span className="px-3 text-[10px] font-bold text-slate-400 tracking-wider uppercase">
              Módulos do Sistema
            </span>

            {/* Módulo 1: Quadro de Tarefas */}
            <button
              onClick={() => setActiveTab('tasks')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                activeTab === 'tasks' || activeTab === 'kanban'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <KanbanSquare
                className={`w-4 h-4 ${activeTab === 'tasks' || activeTab === 'kanban' ? 'text-white' : 'text-indigo-400'}`}
              />
              <div className="flex-1">
                <span className="block leading-tight font-semibold">Quadro de Tarefas</span>
                <span
                  className={`text-[11px] ${activeTab === 'tasks' || activeTab === 'kanban' ? 'text-indigo-100' : 'text-slate-400'}`}
                >
                  Kanban A Fazer / Em And. / Conc.
                </span>
              </div>
              {(activeTab === 'tasks' || activeTab === 'kanban') && (
                <ChevronRight className="w-4 h-4 text-white" />
              )}
            </button>

            {/* Módulo 2: Agenda de Compromissos */}
            <button
              onClick={() => setActiveTab('agenda')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                activeTab === 'agenda'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <CalendarDays
                className={`w-4 h-4 ${activeTab === 'agenda' ? 'text-white' : 'text-sky-400'}`}
              />
              <div className="flex-1">
                <span className="block leading-tight font-semibold">Agenda de Compromissos</span>
                <span
                  className={`text-[11px] ${activeTab === 'agenda' ? 'text-indigo-100' : 'text-slate-400'}`}
                >
                  Classificação por Urgência
                </span>
              </div>
              {activeTab === 'agenda' && <ChevronRight className="w-4 h-4 text-white" />}
            </button>

            {/* Módulo 3: Checklists de Rotinas Mensais */}
            <button
              onClick={() => setActiveTab('checklists')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                activeTab === 'checklists'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <CheckSquare2
                className={`w-4 h-4 ${activeTab === 'checklists' ? 'text-white' : 'text-emerald-400'}`}
              />
              <div className="flex-1">
                <span className="block leading-tight font-semibold">Checklists Mensais</span>
                <span
                  className={`text-[11px] ${activeTab === 'checklists' ? 'text-indigo-100' : 'text-slate-400'}`}
                >
                  Rotinas Fiscal, Contábil e RH
                </span>
              </div>
              {activeTab === 'checklists' && <ChevronRight className="w-4 h-4 text-white" />}
            </button>

            {/* Módulo 4: Dashboard de Produtividade */}
            <button
              onClick={() => setActiveTab('productivity')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                activeTab === 'productivity' || activeTab === 'dashboard'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <BarChart3
                className={`w-4 h-4 ${activeTab === 'productivity' || activeTab === 'dashboard' ? 'text-white' : 'text-amber-400'}`}
              />
              <div className="flex-1">
                <span className="block leading-tight font-semibold">
                  Dashboard de Produtividade
                </span>
                <span
                  className={`text-[11px] ${activeTab === 'productivity' || activeTab === 'dashboard' ? 'text-indigo-100' : 'text-slate-400'}`}
                >
                  Métricas & Gráficos da Equipe
                </span>
              </div>
              {(activeTab === 'productivity' || activeTab === 'dashboard') && (
                <ChevronRight className="w-4 h-4 text-white" />
              )}
            </button>

            {/* Módulo 5: Chat Interno */}
            <button
              onClick={() => setActiveTab('chat')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                activeTab === 'chat'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <div className="relative">
                <MessageSquare
                  className={`w-4 h-4 ${activeTab === 'chat' ? 'text-white' : 'text-violet-400'}`}
                />
                {totalUnreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 w-3 h-3 bg-rose-500 rounded-full border-2 border-slate-950 animate-pulse" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="block leading-tight font-semibold">Chat Interno</span>
                  {totalUnreadCount > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 bg-rose-500 text-white rounded-full">
                      {totalUnreadCount}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[11px] ${activeTab === 'chat' ? 'text-indigo-100' : 'text-slate-400'}`}
                >
                  Canais & Mensagens Diretas
                </span>
              </div>
              {activeTab === 'chat' && <ChevronRight className="w-4 h-4 text-white" />}
            </button>

            {/* Módulo Secretária Infolegis: Assistente Inteligente Nativo */}
            <button
              onClick={() => setActiveTab('agent')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                activeTab === 'agent'
                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-600/30'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <div className="relative">
                <Headphones
                  className={`w-4 h-4 ${activeTab === 'agent' ? 'text-white' : 'text-purple-400 animate-pulse'}`}
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="block leading-tight font-semibold">Secretária Infolegis</span>
                  <span className="text-[9px] font-bold px-1.5 py-0.2 bg-purple-500/30 text-purple-200 rounded border border-purple-400/30 uppercase">
                    Nativa
                  </span>
                </div>
                <span
                  className={`text-[11px] ${activeTab === 'agent' ? 'text-purple-100' : 'text-slate-400'}`}
                >
                  Tarefas, Agenda & Leads
                </span>
              </div>
              {activeTab === 'agent' && <ChevronRight className="w-4 h-4 text-white" />}
            </button>

            {/* Módulo 6: Regras de Setor (Gestão de Setores) - APENAS GESTOR */}
            {activePersona.role === 'gestor' && (
              <button
                onClick={() => setActiveTab('sector_rules')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                  activeTab === 'sector_rules' || activeTab === 'setores'
                    ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-600/30 ring-1 ring-white/20'
                    : 'text-amber-300/90 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20'
                }`}
              >
                <ShieldCheck
                  className={`w-4 h-4 ${activeTab === 'sector_rules' || activeTab === 'setores' ? 'text-white' : 'text-amber-400'}`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="block leading-tight font-semibold">Regras de Setor</span>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 uppercase tracking-wider bg-amber-500/20 text-amber-300 rounded border border-amber-400/30">
                      Gestor
                    </span>
                  </div>
                  <span
                    className={`text-[11px] ${
                      activeTab === 'sector_rules' || activeTab === 'setores'
                        ? 'text-indigo-100'
                        : 'text-slate-400'
                    }`}
                  >
                    Gestão de Setores & Membros
                  </span>
                </div>
                {(activeTab === 'sector_rules' || activeTab === 'setores') && (
                  <ChevronRight className="w-4 h-4 text-white" />
                )}
              </button>
            )}
          </div>

          {/* Sector & Permissions Information Box */}
          <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs space-y-2">
            <div className="flex items-center justify-between text-slate-300 font-semibold">
              <span className="flex items-center gap-1.5 text-indigo-400">
                <Shield className="w-3.5 h-3.5" />
                Regras de Setor
              </span>
              <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                {activePersona.role}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {activePersona.role === 'gestor'
                ? 'Como Gestor, você tem acesso ao menu "Regras de Setor" para gerenciar setores, alocar colaboradores e visualizar todo o fluxo da empresa.'
                : `Como colaborador do setor ${activePersona.sector}, você visualiza exclusivamente seu próprio espaço e rotinas do seu setor.`}
            </p>
          </div>
        </div>

        {/* User Profile Footer */}
        <div className="p-4 border-t border-slate-800/80 bg-slate-950/90">
          <div className="flex items-center gap-3">
            <Avatar className="w-9 h-9 ring-2 ring-indigo-500/30">
              <AvatarImage src={getAvatarUrl(activePersona.name, activePersona.name)} />
              <AvatarFallback className="text-xs bg-indigo-900 text-indigo-200 font-bold">
                {getInitials(activePersona.name)}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <h5 className="text-xs font-bold text-white truncate">{activePersona.name}</h5>
                <Badge
                  variant="outline"
                  className={`text-[9px] px-1.5 py-0 h-4 rounded uppercase font-semibold ${
                    activePersona.role === 'gestor'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                      : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                  }`}
                >
                  {activePersona.role}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                <Building2 className="w-3 h-3 text-slate-500" />
                <span className="truncate">Setor: {activePersona.sector}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sair do sistema"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-900 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        {/* Global Header with Profile Simulator */}
        <header className="sticky top-0 z-20 bg-slate-900 text-white border-b border-slate-800 shadow-md">
          <div className="px-3.5 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-3">
            {/* Left title info */}
            <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
              <div className="md:hidden flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-sm shadow-indigo-600/30">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-white text-base leading-tight block">Inflow</span>
                  <span className="text-[10px] text-slate-400 leading-tight block">
                    Gestão Integrada
                  </span>
                </div>
              </div>
              <div className="hidden md:block">
                <span className="text-xs text-indigo-300 font-semibold tracking-wider uppercase block">
                  {activeTab === 'tasks'
                    ? 'Módulo 1 • Quadro Operacional'
                    : activeTab === 'agenda'
                      ? 'Módulo 2 • Prazos & Compromissos'
                      : activeTab === 'checklists'
                        ? 'Módulo 3 • Gestão Operacional'
                        : activeTab === 'productivity'
                          ? 'Módulo 4 • Indicadores & Performance'
                          : activeTab === 'sector_rules'
                            ? 'Módulo de Governança • Administração'
                            : activeTab === 'agent'
                              ? 'Assistente Executiva • Secretária Oficial'
                              : 'Módulo 5 • Comunicação & Chat'}
                </span>
                <h1 className="text-lg font-bold text-white">
                  {activeTab === 'tasks'
                    ? 'Quadro de Tarefas (Kanban)'
                    : activeTab === 'agenda'
                      ? 'Agenda de Compromissos (Urgência)'
                      : activeTab === 'checklists'
                        ? 'Checklists de Rotinas Mensais'
                        : activeTab === 'productivity'
                          ? 'Dashboard de Produtividade da Equipe'
                          : activeTab === 'sector_rules'
                            ? 'Regras de Setor • Gestão de Departamentos & Membros'
                            : activeTab === 'agent'
                              ? 'Secretária Infolegis • Consulta & Criação de Dados'
                              : 'Chat Interno & Comunicação da Equipe'}
                </h1>
              </div>
            </div>

            {/* Header Right Actions */}
            <div className="w-full sm:w-auto flex items-center justify-end gap-2">
              {currentUser && (
                <div className="flex items-center gap-2 text-xs text-slate-300 bg-slate-800/80 px-3 py-1.5 rounded-lg border border-slate-700/60">
                  <div className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="font-semibold text-white">{currentUser.name}</span>
                  <span className="text-slate-400">({currentUser.sector || 'Geral'})</span>
                </div>
              )}
            </div>
          </div>

          {/* Persona Visibility Banner */}
          <div className="bg-indigo-950/80 border-t border-indigo-900/60 px-3.5 sm:px-6 lg:px-8 py-2 text-xs text-indigo-200 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 font-medium flex-wrap min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
              <span className="truncate">
                <strong>Perfil Conectado:</strong> {activePersona.label}
              </span>
              <span className="hidden sm:inline text-indigo-400">|</span>
              <span className="hidden md:inline text-slate-300 text-[11px] truncate">
                {activePersona.visibilityDescription}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-indigo-300 font-semibold shrink-0 ml-auto sm:ml-0">
              <span className="hidden sm:inline">Setor Ativo:</span>{' '}
              <span className="text-white underline">{activePersona.sector}</span>
              {activePersona.role === 'gestor' && (
                <button
                  type="button"
                  onClick={() => setOperatorsModalOpen(true)}
                  className="ml-2 flex items-center gap-1.5 px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Cadastrar Operadores</span>
                </button>
              )}
              <button
                type="button"
                onClick={logout}
                title="Sair do sistema"
                className="ml-1 flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-rose-950/80 hover:text-rose-300 text-slate-300 text-xs font-medium border border-slate-700 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </header>

        {/* Content View with smooth fade animation */}
        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full animate-fade-in">
          {children}
        </main>

        {/* Floating AI Assistant (when not already on the agent tab) */}
        {activeTab !== 'agent' && (
          <FloatingAIAssistant onOpenFullModule={() => setActiveTab('agent')} />
        )}

        {/* Modal de Gestão e Cadastro de Operadores */}
        <OperatorManagementModal
          isOpen={operatorsModalOpen}
          onClose={() => setOperatorsModalOpen(false)}
        />
      </div>

      {/* Mobile Bottom Navigation Bar with Smooth Horizontal Scrolling */}
      <nav
        aria-label="Menu principal móvel"
        className="md:hidden fixed bottom-0 left-0 right-0 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 z-30 shadow-2xl safe-area-pb"
      >
        <div className="flex items-center gap-1 px-2 py-1.5 overflow-x-auto no-scrollbar scroll-smooth">
          <button
            type="button"
            onClick={() => setActiveTab('tasks')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-3 min-w-[68px] rounded-xl text-[11px] font-medium transition-all shrink-0 ${
              activeTab === 'tasks'
                ? 'bg-indigo-600/20 text-indigo-400 font-bold border border-indigo-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <KanbanSquare className="w-5 h-5 shrink-0" />
            <span className="truncate">Tarefas</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('agenda')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-3 min-w-[68px] rounded-xl text-[11px] font-medium transition-all shrink-0 ${
              activeTab === 'agenda'
                ? 'bg-sky-600/20 text-sky-400 font-bold border border-sky-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <CalendarDays className="w-5 h-5 shrink-0" />
            <span className="truncate">Agenda</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('checklists')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-3 min-w-[68px] rounded-xl text-[11px] font-medium transition-all shrink-0 ${
              activeTab === 'checklists'
                ? 'bg-emerald-600/20 text-emerald-400 font-bold border border-emerald-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <CheckSquare2 className="w-5 h-5 shrink-0" />
            <span className="truncate">Checklists</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('productivity')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-3 min-w-[72px] rounded-xl text-[11px] font-medium transition-all shrink-0 ${
              activeTab === 'productivity'
                ? 'bg-amber-600/20 text-amber-400 font-bold border border-amber-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart3 className="w-5 h-5 shrink-0" />
            <span className="truncate">Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-3 min-w-[68px] rounded-xl text-[11px] font-medium transition-all shrink-0 relative ${
              activeTab === 'chat'
                ? 'bg-violet-600/20 text-violet-400 font-bold border border-violet-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div className="relative">
              <MessageSquare className="w-5 h-5 shrink-0" />
              {totalUnreadCount > 0 && (
                <span className="absolute -top-1 -right-1.5 w-3 h-3 bg-rose-500 rounded-full text-[9px] font-bold text-white flex items-center justify-center animate-pulse">
                  {totalUnreadCount > 9 ? '9+' : totalUnreadCount}
                </span>
              )}
            </div>
            <span className="truncate">Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('agent')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-3 min-w-[76px] rounded-xl text-[11px] font-medium transition-all shrink-0 ${
              activeTab === 'agent'
                ? 'bg-gradient-to-r from-purple-600/30 to-indigo-600/30 text-purple-300 font-bold border border-purple-500/40 shadow-xs'
                : 'text-purple-300/80 hover:text-purple-200'
            }`}
            title="Secretária Infolegis"
          >
            <Headphones className="w-5 h-5 shrink-0 text-purple-400" />
            <span className="truncate">Secretária</span>
          </button>

          {activePersona.role === 'gestor' && (
            <button
              type="button"
              onClick={() => setActiveTab('sector_rules')}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 px-3 min-w-[68px] rounded-xl text-[11px] font-medium transition-all shrink-0 ${
                activeTab === 'sector_rules'
                  ? 'bg-amber-600/20 text-amber-400 font-bold border border-amber-500/30'
                  : 'text-amber-300/80 hover:text-amber-200'
              }`}
            >
              <ShieldCheck className="w-5 h-5 shrink-0 text-amber-400" />
              <span className="truncate">Setores</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  )
}
