import React, { useState } from 'react'
import { MainLayout } from '@/components/MainLayout'
import { TaskBoard } from '@/components/TaskBoard'
import { AppointmentBoard } from '@/components/AppointmentBoard'
import { MonthlyChecklistModule } from '@/components/MonthlyChecklistModule'

export default function Index() {
  const [activeTab, setActiveTab] = useState<'tasks' | 'agenda' | 'checklists'>('tasks')

  return (
    <MainLayout activeTab={activeTab} setActiveTab={setActiveTab}>
      <div key={activeTab} className="animate-fade-in transition-all duration-300">
        {activeTab === 'tasks' ? (
          <TaskBoard />
        ) : activeTab === 'agenda' ? (
          <AppointmentBoard />
        ) : (
          <MonthlyChecklistModule />
        )}
      </div>
    </MainLayout>
  )
}
