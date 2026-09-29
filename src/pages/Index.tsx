import React, { useState, useEffect } from 'react'
import { MainLayout, type ActiveTabType } from '@/components/MainLayout'
import { TaskBoard } from '@/components/TaskBoard'
import { AppointmentBoard } from '@/components/AppointmentBoard'
import { MonthlyChecklistModule } from '@/components/MonthlyChecklistModule'
import { ProductivityDashboard } from '@/components/ProductivityDashboard'
import { ChatModule } from '@/components/chat/ChatModule'
import { AgentChatModule } from '@/components/chat/AgentChatModule'
import { WhatsAppModule } from '@/components/whatsapp/WhatsAppModule'
import { CommercialModule } from '@/components/commercial/CommercialModule'
import { SectorManagementView } from '@/components/SectorManagementView'
import { ReportsView } from '@/components/ReportsView'
import { GeneralKnowledgeBaseView } from '@/components/GeneralKnowledgeBaseView'
import { LoginPage } from '@/pages/LoginPage'
import { useAuth } from '@/context/AuthContext'
import { Loader2 } from 'lucide-react'

export function Index() {
  const [activeTab, setActiveTab] = useState<ActiveTabType>('tasks')
  const {
    isAuthenticated,
    isLoading,
    setIsChatTabActive,
    setChatNavigationHandler,
    setWhatsAppNavigationHandler,
  } = useAuth()

  // Keep AuthContext in sync with active tab so chat notifications know if user is currently inside chat
  useEffect(() => {
    setIsChatTabActive(activeTab === 'chat')
  }, [activeTab, setIsChatTabActive])

  // Register navigation handlers so clicking notifications navigates to right tab
  useEffect(() => {
    setChatNavigationHandler((_convId: string) => {
      setActiveTab('chat')
    })
    setWhatsAppNavigationHandler((_numId: string) => {
      setActiveTab('commercial')
    })
    return () => {
      setChatNavigationHandler(null)
      setWhatsAppNavigationHandler(null)
    }
  }, [setChatNavigationHandler, setWhatsAppNavigationHandler])

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mb-3" />
        <p className="text-xs text-slate-400 font-medium tracking-wide">
          Carregando Inflow Gestão...
        </p>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <LoginPage />
  }

  return (
    <MainLayout activeTab={activeTab} setActiveTab={setActiveTab}>
      {activeTab === 'tasks' && <TaskBoard />}
      {activeTab === 'agenda' && <AppointmentBoard />}
      {activeTab === 'checklists' && <MonthlyChecklistModule />}
      {activeTab === 'productivity' && <ProductivityDashboard />}
      {(activeTab === 'commercial' || activeTab === 'whatsapp') && <CommercialModule />}
      {activeTab === 'chat' && <ChatModule />}
      {activeTab === 'agent' && <AgentChatModule />}
      {activeTab === 'sector_rules' && <SectorManagementView />}
      {activeTab === 'reports' && <ReportsView />}
      {activeTab === 'knowledge_base' && <GeneralKnowledgeBaseView />}
    </MainLayout>
  )
}

export default Index
