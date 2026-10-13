import React, { useEffect, useRef, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  GraduationCap,
  Trophy,
  Target,
  Flame,
  Star,
  Play,
  CheckCircle2,
  Lock,
  XCircle,
  Sparkles,
  Loader2,
  ChevronRight,
  Medal,
  Award,
} from 'lucide-react'
// ARQUIVO DESCARTADO: substituído pelo LearningModule unificado (agente Skip). Não importado — remoção segura.
// @ts-nocheck
export {}

// ---------- tipos ----------
interface Quiz {
  id: string
  question: string
  options: string[]
  correct_index: number
  explanation: string
}

interface Lesson {
  id: string
  title: string
  description: string
  video_id: string
  material: string
  order: number
  points: number
  status: string
}

interface Track {
  id: string
  title: string
  description: string
  emoji: string
  color: string
  status: string
}

interface Prog {
  id: string
  user: string
  lesson: string
  track: string
  status: string
  quiz_score: number
  quiz_total: number
  attempts: number
  points_earned: number
}

interface RankRow {
  user: string
  name: string
  points: number
  lessons: number
  level: string
  position: number
}

interface Achievement {
  id: string
  user: string
  type: string
  label: string
  emoji: string
  points_bonus: number
}

const COLORS: Record<string, { grad: string; text: string; border: string; soft: string }> = {
  indigo: {
    grad: 'from-indigo-600 to-violet-600',
    text: 'text-indigo-400',
    border: 'border-indigo-500/40',
    soft: 'bg-indigo-500/10',
  },
  emerald: {
    grad: 'from-emerald-600 to-teal-600',
    text: 'text-emerald-400',
    border: 'border-emerald-500/40',
    soft: 'bg-emerald-500/10',
  },
  rose: {
    grad: 'from-rose-600 to-pink-600',
    text: 'text-rose-400',
    border: 'border-rose-500/40',
    soft: 'bg-rose-500/10',
  },
  amber: {
    grad: 'from-amber-600 to-orange-600',
    text: 'text-amber-400',
    border: 'border-amber-500/40',
    soft: 'bg-amber-500/10',
  },
  sky: {
    grad: 'from-sky-600 to-blue-600',
    text: 'text-sky-400',
    border: 'border-sky-500/40',
    soft: 'bg-sky-500/10',
  },
  violet: {
    grad: 'from-violet-600 to-purple-600',
    text: 'text-violet-400',
    border: 'border-violet-500/40',
    soft: 'bg-violet-500/10',
  },
}

// ---------- player YouTube com detecção de término ----------
function LessonPlayer({ videoId, onEnded }: { videoId: string; onEnded: () => void }) {
  const endedRef = useRef(false)
  const [watched, setWatched] = useState(false)

  useEffect(() => {
    const w = window as unknown as {
      YT?: {
        Player: new (el: string, opts: Record<string, unknown>) => { destroy: () => void }
      }
      onYouTubeIframeAPIReady?: () => void
    }
    let player: { destroy: () => void } | null = null
    let destroyed = false
    let tries = 0

    const markWatched = () => {
      if (endedRef.current) return
      endedRef.current = true
      setWatched(true)
      onEnded()
    }

    const tryCreate = () => {
      if (destroyed) return
      if (!(w.YT && w.YT.Player)) return
      player = new w.YT.Player('lms-yt-player', {
        videoId: videoId,
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
        events: {
          onStateChange: (ev: { data: number }) => {
            if (ev.data === 0) markWatched() // 0 = ended
          },
        },
      })
    }

    if (!(w as { YT?: unknown }).YT) {
      const tag = document.createElement('script')
      tag.src = 'https://www.youtube.com/iframe_api'
      document.head.appendChild(tag)
    }

    const iv = setInterval(() => {
      tries++
      if (w.YT && w.YT.Player) {
        clearInterval(iv)
        tryCreate()
      } else if (tries > 40) {
        clearInterval(iv)
      }
    }, 500)

    return () => {
      destroyed = true
      clearInterval(iv)
      try {
        player?.destroy()
      } catch (_) {
        /* noop */
      }
    }
  }, [videoId, onEnded])

  return (
    <div className="space-y-3">
      <div className="aspect-video w-full rounded-xl overflow-hidden bg-black border border-slate-700">
        <div id="lms-yt-player" className="w-full h-full" />
      </div>
      {watched && (
        <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
          <CheckCircle2 className="w-4 h-4" /> Vídeo assistido até o final — quiz liberado!
        </div>
      )}
    </div>
  )
}

