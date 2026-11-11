import React from 'react'
import { FolderLock } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'

interface KnowledgeBaseGestorGateProps {
  children: React.ReactNode
}

/**
 * Guard de acesso da Base de Conhecimento: apenas gestores podem visualizar o módulo.
 * Repete o padrão visual do guard "Acesso Restrito ao Gestor" usado na SectorManagementView.
 */
export const KnowledgeBaseGestorGate: React.FC<KnowledgeBaseGestorGateProps> = ({ children }) => {
  const { currentUser } = useAuth()

  // Verification: Colaborador guard check (even if protected by menu)
  if (currentUser?.role !== 'gestor') {
    return (
      <div className="bg-[#161922] rounded-xl border border-rose-500/20 p-8 text-center space-y-4 max-w-lg mx-auto shadow-sm">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 text-rose-400 flex items-center justify-center mx-auto ring-8 ring-rose-500/5">
          <FolderLock className="w-7 h-7" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-[#F8FAFC]">Acesso Restrito ao Gestor</h3>
          <p className="text-xs text-[#94A3B8] mt-1">
            A Base de Conhecimento é exclusiva para administradores e gestores do sistema Inflow.
            Solicite acesso a um gestor da equipe, se necessário.
          </p>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
