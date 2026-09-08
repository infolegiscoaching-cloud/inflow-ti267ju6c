import React from 'react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useAuth, DEMO_PERSONAS } from '@/context/AuthContext'
import { getAvatarUrl, getInitials, getSectorColor } from '@/lib/formatters'
import { Users, Shield, ArrowRightLeft, Sparkles } from 'lucide-react'

export const ProfileSimulator: React.FC = () => {
  const { activePersona, switchPersona, isLoading } = useAuth()

  return (
    <div className="w-full sm:w-auto flex items-center justify-between sm:justify-start gap-2 bg-slate-900/95 border border-indigo-500/30 text-white px-2.5 sm:px-3.5 py-1.5 rounded-xl shadow-md backdrop-blur-sm min-h-[44px]">
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <div className="p-1 sm:p-1.5 rounded-lg bg-indigo-500/20 text-indigo-300 shrink-0">
          <ArrowRightLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-400" />
        </div>
        <div className="hidden lg:block text-left">
          <span className="text-[11px] font-semibold text-indigo-200 uppercase tracking-wider block">
            Simulador de Visibilidade
          </span>
          <span className="text-xs text-slate-300">Alternar perfil em tempo real:</span>
        </div>
        <span className="text-[11px] font-medium text-slate-300 lg:hidden shrink-0">Perfil:</span>
      </div>

      <Select
        value={activePersona.email}
        onValueChange={(val) => switchPersona(val)}
        disabled={isLoading}
      >
        <SelectTrigger className="flex-1 sm:flex-initial sm:w-[300px] h-9 bg-slate-800/90 border-slate-700 text-white text-xs font-medium focus:ring-indigo-500 hover:bg-slate-800 transition-colors">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="bg-slate-900 border-slate-700 text-white w-[min(340px,calc(100vw-24px))] max-h-[70vh] z-50">
          {' '}
          {DEMO_PERSONAS.map((persona) => (
            <SelectItem
              key={persona.id}
              value={persona.email}
              className="py-2.5 px-3 focus:bg-slate-800 focus:text-white cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Avatar className="w-7 h-7 ring-1 ring-slate-600">
                  <AvatarImage src={getAvatarUrl(persona.name, persona.name)} />
                  <AvatarFallback className="text-[10px] bg-indigo-900 text-indigo-200">
                    {getInitials(persona.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-xs text-white">{persona.name}</span>
                    <Badge
                      variant="outline"
                      className={`text-[9px] px-1.5 py-0 rounded ${
                        persona.role === 'gestor'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                          : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                      }`}
                    >
                      {persona.role === 'gestor' ? 'Gestor' : 'Colaborador'}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1">
                    <span>Setor: {persona.sector}</span>
                  </div>
                </div>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
