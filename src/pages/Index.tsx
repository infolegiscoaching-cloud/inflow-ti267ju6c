import React, { useState } from 'react'
import { MainLayout, type ActiveTabType } from '@/components/MainLayout'
import { TaskBoard } from '@/components/TaskBoard'
import { AppointmentBoard } from '@/components/AppointmentBoard'
import { MonthlyChecklistModule } from '@/components/MonthlyChecklistModule'
import { ProductivityDashboard } from '@/components/ProductivityDashboard'
import { ChatModule } from '@/components/chat/ChatModule'
import { AgentChatModule } from '@/components/chat/AgentChatModule'
import { SectorManagementView } from '@/components/SectorManagementView'
import { LoginPage } from '@/pages/LoginPage'
import { useAuth } from '@/context/AuthContext'
import { Loader2 } from 'lucide-react'

export function Index() {
  const [activeTab, setActiveTab] = useState<ActiveTabType>('kanban')
  const { isAuthenticated, isLoading } = useAuth()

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
      {(activeTab === 'tasks' || activeTab === 'kanban') && <TaskBoard />}
      {activeTab === 'agenda' && <AppointmentBoard />}
      {activeTab === 'checklists' && <MonthlyChecklistModule />}
      {(activeTab === 'productivity' || activeTab === 'dashboard') && <ProductivityDashboard />}
      {activeTab === 'chat' && <ChatModule />}
      {activeTab === 'agent' && <AgentChatModule />}
      {(activeTab === 'sector_rules' || activeTab === 'setores') && <SectorManagementView />}
    </MainLayout>
  )
}

export default Index