// ---------- quiz ----------
function QuizTaker({
  lessonId,
  passed,
  onResult,
}: {
  lessonId: string
  passed: boolean
  onResult: (r: {
    percent: number
    passed: boolean
    points: number
    total_points: number
    new_achievements: { label: string; emoji: string; bonus: number }[]
  }) => void
}) {
  const [quizzes, setQuizzes] = useState<Quiz[]>([])
  const [answers, setAnswers] = useState<number[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<{
    percent: number
    passed: boolean
    points: number
    total_points: number
    new_achievements: { label: string; emoji: string; bonus: number }[]
  } | null>(null)

  useEffect(() => {
    let on = true
    pb.collection('lms_quizzes')
      .getFullList({ filter: `lesson = "${lessonId}"`, sort: 'created' })
      .then((qs: unknown[]) => {
        if (!on) return
        const list = (qs as Record<string, unknown>[]).map((q) => ({
          id: String(q.id),
          question: String(q.question || ''),
          options: (q.options as string[]) || [],
          correct_index: Number(q.correct_index || 0),
          explanation: String(q.explanation || ''),
        }))
        setQuizzes(list)
        setAnswers(new Array(list.length).fill(-1))
      })
      .catch(() => {})
    return () => {
      on = false
    }
  }, [lessonId])

  const submit = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      const res = (await pb.send('/backend/v1/lms/quiz-submit', {
        method: 'POST',
        body: { lesson_id: lessonId, answers },
      })) as {
        ok: boolean
        percent: number
        passed: boolean
        points: number
        total_points: number
        new_achievements: { label: string; emoji: string; bonus: number }[]
      }
      setResult(res)
      onResult(res)
    } catch (_) {
      /* noop */
    } finally {
      setSubmitting(false)
    }
  }

  if (quizzes.length === 0) {
    return <div className="text-xs text-slate-400">Carregando quiz…</div>
  }

  if (result) {
    return (
      <div className="space-y-4">
        <div
          className={`rounded-xl border p-4 text-center ${
            result.passed
              ? 'border-emerald-500/40 bg-emerald-500/10'
              : 'border-rose-500/40 bg-rose-500/10'
          }`}
        >
          {result.passed ? (
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
          ) : (
            <XCircle className="w-10 h-10 text-rose-400 mx-auto mb-2" />
          )}
          <p className="text-lg font-bold text-white">
            {result.percent}% — {result.passed ? 'Lição CUMPRIDA! 🎉' : 'Não foi dessa vez'}
          </p>
          <p className="text-xs text-slate-300 mt-1">
            {result.passed
              ? `+${result.points} pontos · Total: ${result.total_points}`
              : 'Você precisa de 70% para cumprir a lição. Revise o vídeo e tente de novo!'}
          </p>
        </div>
        {result.new_achievements && result.new_achievements.length > 0 && (
          <div className="space-y-2">
            {result.new_achievements.map((a, i) => (
              <div
                key={i}
                className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2"
              >
                <span className="text-xl">{a.emoji}</span>
                <div className="flex-1">
                  <p className="text-sm font-bold text-amber-300">
                    Conquista desbloqueada: {a.label}
                  </p>
                  <p className="text-[11px] text-amber-200/70">+{a.bonus} pontos de bônus</p>
                </div>
                <Sparkles className="w-4 h-4 text-amber-400" />
              </div>
            ))}
          </div>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setResult(null)
            setAnswers(new Array(quizzes.length).fill(-1))
          }}
        >
          Refazer quiz
        </Button>
      </div>
    )
  }

  const allAnswered = answers.every((a) => a >= 0)

  return (
    <div className="space-y-4">
      {quizzes.map((q, qi) => (
        <div
          key={q.id}
          className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 space-y-3"
        >
          <p className="text-sm font-semibold text-white">
            {qi + 1}. {q.question}
          </p>
          <div className="space-y-2">
            {q.options.map((opt, oi) => (
              <button
                key={oi}
                type="button"
                onClick={() => {
                  const na = [...answers]
                  na[qi] = oi
                  setAnswers(na)
                }}
                className={`w-full text-left text-xs rounded-lg border px-3 py-2 transition-all ${
                  answers[qi] === oi
                    ? 'border-indigo-500 bg-indigo-500/20 text-white font-semibold'
                    : 'border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                {String.fromCharCode(65 + oi)}) {opt}
              </button>
            ))}
          </div>
        </div>
      ))}
      <Button
        className="w-full bg-indigo-600 hover:bg-indigo-700"
        disabled={!allAnswered || submitting}
        onClick={submit}
      >
        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Target className="w-4 h-4" />}
        {allAnswered ? 'Enviar respostas' : 'Responda todas as questões'}
      </Button>
      {passed && (
        <p className="text-[11px] text-emerald-400/80 text-center">
          Você já cumpriu esta lição — refazer não remove pontos.
        </p>
      )}
    </div>
  )
}

// ---------- módulo principal ----------
export function LmsModule() {
  const { currentUser, isGestor } = useAuth() as unknown as {
    currentUser: { id: string; name: string; role: string; sector: string } | null
    isGestor: boolean
  }
  const { toast } = useToast()
  const [view, setView] = useState<'tracks' | 'ranking'>('tracks')
  const [tracks, setTracks] = useState<Track[]>([])
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [progress, setProgress] = useState<Prog[]>([])
  const [achievements, setAchievements] = useState<Achievement[]>([])
  const [ranking, setRanking] = useState<RankRow[]>([])
  const [loading, setLoading] = useState(true)
  const [openTrack, setOpenTrack] = useState<Track | null>(null)
  const [openLesson, setOpenLesson] = useState<Lesson | null>(null)
  const [showMaterial, setShowMaterial] = useState(false)
  const [watched, setWatched] = useState(false)
  const [quizPassed, setQuizPassed] = useState(false)
  const [myPoints, setMyPoints] = useState(0)

  const loadAll = async () => {
    setLoading(true)
    try {
      const [ts, ls, ps, ach] = await Promise.all([
        pb.collection('lms_tracks').getFullList({ sort: 'created' }),
        pb.collection('lms_lessons').getFullList({ sort: 'order' }),
        pb.collection('lms_progress').getFullList({ sort: '-updated' }),
        pb.collection('lms_achievements').getFullList({ sort: '-created' }),
      ])
      setTracks(ts as unknown as Track[])
      setLessons(ls as unknown as Lesson[])
      setProgress(ps as unknown as Prog[])
      setAchievements(ach as unknown as Achievement[])
    } catch (_) {
      /* noop */
    } finally {
      setLoading(false)
    }
  }

  const loadRanking = async () => {
    try {
      const res = (await pb.send('/backend/v1/lms/ranking', {
        method: 'GET',
      })) as { ok: boolean; items: RankRow[] }
      setRanking(res.items || [])
    } catch (_) {
      /* noop */
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  useEffect(() => {
    if (view === 'ranking') loadRanking()
  }, [view])

  // pontos do usuário = soma de progresso + conquistas
  useEffect(() => {
    if (!currentUser) return
    let pts = 0
    for (const p of progress) {
      if (p.user === currentUser.id) pts += p.points_earned || 0
    }
    for (const a of achievements) {
      if (a.user === currentUser.id) pts += a.points_bonus || 0
    }
    setMyPoints(pts)
  }, [progress, achievements, currentUser])

  const trackLessons = (trackId: string) =>
    lessons
      .filter((l) => l.order !== undefined)
      .filter(
        (l) =>
          (l as unknown as { track: string }).track === trackId ||
          (l as unknown as { expand?: { track?: { id: string } } }).expand?.track?.id === trackId,
      )
      .sort((a, b) => a.order - b.order)

  const lessonStatus = (
    lessonId: string,
  ): 'concluida' | 'reprovada' | 'iniciada' | 'nao_iniciada' => {
    if (!currentUser) return 'nao_iniciada'
    const p = progress.find((x) => x.user === currentUser.id && x.lesson === lessonId)
    if (!p) return 'nao_iniciada'
    return (p.status as 'concluida' | 'reprovada' | 'iniciada') || 'iniciada'
  }

  const trackPct = (trackId: string) => {
    const ls = trackLessons(trackId).filter((l) => l.status === 'ativa')
    if (!ls.length) return 0
    let done = 0
    for (const l of ls) if (lessonStatus(l.id) === 'concluida') done++
    return Math.round((done / ls.length) * 100)
  }

  const trackPoints = (trackId: string) =>
    trackLessons(trackId).reduce((s, l) => s + (l.points || 0), 0)

  const openLessonFn = (l: Lesson) => {
    const st = lessonStatus(l.id)
    // sequência: só permite se as anteriores estiverem cumpridas
    const ls = openTrack ? trackLessons(openTrack.id) : []
    const idx = ls.findIndex((x) => x.id === l.id)
    if (idx > 0) {
      const prev = ls[idx - 1]
      if (lessonStatus(prev.id) !== 'concluida') {
        toast({
          title: '🔒 Lição bloqueada',
          description: `Cumpra "${prev.title}" primeiro — a trilha é em sequência!`,
          variant: 'destructive',
        })
        return
      }
    }
    setWatched(st === 'concluida')
    setQuizPassed(st === 'concluida')
    setShowMaterial(false)
    setOpenLesson(l)
  }

  const myAchievements = achievements.filter((a) => currentUser && a.user === currentUser.id)
  const totalLessons = lessons.filter((l) => l.status === 'ativa').length
  const myDone = progress.filter(
    (p) => currentUser && p.user === currentUser.id && p.status === 'concluida',
  ).length

  return (
    <div className="space-y-5">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center">
            <GraduationCap className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white flex items-center gap-2">
              Trilha de Aprendizagem
              <span className="text-[9px] font-bold px-1.5 py-0.5 bg-amber-500/20 text-amber-300 rounded border border-amber-500/30 uppercase">
                Gamificada
              </span>
            </h1>
            <p className="text-xs text-slate-400">
              Cursos em sequência · quiz · pontos · conquistas · ranking
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1.5">
            <Star className="w-4 h-4 text-amber-400" />
            <span className="text-sm font-bold text-amber-300">{myPoints}</span>
            <span className="text-[10px] text-amber-200/70">pontos</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span className="text-sm font-bold text-emerald-300">
              {myDone}/{totalLessons}
            </span>
            <span className="text-[10px] text-emerald-200/70">lições</span>
          </div>
        </div>
      </div>

      {/* conquistas */}
      {myAchievements.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {myAchievements.map((a) => (
            <div
              key={a.id}
              className="flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1"
            >
              <span>{a.emoji}</span>
              <span className="text-[11px] font-medium text-amber-200">{a.label}</span>
              {a.points_bonus > 0 && (
                <span className="text-[10px] text-amber-400">+{a.points_bonus}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* tabs */}
      <div className="flex gap-2">
        <Button
          size="sm"
          variant={view === 'tracks' ? 'default' : 'outline'}
          className={view === 'tracks' ? 'bg-amber-600 hover:bg-amber-700' : ''}
          onClick={() => setView('tracks')}
        >
          <GraduationCap className="w-4 h-4" /> Minhas trilhas
        </Button>
        <Button
          size="sm"
          variant={view === 'ranking' ? 'default' : 'outline'}
          className={view === 'ranking' ? 'bg-amber-600 hover:bg-amber-700' : ''}
          onClick={() => setView('ranking')}
        >
          <Trophy className="w-4 h-4" /> Ranking
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
        </div>
      ) : view === 'tracks' ? (
        <div className="space-y-4">
          {tracks.filter((t) => t.status === 'ativa').length === 0 && (
            <div className="rounded-2xl border border-slate-700 bg-slate-900/60 p-8 text-center">
              <GraduationCap className="w-10 h-10 text-slate-500 mx-auto mb-3" />
              <p className="text-sm text-slate-300 font-medium">Nenhuma trilha ativa ainda</p>
              <p className="text-xs text-slate-500 mt-1">
                {isGestor
                  ? 'Crie a primeira trilha pelo botão "+ Nova trilha"'
                  : 'Aguarde o gestor publicar as trilhas 🎯'}
              </p>
            </div>
          )}
          {tracks
            .filter((t) => t.status === 'ativa')
            .map((t) => {
              const c = COLORS[t.color] || COLORS.indigo
              const pct = trackPct(t.id)
              const ls = trackLessons(t.id).filter((l) => l.status === 'ativa')
              const doneCount = ls.filter((l) => lessonStatus(l.id) === 'concluida').length
              const complete = ls.length > 0 && doneCount === ls.length
              return (
                <div
                  key={t.id}
                  className={`rounded-2xl border ${c.border} bg-slate-900/60 overflow-hidden`}
                >
                  <button
                    type="button"
                    className="w-full text-left p-4"
                    onClick={() => {
                      setOpenTrack(openTrack?.id === t.id ? null : t)
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-11 h-11 rounded-xl bg-gradient-to-br ${c.grad} flex items-center justify-center text-xl shrink-0`}
                      >
                        {t.emoji || '🎯'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold text-white">{t.title}</p>
                          {complete && (
                            <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[9px]">
                              🏆 CONCLUÍDA
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 truncate">{t.description || '—'}</p>
                        <div className="flex items-center gap-2 mt-1.5">
                          <span className="text-[10px] text-slate-500">
                            {ls.length} lições · {trackPoints(t.id)} pts
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`text-lg font-bold ${
                            pct === 100 ? 'text-emerald-400' : c.text
                          }`}
                        >
                          {pct}%
                        </p>
                        <ChevronRight className="w-4 h-4 text-slate-500 ml-auto" />
                      </div>
                    </div>
                    <Progress value={pct} className="h-1.5 mt-3 bg-slate-800" />
                  </button>

                  {openTrack?.id === t.id && (
                    <div className="border-t border-slate-800 p-4 space-y-2 bg-slate-950/40">
                      {ls.map((l, idx) => {
                        const st = lessonStatus(l.id)
                        const locked = idx > 0 && lessonStatus(ls[idx - 1].id) !== 'concluida'
                        return (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => openLessonFn(l)}
                            className={`w-full flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all ${
                              st === 'concluida'
                                ? 'border-emerald-500/40 bg-emerald-500/10'
                                : locked
                                  ? 'border-slate-800 bg-slate-900/80 opacity-60'
                                  : 'border-slate-700 bg-slate-900 hover:border-slate-500'
                            }`}
                          >
                            <span
                              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                st === 'concluida'
                                  ? 'bg-emerald-500 text-white'
                                  : locked
                                    ? 'bg-slate-800 text-slate-500'
                                    : 'bg-slate-700 text-white'
                              }`}
                            >
                              {st === 'concluida' ? (
                                <CheckCircle2 className="w-4 h-4" />
                              ) : locked ? (
                                <Lock className="w-3.5 h-3.5" />
                              ) : (
                                idx + 1
                              )}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-white truncate">{l.title}</p>
                              {l.description && (
                                <p className="text-[11px] text-slate-400 truncate">
                                  {l.description}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {st === 'reprovada' && (
                                <Badge className="bg-rose-500/20 text-rose-300 border-rose-500/40 text-[9px]">
                                  Reprovada
                                </Badge>
                              )}
                              <span className="flex items-center gap-1 text-[10px] text-amber-400">
                                <Star className="w-3 h-3" /> {l.points}
                              </span>
                              <Play className="w-3.5 h-3.5 text-slate-400" />
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-700 bg-slate-900/60 overflow-hidden">
          <div className="p-4 border-b border-slate-800">
            <p className="text-sm font-bold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" /> Ranking geral
            </p>
            <p className="text-[11px] text-slate-500">Bronze 0-99 · Prata 100-249 · Ouro 250+</p>
          </div>
          <div className="divide-y divide-slate-800">
            {ranking.map((r) => (
              <div
                key={r.user}
                className={`flex items-center gap-3 px-4 py-3 ${
                  currentUser && r.user === currentUser.id ? 'bg-amber-500/5' : ''
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                    r.position === 1
                      ? 'bg-amber-400 text-slate-950'
                      : r.position === 2
                        ? 'bg-slate-300 text-slate-950'
                        : r.position === 3
                          ? 'bg-orange-700 text-white'
                          : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {r.position === 1
                    ? '🥇'
                    : r.position === 2
                      ? '🥈'
                      : r.position === 3
                        ? '🥉'
                        : r.position}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {r.name}
                    {currentUser && r.user === currentUser.id && (
                      <span className="text-[10px] text-amber-400 ml-1">(você)</span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500">{r.lessons} lições cumpridas</p>
                </div>
                <Badge
                  className={`text-[9px] ${
                    r.level === 'Ouro'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : r.level === 'Prata'
                        ? 'bg-slate-400/20 text-slate-200 border-slate-400/40'
                        : 'bg-orange-800/30 text-orange-300 border-orange-700/40'
                  }`}
                >
                  {r.level}
                </Badge>
                <span className="text-sm font-bold text-amber-300 shrink-0 w-14 text-right">
                  {r.points} pts
                </span>
              </div>
            ))}
            {ranking.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500">
                Ninguém pontuou ainda — seja o primeiro! 🚀
              </div>
            )}
          </div>
        </div>
      )}

      {/* modal da lição */}
      <Dialog open={!!openLesson} onOpenChange={(o) => !o && setOpenLesson(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-slate-950 border-slate-700">
          <DialogHeader>
            <DialogTitle className="text-white text-base pr-8">
              {openLesson?.title}
              {openLesson && (
                <span className="ml-2 text-[10px] font-bold text-amber-400">
                  {openLesson.points} pts
                </span>
              )}
            </DialogTitle>
          </DialogHeader>
          {openLesson && (
            <div className="space-y-4">
              {openLesson.description && (
                <p className="text-xs text-slate-400">{openLesson.description}</p>
              )}
              {openLesson.video_id ? (
                <LessonPlayer videoId={openLesson.video_id} onEnded={() => setWatched(true)} />
              ) : (
                <div className="rounded-xl border border-slate-700 bg-slate-900 p-4 text-xs text-slate-400">
                  Lição sem vídeo — estude o material abaixo e vá direto pro quiz.
                </div>
              )}
              {openLesson.material && (
                <div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowMaterial(!showMaterial)}
                  >
                    📄 {showMaterial ? 'Esconder' : 'Ver'} material de apoio
                  </Button>
                  {showMaterial && (
                    <div className="mt-2 max-h-72 overflow-y-auto rounded-xl border border-slate-700 bg-slate-900/80 p-4 text-xs text-slate-300 whitespace-pre-wrap">
                      {openLesson.material}
                    </div>
                  )}
                </div>
              )}
              <div className="border-t border-slate-800 pt-4">
                <p className="text-sm font-bold text-white mb-3 flex items-center gap-2">
                  <Target className="w-4 h-4 text-indigo-400" /> Avaliação da lição
                  {!watched && (
                    <span className="text-[10px] font-normal text-slate-500">
                      (assistindo libera o quiz)
                    </span>
                  )}
                </p>
                <QuizTaker
                  lessonId={openLesson.id}
                  passed={quizPassed}
                  onResult={(r) => {
                    if (r.passed) setQuizPassed(true)
                    setMyPoints(r.total_points)
                    if (r.passed) {
                      toast({
                        title: '🎉 Lição cumprida!',
                        description: `+${r.points} pontos · Total: ${r.total_points}`,
                      })
                    }
                    loadAll()
                    if (view === 'ranking') loadRanking()
                  }}
                />
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
