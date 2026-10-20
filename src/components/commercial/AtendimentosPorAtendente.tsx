import { useState, useEffect, useCallback } from 'react'
import {
  Users,
  RefreshCw,
  Loader2,
  Bot,
  User,
  MessageSquare,
  Timer,
  MessagesSquare,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { whatsappService } from '@/services/dataService'
import { cn } from '@/lib/utils'
import { OutboundSenderBadge } from '@/components/commercial/OutboundSenderBadge'
import { getSectorDisplayName } from '@/lib/formatters'
import { useAuth } from '@/context/AuthContext'

interface AtendenteStats {
  operator_name: string
  is_ai: boolean
  setor: string
  mensagens_enviadas: number
  conversas_atendidas: number
  primeira_resposta_media_min: number
}

interface Props {
  className?: string
}

export const AtendimentosPorAtendente: React.FC<Props> = ({ className }) => {
  const { toast } = useToast()
  const { allSectors } = useAuth()
  const [dados, setDados] = useState<{
    total_mensagens: number
    total_conversas: number
    atendentes: AtendenteStats[]
  } | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [dias, setDias] = useState(30)
  const [setor, setSetor] = useState('Todos')

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const res = await whatsappService.atendimentosPorAtendente({ dias, setor })
      if (res.success) {
        setDados(res)
      } else {
        toast({
          title: 'Erro ao carregar estatísticas',
          description: res.error,
          variant: 'destructive',
        })
      }
    } catch (err) {
      toast({
        title: 'Erro ao carregar estatísticas',
        description: String(err),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [dias, setor, toast])

  useEffect(() => {
    carregar()
  }, [carregar])

  const maxMensagens = dados?.atendentes?.[0]?.mensagens_enviadas || 1

  return (
    <div
      className={cn('rounded-lg bg-[#161922] border border-white/10 overflow-hidden', className)}
    >
      <div className="p-3.5 sm:px-4 sm:py-3 border-b border-[#222736]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#F8FAFC] flex items-center gap-1.5">
              <span>Atendimentos por colaborador</span>
            </h3>
            {dados && (
              <p className="text-[11px] text-[#94A3B8] mt-0.5">
                {dados.total_mensagens} mensagens • {dados.total_conversas} conversas
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={dias}
              onChange={(e) => setDias(Number(e.target.value))}
              className="h-8 text-xs rounded-lg border border-white/10 bg-[#1B1F2A] text-[#F8FAFC] px-2.5 cursor-pointer focus:border-[#D4AF37]/50"
            >
              {' '}
              <option value={7} className="bg-[#161922] text-[#F8FAFC]">
                7 dias
              </option>
              <option value={30} className="bg-[#161922] text-[#F8FAFC]">
                30 dias
              </option>
              <option value={90} className="bg-[#161922] text-[#F8FAFC]">
                90 dias
              </option>
            </select>

            <select
              value={setor}
              onChange={(e) => setSetor(e.target.value)}
              className="h-8 text-xs rounded-lg border border-white/10 bg-[#1B1F2A] text-[#F8FAFC] px-2.5 cursor-pointer focus:border-[#D4AF37]/50"
            >
              <option value="Todos" className="bg-[#161922] text-[#F3F4F6]">
                Todos os setores
              </option>
              <option value="Administrativo" className="bg-[#161922] text-[#F3F4F6]">
                {getSectorDisplayName('Administrativo', allSectors)}
              </option>
              <option value="Cursos" className="bg-[#161922] text-[#F3F4F6]">
                {getSectorDisplayName('Cursos', allSectors)}
              </option>
              <option value="Contábil" className="bg-[#161922] text-[#F3F4F6]">
                {getSectorDisplayName('Contábil', allSectors)}
              </option>
            </select>

            <button
              type="button"
              onClick={carregar}
              disabled={carregando}
              aria-label="Atualizar estatísticas"
              className="h-8 w-8 rounded-lg border border-white/10 bg-[#1B1F2A] hover:bg-[#161922] text-[#94A3B8] hover:text-[#F8FAFC] flex items-center justify-center transition-colors disabled:opacity-50"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', carregando && 'animate-spin')} />
            </button>
          </div>
        </div>
      </div>

      <div className="p-3.5 sm:p-4">
        {carregando && !dados ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-[#D4AF37]" />
          </div>
        ) : !dados || dados.atendentes.length === 0 ? (
          <div className="text-center py-8 text-xs text-[#94A3B8]">
            Nenhum atendimento registrado no período selecionado.
          </div>
        ) : (
          <div className="space-y-3">
            {dados.atendentes.map((a, idx) => {
              const isAi =
                a.is_ai ||
                a.operator_name.toLowerCase().includes('natasha') ||
                a.operator_name.toLowerCase().includes('íris') ||
                a.operator_name.toLowerCase().includes('iris')
              const displayName = isAi ? 'Íris' : a.operator_name

              return (
                <div
                  key={a.operator_name + idx}
                  className="flex items-center gap-3 p-2.5 rounded-lg border border-white/5 bg-[#1B1F2A]/40 hover:bg-[#1B1F2A] transition-colors"
                >
                  {/* Avatar pequeno */}
                  <div
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold border',
                      isAi
                        ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/30'
                        : 'bg-[#1B1F2A] text-[#94A3B8] border-white/10',
                    )}
                  >
                    {isAi ? <Bot className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
                  </div>

                  {/* Informações centrais e barra fina */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <OutboundSenderBadge
                        operatorName={a.operator_name}
                        isAi={isAi}
                        suffix=""
                        className="text-xs font-bold text-[#F8FAFC] truncate"
                      />
                      {isAi && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 uppercase tracking-wider">
                          IA
                        </span>
                      )}
                      <span className="text-[10px] text-[#94A3B8] px-1.5 py-0.2 rounded bg-[#1B1F2A] border border-white/10">
                        {getSectorDisplayName(a.setor, allSectors)}
                      </span>
                    </div>

                    {/* Barra de volume fina (padrão dourado para IA / verde para humano) */}
                    <div className="mt-1.5 h-1 rounded-full bg-[#0B0C11] overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          isAi ? 'bg-[#D4AF37]' : 'bg-[#10B981]',
                        )}
                        style={{
                          width: `${Math.max(4, (a.mensagens_enviadas / maxMensagens) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Métricas alinhadas */}
                  <div className="shrink-0 text-right">
                    <div className="text-xs font-bold text-[#F8FAFC]">{a.mensagens_enviadas}</div>
                    <div className="text-[10px] text-[#94A3B8]">mensagens</div>
                  </div>

                  <div className="shrink-0 text-right hidden sm:block">
                    <div className="text-xs font-bold text-[#F8FAFC]">{a.conversas_atendidas}</div>
                    <div className="text-[10px] text-[#94A3B8]">conversas</div>
                  </div>

                  <div className="shrink-0 text-right hidden md:block">
                    <div className="text-xs font-bold text-[#F8FAFC] flex items-center gap-1 justify-end">
                      <Timer className="h-3 w-3 text-[#94A3B8]/60" />
                      {a.primeira_resposta_media_min > 0
                        ? `${a.primeira_resposta_media_min} min`
                        : '—'}
                    </div>
                    <div className="text-[10px] text-[#94A3B8]">1ª resposta</div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
