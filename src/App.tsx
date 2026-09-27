/* Main App Component - Handles routing (using react-router-dom), query client and other providers - use this file to add all routes */
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/context/AuthContext'
import { GlobalUrgentAlertListener } from '@/components/GlobalUrgentAlertListener'
import { TaskRadarAlertListener } from '@/components/TaskRadarAlertListener'
import Index from './pages/Index'
import NotFound from './pages/NotFound'
import Layout from './components/Layout'
import { ActivateAccountPage } from './pages/ActivateAccountPage'
import { LoginPage } from './pages/LoginPage'

// ONLY IMPORT AND RENDER WORKING PAGES, NEVER ADD PLACEHOLDER COMPONENTS OR PAGES IN THIS FILE
// AVOID REMOVING ANY CONTEXT PROVIDERS FROM THIS FILE (e.g. TooltipProvider, Toaster, Sonner)

const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <TooltipProvider>
        <GlobalUrgentAlertListener />
        <TaskRadarAlertListener />
        <Toaster />
        <Routes>
          <Route path="/ativar" element={<ActivateAccountPage />} />
          <Route path="/login" element={<Index />} />
          <Route element={<Layout />}>
            <Route path="/" element={<Index />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </TooltipProvider>
    </AuthProvider>
  </BrowserRouter>
)

export default App
