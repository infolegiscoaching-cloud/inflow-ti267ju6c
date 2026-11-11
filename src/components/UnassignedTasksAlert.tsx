import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { UserX, X } from 'lucide-react'
import type { TaskRecord, UserRecord } from '@/types'

/**
 * Alerta de "Tarefas disponíveis para o seu setor" — banner dourado (#D4AF37),
 * no mesmo padrão visual da área anti-inchaço / Tarefas Sem Responsável.
 *
 * Regras:
 * - Aparece quando há tarefas sem responsável visíveis para os setores do usuário
 *   (usando as MESMAS regras de visibilidade já aplicadas no quadro — nada é alterado).
 * - Fechar = snooze de 4h, persistido por usuário no localStorage
 *   (chave `inflow_unassigned_alert_snoozed_at_<user_id>`).
 * - Notificação do navegador (Notification API) com a MESMA regra de 4h, pedida
 *   na primeira exibição. Clique na notificação foca/abre o InFlow.
 * - Realtime do quadro remove o alerta sozinho quando alguém assume a tarefa
 *   (a contagem chega a zero e o banner/somem).
 */

const SNOOZE_MS = 4 * 60 * 60 * 1000 // 4 horas

const snoozeKeyFor = (userId: string) => `inflow_unassigned_alert_snoozed_at_${userId}`
const notifKeyFor = (userId: string) => `inflow_unassigned_notified_at_${userId}`

interface UnassignedTasksAlertProps {
  tasks: TaskRecord[]
  currentUser: UserRecord | null
  mySectors: string[]
  isGestor: boolean
  /** Navega até a área "Tarefas Sem Responsável" */
  onGoToArea: () => void
}

/** Lê timestamp de snooze persistido (retorna 0 se ausente/corrompido) */
function readSnoozedAt(userId: string | undefined): number {
  if (!userId) return 0
  try {
    const raw = localStorage.getItem(snoozeKeyFor(userId))
    if (!raw) return 0
    const ts = Number(raw)
    return Number.isFinite(ts) && ts > 0 ? ts : 0
  } catch {
    return 0
  }
}

