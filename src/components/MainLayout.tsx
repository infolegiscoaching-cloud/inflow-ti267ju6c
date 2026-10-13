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
  PhoneCall,
  FileText,
  BookOpen,
  Youtube,
  GraduationCap,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { OperatorManagementModal } from '@/components/OperatorManagementModal'
import { Badge } from '@/components/ui/badge'
import { getSectorColor } from '@/lib/formatters'
import { UserAvatar } from '@/components/UserAvatar'
import { UserProfileModal } from '@/components/UserProfileModal'
import { Camera } from 'lucide-react'
import { FloatingAIAssistant } from '@/components/chat/FloatingAIAssistant'
import { ChatNotificationStack } from '@/components/chat/ChatNotificationPopup'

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
  | 'learning'
interface LayoutProps {
  children: React.ReactNode
  activeTab: ActiveTabType
  setActiveTab: (tab: ActiveTabType) => void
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

  const isGestor = currentUser?.role === 'gestor'
  const userName = currentUser?.name || 'Operador Inflow'
  const userSector = currentUser?.sector || 'Geral'
  const userRole = (currentUser?.role as 'gestor' | 'colaborador') || 'colaborador'

  return (
    <div
      className={`flex bg-slate-50 text-slate-900 font-sans ${
        activeTab === 'chat' ? 'h-[100dvh] max-h-[100dvh] overflow-hidden' : 'min-h-screen'
      }`}
    >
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
                activeTab === 'tasks'
                  ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-600/30 ring-1 ring-white/20'
                  : 'text-slate-300 hover:bg-slate-850 hover:text-white'
              }`}
            >
              <KanbanSquare
                className={`w-4 h-4 ${activeTab === 'tasks' ? 'text-white' : 'text-indigo-400'}`}
              />
              <div className="flex-1">
                <span className="block leading-tight font-semibold">Tarefas & Checklists</span>
                <span
                  className={`text-[11px] ${activeTab === 'tasks' ? 'text-indigo-100' : 'text-slate-400'}`}
                >
                  Kanban, Cartões & Disponíveis
                </span>
              </div>
              {activeTab === 'tasks' && <ChevronRight className="w-4 h-4 text-white" />}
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
                activeTab === 'productivity'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <BarChart3
                className={`w-4 h-4 ${activeTab === 'productivity' ? 'text-white' : 'text-amber-400'}`}
              />
              <div className="flex-1">
                <span className="block leading-tight font-semibold">
                  Dashboard de Produtividade
                </span>
                <span
                  className={`text-[11px] ${activeTab === 'productivity' ? 'text-indigo-100' : 'text-slate-400'}`}
                >
                  Métricas & Gráficos da Equipe
                </span>
              </div>
              {activeTab === 'productivity' && <ChevronRight className="w-4 h-4 text-white" />}
            </button>

            {/* Módulo Operação Comercial (Atendimentos, Leads, Vendas, Canais/WhatsApp) */}
            <button
              onClick={() => setActiveTab('commercial')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                activeTab === 'commercial' || activeTab === 'whatsapp'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/30 ring-1 ring-white/20'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <PhoneCall
                className={`w-4 h-4 ${activeTab === 'commercial' || activeTab === 'whatsapp' ? 'text-white' : 'text-emerald-400'}`}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="block leading-tight font-semibold">Comercial</span>
                  <span className="text-[9px] font-bold px-1.5 py-0.2 bg-emerald-500/30 text-emerald-200 rounded border border-emerald-400/30 uppercase">
                    Omnichannel
                  </span>
                </div>
                <span
                  className={`text-[11px] ${activeTab === 'commercial' || activeTab === 'whatsapp' ? 'text-emerald-100' : 'text-slate-400'}`}
                >
                  Atendimentos, Leads, Vendas & Canais
                </span>
              </div>
              {(activeTab === 'commercial' || activeTab === 'whatsapp') && (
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
            {isGestor && (
              <button
                onClick={() => setActiveTab('sector_rules')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                  activeTab === 'sector_rules'
                    ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-600/30 ring-1 ring-white/20'
                    : 'text-amber-300/90 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20'
                }`}
              >
                <ShieldCheck
                  className={`w-4 h-4 ${activeTab === 'sector_rules' ? 'text-white' : 'text-amber-400'}`}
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
                      activeTab === 'sector_rules' ? 'text-indigo-100' : 'text-slate-400'
                    }`}
                  >
                    Gestão de Setores & Membros
                  </span>
                </div>
                {activeTab === 'sector_rules' && <ChevronRight className="w-4 h-4 text-white" />}
              </button>
            )}

            {/* Módulo 7: Relatórios de Gestão - APENAS GESTOR */}
            {isGestor && (
              <button
                onClick={() => setActiveTab('reports')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                  activeTab === 'reports'
                    ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-md shadow-indigo-600/30 ring-1 ring-white/20'
                    : 'text-cyan-300/90 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/20'
                }`}
              >
                <FileText
                  className={`w-4 h-4 ${activeTab === 'reports' ? 'text-white' : 'text-cyan-400'}`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="block leading-tight font-semibold">Relatórios</span>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 uppercase tracking-wider bg-cyan-500/20 text-cyan-300 rounded border border-cyan-400/30">
                      Gestor
                    </span>
                  </div>
                  <span
                    className={`text-[11px] ${
                      activeTab === 'reports' ? 'text-cyan-100' : 'text-slate-400'
                    }`}
                  >
                    Dashboard & Desempenho
                  </span>
                </div>
                {activeTab === 'reports' && <ChevronRight className="w-4 h-4 text-white" />}
              </button>
            )}

            {/* Módulo 8: Base de Conhecimento - APENAS GESTOR */}
            {isGestor && (
              <button
                onClick={() => setActiveTab('knowledge_base')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                  activeTab === 'knowledge_base'
                    ? 'bg-gradient-to-r from-indigo-600 to-emerald-600 text-white shadow-md shadow-indigo-600/30 ring-1 ring-white/20'
                    : 'text-emerald-300/90 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20'
                }`}
              >
                <BookOpen
                  className={`w-4 h-4 ${activeTab === 'knowledge_base' ? 'text-white' : 'text-emerald-400'}`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="block leading-tight font-semibold">Base de Conhecimento</span>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 uppercase tracking-wider bg-emerald-500/20 text-emerald-300 rounded border border-emerald-400/30">
                      Gestor
                    </span>
                  </div>
                  <span
                    className={`text-[11px] ${
                      activeTab === 'knowledge_base' ? 'text-emerald-100' : 'text-slate-400'
                    }`}
                  >
                    Links, Manuais & IA
                  </span>
                </div>
                {activeTab === 'knowledge_base' && <ChevronRight className="w-4 h-4 text-white" />}
              </button>
            )}

            {/* Módulo Trilha de Aprendizagem gamificada (todos) */}
            <button
              onClick={() => setActiveTab('learning')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                activeTab === 'learning'
                  ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md shadow-amber-600/30 ring-1 ring-white/20'
                  : 'text-amber-300/90 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <GraduationCap
                className={`w-4 h-4 ${activeTab === 'learning' ? 'text-white' : 'text-amber-500'}`}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="block leading-tight font-semibold">Trilha de Aprendizagem</span>
                  <span className="text-[9px] font-bold px-1.5 py-0.2 bg-amber-500/30 text-amber-200 rounded border border-amber-400/30 uppercase">
                    Cursos
                  </span>
                </div>
                <span
                  className={`text-[11px] ${
                    activeTab === 'learning' ? 'text-amber-100' : 'text-slate-400'
                  }`}
                >
                  Quiz, pontos & ranking
                </span>
              </div>
              {activeTab === 'learning' && <ChevronRight className="w-4 h-4 text-white" />}
            </button>

            {/* Módulo YouTube: Extração de Vídeos & Transcrições (visível para gestores e colaboradores) */}
            <button
              onClick={() => setActiveTab('youtube')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                activeTab === 'youtube'
                  ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-md shadow-red-600/30 ring-1 ring-white/20'
                  : 'text-rose-300/90 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <Youtube
                className={`w-4 h-4 ${activeTab === 'youtube' ? 'text-white' : 'text-rose-500'}`}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="block leading-tight font-semibold">YouTube</span>{' '}
                  <span className="text-[9px] font-bold px-1.5 py-0.2 bg-rose-500/30 text-rose-200 rounded border border-rose-400/30 uppercase">
                    Extração
                  </span>
                </div>
                <span
                  className={`text-[11px] ${
                    activeTab === 'youtube' ? 'text-rose-100' : 'text-slate-400'
                  }`}
                >
                  Vídeos, Legendas & .TXT
                </span>
              </div>
              {activeTab === 'youtube' && <ChevronRight className="w-4 h-4 text-white" />}
            </button>

            {/* Módulo Treinamentos: trilha de aprendizagem gamificada (todos veem) */}
            <button
              onClick={() => setActiveTab('learning')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                activeTab === 'learning'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/30 ring-1 ring-white/20'
                  : 'text-emerald-300/90 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <GraduationCap
                className={`w-4 h-4 ${activeTab === 'learning' ? 'text-white' : 'text-emerald-500'}`}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="block leading-tight font-semibold">Treinamentos</span>
                  <span className="text-[9px] font-bold px-1.5 py-0.2 bg-emerald-500/30 text-emerald-200 rounded border border-emerald-400/30 uppercase">
                    Gamificado
                  </span>
                </div>
                <span
                  className={`text-[11px] ${
                    activeTab === 'learning' ? 'text-emerald-100' : 'text-slate-400'
                  }`}
                >
                  Cursos, Quiz & Ranking
                </span>
              </div>
              {activeTab === 'learning' && <ChevronRight className="w-4 h-4 text-white" />}
            </button>
          </div>
        </div>

        {/* User Profile Footer */}
        <div className="p-4 border-t border-slate-800/80 bg-slate-950/90">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="relative group focus:outline-hidden"
              title="Clique para gerenciar sua foto de perfil"
            >
              <UserAvatar
                user={currentUser}
                name={userName}
                className="w-9 h-9 ring-2 ring-indigo-500/30 group-hover:ring-indigo-400 transition-all cursor-pointer"
                fallbackClassName="text-xs font-bold"
              />
              <span className="absolute inset-0 bg-black/40 rounded-full opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                <Camera className="w-3.5 h-3.5" />
              </span>
            </button>
            <div
              className="flex-1 min-w-0 cursor-pointer"
              onClick={() => setProfileModalOpen(true)}
            >
              <div className="flex items-center gap-1.5">
                <h5 className="text-xs font-bold text-white truncate hover:text-indigo-200 transition-colors">
                  {userName}
                </h5>
                <Badge
                  variant="outline"
                  className={`text-[9px] px-1.5 py-0 h-4 rounded uppercase font-semibold ${
                    isGestor
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                      : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                  }`}
                >
                  {userRole}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                <Building2 className="w-3 h-3 text-slate-500" />
                <span className="truncate">Setor: {userSector}</span>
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
      <div
        className={`flex-1 flex flex-col min-w-0 ${
          activeTab === 'chat' ? 'h-full max-h-full overflow-hidden pb-16 md:pb-0' : 'pb-20 md:pb-0'
        }`}
      >
        {/* Global Header */}
        <header className="sticky top-0 z-20 bg-slate-900 text-white border-b border-slate-800 shadow-md shrink-0">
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
                          : activeTab === 'commercial' || activeTab === 'whatsapp'
                            ? 'Operação Comercial • Atendimento & Vendas'
                            : activeTab === 'sector_rules'
                              ? 'Módulo de Governança • Administração'
                              : activeTab === 'reports'
                                ? 'Painel do Gestor • Relatórios & Desempenho'
                                : activeTab === 'knowledge_base'
                                  ? 'Painel do Gestor • Base de Conhecimento & IA'
                                  : activeTab === 'agent'
                                    ? 'Assistente Executiva • Secretária Oficial'
                                    : activeTab === 'youtube'
                                      ? 'Módulo YouTube • Extração de Conteúdo & Legendas'
                                      : 'Módulo 5 • Comunicação & Chat'}
                </span>
                <h1 className="text-lg font-bold text-white">
                  {activeTab === 'tasks'
                    ? 'Tarefas, Cartões & Checklists'
                    : activeTab === 'agenda'
                      ? 'Agenda de Compromissos (Urgência)'
                      : activeTab === 'checklists'
                        ? 'Checklists de Rotinas Mensais'
                        : activeTab === 'productivity'
                          ? 'Dashboard de Produtividade da Equipe'
                          : activeTab === 'commercial' || activeTab === 'whatsapp'
                            ? 'Comercial • Atendimentos, Leads, Vendas & Canais'
                            : activeTab === 'sector_rules'
                              ? 'Regras de Setor • Gestão de Departamentos & Membros'
                              : activeTab === 'reports'
                                ? 'Relatórios de Gestão • Produtividade & Comportamento'
                                : activeTab === 'knowledge_base'
                                  ? 'Base de Conhecimento • Manuais, Links & Treinamento'
                                  : activeTab === 'agent'
                                    ? 'Secretária Infolegis • Consulta & Criação de Dados'
                                    : activeTab === 'youtube'
                                      ? 'YouTube • Extração de Vídeos, Transcrições & .TXT'
                                      : 'Chat Interno & Comunicação da Equipe'}
                </h1>
              </div>
            </div>

            {/* Header Right Actions */}
            <div className="w-full sm:w-auto flex items-center justify-end gap-2 flex-wrap">
              {currentUser && (
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(true)}
                  title="Clique para ver perfil ou alterar sua foto"
                  className="flex items-center gap-2 text-xs text-slate-300 bg-slate-800/80 hover:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-700/60 hover:border-indigo-500/50 transition-colors text-left group"
                >
                  <UserAvatar
                    user={currentUser}
                    name={currentUser.name}
                    className="w-6 h-6 ring-1 ring-slate-600 group-hover:ring-indigo-400"
                    fallbackClassName="text-[10px] font-bold"
                  />
                  <div className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="font-semibold text-white group-hover:text-indigo-200 transition-colors truncate max-w-[120px] sm:max-w-none">
                    {currentUser.name}
                  </span>
                  <span className="text-slate-400 hidden sm:inline">({userSector})</span>
                  <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-700 text-indigo-300">
                    {userRole}
                  </span>
                  <Camera className="w-3 h-3 text-slate-400 group-hover:text-indigo-300 opacity-60 group-hover:opacity-100 ml-0.5" />
                </button>
              )}

              {isGestor && (
                <button
                  type="button"
                  onClick={() => setOperatorsModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Cadastrar Operadores</span>
                </button>
              )}

              <button
                type="button"
                onClick={logout}
                title="Sair do sistema"
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/80 hover:text-rose-300 text-slate-300 text-xs font-medium border border-slate-700 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </header>
        {/* Content View with smooth fade animation */}
        <main
          className={`flex-1 w-full animate-fade-in ${
            activeTab === 'chat'
              ? 'p-2 sm:p-3 lg:p-4 max-w-none h-full overflow-hidden flex flex-col'
              : activeTab === 'agent'
                ? 'p-2 sm:p-4 lg:p-6 max-w-none'
                : 'p-3.5 sm:p-6 lg:p-8 max-w-7xl mx-auto'
          }`}
        >
          {children}
        </main>

        {/* Floating AI Assistant (when not already on the agent tab) */}
        {activeTab !== 'agent' && (
          <FloatingAIAssistant onOpenFullModule={() => setActiveTab('agent')} />
        )}

        {/* Popup de Mensagens de Chat no canto inferior direito estilo WhatsApp */}
        <ChatNotificationStack
          notifications={chatNotifications}
          onDismiss={dismissChatNotification}
          onOpen={openChatConversation}
        />

        {/* Modal de Gestão e Cadastro de Operadores */}
        <OperatorManagementModal
          isOpen={operatorsModalOpen}
          onClose={() => setOperatorsModalOpen(false)}
        />

        {/* Modal de Foto e Perfil do Usuário Logado */}
        <UserProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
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
            onClick={() => setActiveTab('commercial')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-3 min-w-[74px] rounded-xl text-[11px] font-medium transition-all shrink-0 ${
              activeTab === 'commercial' || activeTab === 'whatsapp'
                ? 'bg-emerald-600/20 text-emerald-400 font-bold border border-emerald-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PhoneCall className="w-5 h-5 shrink-0" />
            <span className="truncate">Comercial</span>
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

          {isGestor && (
            <>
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
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className={`flex flex-col items-center justify-center gap-1 py-1.5 px-3 min-w-[68px] rounded-xl text-[11px] font-medium transition-all shrink-0 ${
                  activeTab === 'reports'
                    ? 'bg-cyan-600/20 text-cyan-400 font-bold border border-cyan-500/30'
                    : 'text-cyan-300/80 hover:text-cyan-200'
                }`}
              >
                <FileText className="w-5 h-5 shrink-0 text-cyan-400" />
                <span className="truncate">Relatórios</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('knowledge_base')}
                className={`flex flex-col items-center justify-center gap-1 py-1.5 px-3 min-w-[72px] rounded-xl text-[11px] font-medium transition-all shrink-0 ${
                  activeTab === 'knowledge_base'
                    ? 'bg-emerald-600/20 text-emerald-400 font-bold border border-emerald-500/30'
                    : 'text-emerald-300/80 hover:text-emerald-200'
                }`}
              >
                <BookOpen className="w-5 h-5 shrink-0 text-emerald-400" />
                <span className="truncate">Conhecimento</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('learning')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-3 min-w-[68px] rounded-xl text-[11px] font-medium transition-all shrink-0 ${
              activeTab === 'learning'
                ? 'bg-amber-600/20 text-amber-400 font-bold border border-amber-500/30'
                : 'text-amber-300/80 hover:text-amber-200'
            }`}
          >
            <GraduationCap className="w-5 h-5 shrink-0 text-amber-400" />
            <span className="truncate">Cursos</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('youtube')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-3 min-w-[68px] rounded-xl text-[11px] font-medium transition-all shrink-0 ${
              activeTab === 'youtube'
                ? 'bg-red-600/20 text-red-400 font-bold border border-red-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Youtube className="w-5 h-5 shrink-0 text-red-500" />
            <span className="truncate">YouTube</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
