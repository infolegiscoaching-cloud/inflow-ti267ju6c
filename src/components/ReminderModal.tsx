import React, { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/context/AuthContext'
import { appointmentService } from '@/services/dataService'
import { toast } from '@/hooks/use-toast'
import { useSpeechToText } from '@/hooks/use-speech-to-text'
import { soundNotifier } from '@/lib/soundNotifier'
import type { AppointmentUrgency } from '@/types'
import {
  Loader2,
  Mic,
  MicOff,
  Volume2,
  AlertTriangle,
  Sparkles,
  Flame,
  AlertCircle,
  Bell,
  Check,
  Send,
} from 'lucide-react'

interface ReminderModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  initialUrgency?: AppointmentUrgency
}

const URGENCY_OPTIONS: {
  value: AppointmentUrgency
  label: string
  icon: any
  desc: string
  activeBorder: string
  activeBg: string
  textColor: string
  badgeBg: string
}[] = [
  {
    value: 'Pouco Urgente',
    label: 'Pouco Urgente',
    icon: Sparkles,
    desc: 'Demandas do dia a dia e rotina',
    activeBorder: 'border-sky-500 ring-2 ring-sky-200',
    activeBg: 'bg-sky-50/70',
    textColor: 'text-sky-700',
    badgeBg: 'bg-sky-100 text-sky-800 border-sky-300',
  },
  {
    value: 'Urgente',
    label: 'Urgente',
    icon: AlertCircle,
    desc: 'Prioridade alta para o setor',
    activeBorder: 'border-amber-500 ring-2 ring-amber-200',
    activeBg: 'bg-amber-50/70',
    textColor: 'text-amber-700',
    badgeBg: 'bg-amber-100 text-amber-800 border-amber-300',
  },
  {
    value: 'Extremamente Urgente',
    label: 'Extremamente Urgente',
    icon: Flame,
    desc: 'Dispara alerta imediato para a equipe',
    activeBorder: 'border-rose-500 ring-2 ring-rose-200',
    activeBg: 'bg-rose-50/70',
    textColor: 'text-rose-700',
    badgeBg: 'bg-rose-100 text-rose-800 border-rose-300',
  },
]