export const UnassignedTasksAlert: React.FC<UnassignedTasksAlertProps> = ({
  tasks,
  currentUser,
  mySectors,
  isGestor,
  onGoToArea,
}) => {
  const userId = currentUser?.id
  const [now, setNow] = useState(() => Date.now())
  const [dismissed, setDismissed] = useState(false)
  const notifiedRef = useRef<string>('')

  const unassignedTasks = useMemo(
    () =>
      tasks.filter((t) => {
        if (t.assignee) return false
        if (t.status === 'Concluído' || t.status === 'Disponível') return false
        // Mesma regra de visibilidade do quadro (kanbanTasks), sem alterá-la:
        if (isGestor) return true
        if (!currentUser) return false
        const taskSectorNorm = (t.sector || '').trim().toLowerCase()
        const isMyTask = t.assignee === currentUser.id || t.created_by === currentUser.id
        if (isMyTask) return true
        const myNorm = mySectors.map((s) => s.trim().toLowerCase())
        const matchesUserSector = myNorm.includes(taskSectorNorm)
        const isGeneralOrUnassigned =
          !taskSectorNorm || taskSectorNorm === 'todos' || taskSectorNorm === 'geral' || !t.assignee
        return matchesUserSector || isGeneralOrUnassigned
      }),
    [tasks, isGestor, currentUser, mySectors],
  )

  const count = unassignedTasks.length

  // Snooze persistido por usuário
  const snoozedAt = useMemo(() => readSnoozedAt(userId), [userId, dismissed])

  const snoozeVisibleTime = snoozedAt + SNOOZE_MS - now
  const isSnoozed = snoozeVisibleTime > 0

  // Tick de 1s apenas para reavaliar o snooze com precisão (barato, para de rodar quando escondido)
  const needsTick = count > 0 && (isSnoozed || !notifiedRef.current)
  useEffect(() => {
    if (!needsTick) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [needsTick])

  const snooze = useCallback(() => {
    if (!userId) return
    try {
      localStorage.setItem(snoozeKeyFor(userId), String(Date.now()))
    } catch {
      /* localStorage indisponível: snooze só vale para a sessão */
    }
    setDismissed(true)
  }, [userId])

  // Reseta o snooze interno quando a contagem chega a zero (tarefa assumida — realtime)
  useEffect(() => {
    if (count === 0) setDismissed(false)
  }, [count])

  // Recalcula "agora" quando o snooze expira para reexibir o banner
  useEffect(() => {
    if (count > 0 && isSnoozed) {
      const id = window.setTimeout(() => setNow(Date.now()), Math.max(0, snoozeVisibleTime))
      return () => window.clearTimeout(id)
    }
  }, [count, isSnoozed, snoozeVisibleTime])

  // ---- Notificação do navegador (mesma regra de 4h, persistida por usuário) ----
  useEffect(() => {
    if (!userId || count === 0) return
    if (typeof window === 'undefined' || !('Notification' in window)) return

    let cancelled = false

    const fireNotification = async () => {
      try {
        // Pede permissão na primeira vez; negada/indisponível = só banner, sem erro
        let permission = Notification.permission
        if (permission === 'default') {
          permission = await Notification.requestPermission()
        }
        if (cancelled || permission !== 'granted') return

        // Mesma persistência de 4h (chave separada da do banner)
        let lastNotified = 0
        try {
          lastNotified = Number(localStorage.getItem(notifKeyFor(userId)) || '0') || 0
        } catch {
          lastNotified = 0
        }
        if (Date.now() - lastNotified < SNOOZE_MS) return

        try {
          localStorage.setItem(notifKeyFor(userId), String(Date.now()))
        } catch {
          /* segue sem persistir */
        }

        const notification = new Notification('Tarefas disponíveis no seu setor', {
          body: `Há ${count} tarefa(s) sem responsável aguardando alguém para assumir. Abra o InFlow para ver.`,
          icon: '/favicon.ico',
          tag: 'inflow-unassigned-tasks', // evita notificações duplicadas
        })

        notification.onclick = () => {
          try {
            window.focus()
          } catch {
            /* ignore */
          }
          onGoToArea()
          notification.close()
        }
      } catch {
        /* Notification API indisponível/bloqueada: segue só com o banner */
      }
    }

    // Pequeno atraso para dar tempo do quadro carregar antes de pedir permissão
    const t = window.setTimeout(fireNotification, 1500)
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
  }, [userId, count, onGoToArea, dismissed])

  if (count === 0) return null
  if (isSnoozed || dismissed) return null

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onGoToArea}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onGoToArea()
      }}
      className="relative overflow-hidden rounded-2xl bg-[#161922] border-2 border-[#D4AF37]/60 shadow-lg cursor-pointer transition-all hover:border-[#D4AF37] hover:shadow-xl group"
      title="Clique para ir até a área Tarefas Sem Responsável"
    >
      {/* Faixa superior dourada pulsante, no padrão dos alertas do radar */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 via-[#D4AF37] to-amber-300 animate-pulse" />

      <div className="flex items-center gap-3 p-3.5">
        <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
          <UserX className="w-5 h-5 text-[#D4AF37]" />
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2 flex-wrap">
            Tarefas disponíveis no seu setor
            <span className="w-5 h-5 rounded-full bg-[#D4AF37] text-[#0B0C11] text-[11px] font-black flex items-center justify-center shrink-0">
              {count}
            </span>
          </p>
          <p className="text-[11px] text-[#64748B]">
            Há {count === 1 ? '1 tarefa' : `${count} tarefas`} sem responsável aguardando alguém
            para assumir. Clique para ver.
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            snooze()
          }}
          className="p-1.5 rounded-lg text-[#64748B] hover:text-white hover:bg-[#D4AF37]/15 transition-colors shrink-0"
          title="Fechar (o alerta volta em 4 horas)"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
