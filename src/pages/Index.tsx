import React, { useState } from 'react'
import { MainLayout, type ActiveTabType } from '@/components/MainLayout'
import { TaskBoard } from '@/components/TaskBoard'
import { AppointmentBoard } from '@/components/AppointmentBoard'
import { MonthlyChecklistModule } from '@/components/MonthlyChecklistModule'
import { ProductivityDashboard } from '@/components/ProductivityDashboard'
import { ChatModule } from '@/components/chat/ChatModule'
import { AgentChatModule } from '@/components/chat/AgentChatModule'
import { SectorManagementView } from '@/components/SectorManagementView'

export default function Index() {
  const [activeTab, setActiveTab] = useState<ActiveTabType>('tasks')

  return (
    <MainLayout activeTab={activeTab} setActiveTab={setActiveTab}>
      <div key={activeTab} className="animate-fade-in transition-all duration-300">
        {activeTab === 'tasks' ? (
          <TaskBoard />
        ) : activeTab === 'agenda' ? (
          <AppointmentBoard />
        ) : activeTab === 'checklists' ? (
          <MonthlyChecklistModule />
        ) : activeTab === 'productivity' ? (
          <ProductivityDashboard />
        ) : activeTab === 'sector_rules' ? (
          <SectorManagementView />
        ) : activeTab === 'agent' ? (
          <AgentChatModule />
        ) : (
          <ChatModule />
        )}
      </div>
    </MainLayout>
  )
}
