import React, { useState } from 'react'
import { MainLayout } from '@/components/MainLayout'
import { TaskBoard } from '@/components/TaskBoard'
import { AppointmentBoard } from '@/components/AppointmentBoard'

export default function Index() {
  const [activeTab, setActiveTab] = useState<'tasks' | 'agenda'>('tasks')

  return (
    <MainLayout activeTab={activeTab} setActiveTab={setActiveTab}>
      <div key={activeTab} className="animate-fade-in transition-all duration-300">
        {activeTab === 'tasks' ? <TaskBoard /> : <AppointmentBoard />}
      </div>
    </MainLayout>
  )
}