export const ReminderModal: React.FC<ReminderModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialUrgency = 'Pouco Urgente',
}) => {
  const { currentUser, allSectors } = useAuth()
  const [text, setText] = useState('')
  const [urgency, setUrgency] = useState<AppointmentUrgency>(initialUrgency)
  const [loading, setLoading] = useState(false)

  // Speech to text hook for reminder dictation
  const {
    isListening,
    isSupported,
    startListening,
    stopListening,
    toggleListening,
    interimTranscript,
  } = useSpeechToText({
    lang: 'pt-BR',
    continuous: true,
    interimResults: true,
    onResult: (resultText, isFinal) => {
      if (isFinal) {
        setText((prev) => {
          if (!prev.trim()) return resultText
          const separator = prev.endsWith('.') || prev.endsWith('\n') ? ' ' : '. '
          return `${prev}${separator}${resultText}`
        })
      }
    },
    onError: (err) => {
      toast({
        title: 'Reconhecimento de Voz',
        description: err,
        variant: 'destructive',
      })
    },
  })

  useEffect(() => {
    if (isOpen) {
      setText('')
      setUrgency(initialUrgency)
    } else {
      if (isListening) {
        stopListening()
      }
    }
  }, [isOpen, initialUrgency])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanText = text.trim()
    if (!cleanText) {
      toast({
        title: 'Texto obrigatório',
        description: 'Por favor, digite ou dite o conteúdo do lembrete.',
        variant: 'destructive',
      })
      return
    }

    if (isListening) {
      stopListening()
    }

    setLoading(true)
    try {
      const now = new Date()
      const dateIso =
        now.toISOString().substring(0, 10) + 'T12:00:00Z'.replace('T', ' ').substring(0, 19) + 'Z'
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes(),
      ).padStart(2, '0')}`

      await appointmentService.create({
        title: cleanText,
        description: '',
        assignee: currentUser?.id || undefined,
        created_by: currentUser?.id || undefined,
        item_type: 'lembrete',
        date: dateIso,
        time: timeStr,
        urgency,
        sector: currentUser?.sector || (allSectors[0]?.name ?? 'Gestão'),
      })

      if (urgency === 'Extremamente Urgente') {
        soundNotifier.playUrgentAlert()
        toast({
          title: '🚨 Lembrete Extremamente Urgente Criado!',
          description: `Alerta imediato disparado para a equipe autorizada.`,
          variant: 'destructive',
        })
      } else {
        soundNotifier.playChime()
        toast({
          title: 'Lembrete criado!',
          description: `Adicionado à coluna "${urgency}".`,
        })
      }

      onSuccess()
      onClose()
    } catch (err: any) {
      console.error('Error creating reminder:', err)
      toast({
        title: 'Erro ao criar lembrete',
        description: err?.message || 'Falha ao salvar o lembrete.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px] bg-white border-slate-200 p-0 overflow-hidden shadow-2xl">
        {/* Minimalist Header */}
        <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-indigo-600 p-5 text-white">
          <DialogHeader className="text-left space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-white/20 backdrop-blur-xs text-white">
                <Bell className="w-4 h-4" />
              </span>
              <DialogTitle className="text-lg font-bold text-white tracking-tight">
                Novo Lembrete Rápido
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-amber-100/90 leading-relaxed">
              Captura imediata sem burocracia. O responsável é registrado automaticamente como{' '}
              <strong className="text-white underline">{currentUser?.name || 'Você'}</strong>.
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Text Field with Voice Recognition */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label
                htmlFor="reminder-text"
                className="text-xs font-bold uppercase tracking-wider text-slate-700"
              >
                O que você precisa lembrar? <span className="text-rose-500">*</span>
              </Label>

              {/* Voice button */}
              {isSupported ? (
                <Button
                  type="button"
                  size="sm"
                  variant={isListening ? 'destructive' : 'outline'}
                  onClick={toggleListening}
                  className={`h-7 px-2.5 text-xs gap-1.5 transition-all shadow-xs ${
                    isListening
                      ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
                      : 'border-amber-300 text-amber-800 bg-amber-50/50 hover:bg-amber-100 hover:text-amber-900'
                  }`}
                  title={isListening ? 'Parar gravação' : 'Ditar lembrete por voz'}
                >
                  {isListening ? (
                    <>
                      <MicOff className="w-3.5 h-3.5" />
                      <span>Parar gravação</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5 text-amber-700" />
                      <span>Gravar por Voz</span>
                    </>
                  )}
                </Button>
              ) : (
                <span className="text-[11px] text-amber-600 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  Voz indisponível
                </span>
              )}
            </div>

            <div className="relative">
              <Textarea
                id="reminder-text"
                rows={4}
                placeholder={
                  isListening
                    ? 'Fale agora no microfone... Estamos transcrevendo seu lembrete...'
                    : 'Ex: Ligar para o fornecedor sobre o prazo de entrega antes do meio-dia...'
                }
                value={text}
                onChange={(e) => setText(e.target.value)}
                autoFocus
                className={`resize-none border-slate-300 focus-visible:ring-amber-500 text-sm leading-relaxed transition-all ${
                  isListening ? 'border-rose-400 bg-rose-50/30 ring-2 ring-rose-300' : ''
                }`}
              />
            </div>

            {/* Live voice feedback */}
            {isListening && interimTranscript && (
              <div className="flex items-center gap-2 p-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 animate-fade-in">
                <Volume2 className="w-3.5 h-3.5 text-rose-600 shrink-0 animate-pulse" />
                <div className="truncate">
                  <span className="font-semibold text-rose-700">Ouvindo: </span>
                  <span className="italic">"{interimTranscript}"</span>
                </div>
              </div>
            )}
          </div>

          {/* Urgency Selector Cards */}
          <div className="space-y-2 pt-1">
            <Label className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Nível de Urgência
            </Label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {URGENCY_OPTIONS.map((opt) => {
                const Icon = opt.icon
                const isSelected = urgency === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setUrgency(opt.value)}
                    className={`flex flex-col text-left p-2.5 rounded-xl border transition-all text-xs relative ${
                      isSelected
                        ? `${opt.activeBorder} ${opt.activeBg} shadow-sm`
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <div className="flex items-center gap-1.5 font-bold">
                        <Icon className={`w-4 h-4 ${opt.textColor}`} />
                        <span className="text-slate-800 text-[12px]">{opt.label}</span>
                      </div>
                      {isSelected && (
                        <span className="w-4 h-4 rounded-full bg-slate-900 text-white flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 leading-tight">{opt.desc}</span>
                  </button>
                )
              })}
            </div>
            {urgency === 'Extremamente Urgente' && (
              <p className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-2 flex items-center gap-1.5 font-medium animate-fade-in">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Ao salvar, emitirá um alerta visual e sonoro em tempo real para todos os colegas com
                acesso a este setor.
              </p>
            )}
          </div>

          {/* Minimalist Footer */}
          <DialogFooter className="pt-3 border-t border-slate-100 flex flex-row items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={loading}
              className="border-slate-300 text-slate-700 text-xs h-9 px-3"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={loading || !text.trim()}
              className="bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs h-9 px-4 gap-1.5 shadow-sm"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              Salvar Lembrete
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
