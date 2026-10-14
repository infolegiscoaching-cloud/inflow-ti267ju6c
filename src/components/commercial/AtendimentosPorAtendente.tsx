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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { whatsappService } from '@/services/dataService'
import { cn } from '@/lib/utils'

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
    <Card className={cn('rounded-xl border border-slate-200/90 shadow-2xs', className)}>
      <CardHeader className="p-3 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xs sm:text-sm font-semibold text-slate-700 flex items-center gap-1.5">
            <Users className="h-4 w-4 text-[#0F4C81]" />
            Atendimentos por Colaborador
          </CardTitle>
          <div className="flex items-center gap-1.5">
            <select
              value={dias}
              onChange={(e) => setDias(Number(e.target.value))}
              className="h-7 text-xs rounded-md border border-slate-200 bg-white px-2 cursor-pointer"
            >
              <option value={7}>7 dias</option>
              <option value={30}>30 dias</option>
              <option value={90}>90 dias</option>
            </select>
            <select
              value={setor}
              onChange={(e) => setSetor(e.target.value)}
              className="h-7 text-xs rounded-md border border-slate-200 bg-white px-2 cursor-pointer"
            >
              <option value="Todos">Todos setores</option>
              <option value="Administrativo">Administrativo</option>
              <option value="Cursos">Cursos</option>
              <option value="Contábil">Contábil</option>
            </select>
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0 bg-white"
              onClick={carregar}
              disabled={carregando}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', carregando && 'animate-spin')} />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-3 pt-0">
        {carregando && !dados ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-[#0F4C81]" />
          </div>
        ) : !dados || dados.atendentes.length === 0 ? (
          <div className="text-center py-8 text-sm text-slate-400">
            Nenhum atendimento registrado no período.
          </div>
        ) : (
          <div className="space-y-3">
            {/* Resumo */}
            <div className="flex flex-wrap gap-4 text-xs text-slate-500 pb-2 border-b">
              <span className="flex items-center gap-1">
                <MessageSquare className="h-3.5 w-3.5 text-slate-400" />
                {dados.total_mensagens} mensagens enviadas
              </span>
              <span className="flex items-center gap-1">
                <MessagesSquare className="h-3.5 w-3.5 text-slate-400" />
                {dados.total_conversas} conversas atendidas
              </span>
            </div>

            {/* Ranking */}
            <div className="space-y-2">
              {dados.atendentes.map((a, idx) => (
                <div
                  key={a.operator_name + idx}
                  className="flex items-center gap-3 rounded-lg border border-slate-100 p-2.5 hover:bg-slate-50/60"
                >
                  <div
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                      a.is_ai ? 'bg-violet-100 text-violet-700' : 'bg-[#0F4C81]/10 text-[#0F4C81]',
                    )}
                  >
                    {a.is_ai ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-800 truncate">
                        {a.is_ai ||
                        a.operator_name.toLowerCase().includes('natasha') ||
                        a.operator_name.toLowerCase().includes('íris') ||
                        a.operator_name.toLowerCase().includes('iris')
                          ? '🤖 Íris'
                          : a.operator_name}
                      </span>
                      {a.is_ai && (
                        <Badge className="bg-violet-100 text-violet-700 text-[10px]">IA</Badge>
                      )}
                      <Badge className="bg-slate-100 text-slate-600 text-[10px]">{a.setor}</Badge>
                    </div>
                    {/* Barra de volume */}
                    <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          a.is_ai ? 'bg-violet-400' : 'bg-emerald-500',
                        )}
                        style={{
                          width: `${Math.max(4, (a.mensagens_enviadas / maxMensagens) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-sm font-bold text-slate-800">{a.mensagens_enviadas}</div>
                    <div className="text-[10px] text-slate-400">mensagens</div>
                  </div>
                  <div className="shrink-0 text-right hidden sm:block">
                    <div className="text-sm font-bold text-slate-700">{a.conversas_atendidas}</div>
                    <div className="text-[10px] text-slate-400">conversas</div>
                  </div>
                  <div className="shrink-0 text-right hidden md:block">
                    <div className="text-sm font-bold text-slate-700 flex items-center gap-1 justify-end">
                      <Timer className="h-3 w-3 text-slate-400" />
                      {a.primeira_resposta_media_min > 0
                        ? `${a.primeira_resposta_media_min}min`
                        : '—'}
                    </div>
                    <div className="text-[10px] text-slate-400">1ª resposta</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
