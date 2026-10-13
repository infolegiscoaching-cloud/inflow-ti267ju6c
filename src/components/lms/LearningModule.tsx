import React, { useEffect, useMemo, useState } from 'react'
import {
  GraduationCap,
  Trophy,
  Star,
  Lock,
  PlayCircle,
  CheckCircle2,
  XCircle,
  Loader2,
  Plus,
  Trash2,
  RefreshCw,
  Sparkles,
  Medal,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/context/AuthContext'
import { lmsService } from '@/services/lmsService'
import { QuizEditorModal } from '@/components/lms/QuizEditorModal'
import type { LmsTrack, LmsLesson, LmsQuizQuestion, LmsProgress, LmsRankingRow } from '@/types'

const COLORS: Record<string, string> = {
  indigo: 'from-indigo-600 to-purple-600',
  emerald: 'from-emerald-600 to-teal-600',
  rose: 'from-rose-600 to-pink-600',
  amber: 'from-amber-500 to-orange-600',
  sky: 'from-sky-600 to-blue-600',
  violet: 'from-violet-600 to-fuchsia-600',
}

type QuizResult = {
  passed: boolean
  score: number
  acertos: number
  total: number
  points_earned: number
  conquistas: string[]
  resultado: {
    question: string
    user_answer: string
    correct: boolean
    correct_answer: string
    explanation?: string
  }[]
}

// ============ Modal do Curso (player + quiz + resultado) ============
function LessonPlayerModal({
  lesson,
  quiz,
  onClose,
  onCompleted,
}: {
  lesson: LmsLesson
  quiz: LmsQuizQuestion[]
  onClose: () => void
  onCompleted: () => void
}) {
  const { toast } = useToast()
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<QuizResult | null>(null)

  const allAnswered = quiz.every((_: LmsQuizQuestion, i: number) => answers[i] !== undefined)

  async function submit() {
    setSubmitting(true)
    try {
      const arr = quiz.map((_: LmsQuizQuestion, i: number) => answers[i] ?? -1)
      const r = (await lmsService.submitLesson(lesson.id, arr)) as QuizResult
      setResult(r)
      if (r.passed) {
        onCompleted()
        toast({
          title: '🎉 Lição concluída!',
          description: r.conquistas.length
            ? r.conquistas.join(' · ')
            : `Você ganhou ${r.points_earned} pontos!`,
        })
      } else {
        toast({
          title: 'Quase lá!',
          description: `Você acertou ${r.acertos} de ${r.total} (${r.score}%). Revise o material e tente de novo.`,
          variant: 'destructive',
        })
      }
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: err?.message || 'Falha ao enviar.',
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-slate-950 border-slate-800 text-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <PlayCircle className="w-5 h-5 text-emerald-400" />
            {lesson.title}
            <Badge
              variant="secondary"
              className="ml-auto bg-amber-500/20 text-amber-300 border-amber-500/30"
            >
              <Star className="w-3 h-3 mr-1" /> {lesson.points} pts
            </Badge>
          </DialogTitle>
        </DialogHeader>

        {lesson.video_id ? (
          <div className="aspect-video w-full rounded-xl overflow-hidden border border-slate-800 bg-black">
            <iframe
              className="w-full h-full"
              src={`https://www.youtube.com/embed/${lesson.video_id}?rel=0&modestbranding=1`}
              title={lesson.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : null}

        {lesson.description ? <p className="text-sm text-slate-300">{lesson.description}</p> : null}

        {result && result.passed ? (
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 space-y-3">
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-lg">
              <CheckCircle2 className="w-6 h-6" /> Aprovado — {result.score}% ({result.acertos}/
              {result.total})
            </div>
            {result.points_earned > 0 ? (
              <div className="flex items-center gap-2 text-amber-300">
                <Star className="w-4 h-4" /> +{result.points_earned} pontos
              </div>
            ) : null}
            {result.conquistas.map((c: string, i: number) => (
              <div key={i} className="flex items-center gap-2 text-yellow-300 text-sm font-medium">
                <Medal className="w-4 h-4" /> {c}
              </div>
            ))}
            <div className="text-sm text-slate-300 space-y-2 pt-2">
              {result.resultado.map((r, i) => (
                <div key={i} className="rounded-lg border border-slate-700 bg-slate-900/60 p-3">
                  <div className="text-xs text-slate-400">Pergunta {i + 1}</div>
                  <div className="text-sm">{r.question}</div>
                  <div
                    className={
                      r.correct ? 'text-emerald-400 text-xs mt-1' : 'text-rose-400 text-xs mt-1'
                    }
                  >
                    {r.correct
                      ? '✓ Você acertou'
                      : `✗ Você respondeu: ${r.user_answer} · Correto: ${r.correct_answer}`}
                  </div>
                  {r.explanation ? (
                    <div className="text-xs text-slate-400 mt-1">💡 {r.explanation}</div>
                  ) : null}
                </div>
              ))}
            </div>
            <Button onClick={onClose} className="w-full bg-emerald-600 hover:bg-emerald-700">
              Continuar
            </Button>
          </div>
        ) : null}

        {result && !result.passed ? (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 space-y-3">
            <div className="flex items-center gap-2 text-rose-300 font-bold text-lg">
              <XCircle className="w-6 h-6" /> Não passou — {result.score}% (mínimo 70%)
            </div>
            <div className="text-sm text-slate-300 space-y-2">
              {result.resultado.map((r, i) => (
                <div key={i} className="rounded-lg border border-slate-700 bg-slate-900/60 p-3">
                  <div className="text-xs text-slate-400">Pergunta {i + 1}</div>
                  <div className="text-sm">{r.question}</div>
                  <div
                    className={
                      r.correct ? 'text-emerald-400 text-xs mt-1' : 'text-rose-400 text-xs mt-1'
                    }
                  >
                    {r.correct
                      ? '✓ Acertou'
                      : `✗ Você: ${r.user_answer} · Correto: ${r.correct_answer}`}
                  </div>
                  {r.explanation ? (
                    <div className="text-xs text-slate-400 mt-1">💡 {r.explanation}</div>
                  ) : null}
                </div>
              ))}
            </div>
            <Button
              onClick={() => setResult(null)}
              className="w-full bg-amber-600 hover:bg-amber-700"
            >
              <RefreshCw className="w-4 h-4 mr-1" /> Tentar novamente
            </Button>
          </div>
        ) : null}

        {!result ? (
          <div className="space-y-4">
            {quiz.length === 0 ? (
              <div className="text-sm text-slate-400">Este curso não tem quiz cadastrado.</div>
            ) : (
              <>
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs text-slate-400">
                  Responda o quiz — precisa de{' '}
                  <span className="text-emerald-400 font-bold">70% ou mais</span> pra concluir o
                  curso.
                </div>
                {quiz.map((q, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3"
                  >
                    <div className="text-sm font-medium">
                      {i + 1}. {q.question}
                    </div>
                    <div className="space-y-2">
                      {q.options.map((opt, oi) => (
                        <button
                          key={oi}
                          type="button"
                          onClick={() => setAnswers((a) => ({ ...a, [i]: oi }))}
                          className={`w-full text-left text-sm rounded-lg border px-3 py-2 transition-all ${
                            answers[i] === oi
                              ? 'border-indigo-500 bg-indigo-500/20 text-white'
                              : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {String.fromCharCode(65 + oi)}. {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <Button
                  onClick={submit}
                  disabled={!allAnswered || submitting}
                  className="w-full bg-emerald-600 hover:bg-emerald-700"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Enviar respostas'}
                </Button>
              </>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

// ============ Modal gestor: criar/editar trilha com lições ============
function TrackEditorModal({
  track,
  onClose,
  onSaved,
}: {
  track?: LmsTrack | null
  onClose: () => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const [title, setTitle] = useState(track?.title || '')
  const [description, setDescription] = useState(track?.description || '')
  const [emoji, setEmoji] = useState(track?.emoji || '🎓')
  const [color, setColor] = useState(track?.color || 'indigo')
  const [saving, setSaving] = useState(false)
  const [lessons, setLessons] = useState<{ title: string; video_id: string; points: number }[]>(
    track?.lessons?.map((l: LmsLesson) => ({
      title: l.title,
      video_id: l.video_id || '',
      points: l.points,
    })) || [],
  )

  async function save() {
    if (!title.trim()) {
      toast({ title: 'Dê um nome à trilha', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      let trackId = track?.id
      if (trackId) {
        await lmsService.updateTrack(trackId, { title, description, emoji, color })
      } else {
        const t: any = await lmsService.createTrack({
          title,
          description,
          emoji,
          color,
          status: 'ativa',
        })
        trackId = t.id
      }
      for (let i = 0; i < lessons.length; i++) {
        const l = lessons[i]
        if (!l.title.trim()) continue
        await lmsService.createLesson({
          track: trackId,
          title: l.title,
          video_id: l.video_id || undefined,
          video_url: l.video_id ? `https://www.youtube.com/watch?v=${l.video_id}` : undefined,
          order: i + 1,
          points: l.points || 50,
          status: 'ativa',
        })
      }
      onSaved()
      toast({ title: 'Trilha salva!', description: 'Ela já aparece pra toda a equipe.' })
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: err?.message || 'Falha ao salvar.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-slate-950 border-slate-800 text-white">
        <DialogHeader>
          <DialogTitle>{track ? 'Editar trilha' : 'Nova trilha de aprendizagem'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Emoji</Label>
              <Input value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} />
            </div>
            <div className="col-span-2 space-y-1">
              <Label>Nome da trilha</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Onboarding Fiscal"
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Descrição</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>
          <div className="space-y-1">
            <Label>Cor do card</Label>
            <Select value={color} onValueChange={setColor}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="indigo">Indigo</SelectItem>
                <SelectItem value="emerald">Verde</SelectItem>
                <SelectItem value="rose">Rosa</SelectItem>
                <SelectItem value="amber">Âmbar</SelectItem>
                <SelectItem value="sky">Azul</SelectItem>
                <SelectItem value="violet">Violeta</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Lições (em sequência)</Label>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setLessons((ls) => [...ls, { title: '', video_id: '', points: 50 }])}
              >
                <Plus className="w-3 h-3 mr-1" /> Lição
              </Button>
            </div>
            {lessons.map((l, i) => (
              <div
                key={i}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2"
              >
                <div className="flex gap-2 items-center">
                  <span className="text-xs font-bold text-slate-400">#{i + 1}</span>
                  <Input
                    value={l.title}
                    onChange={(e) =>
                      setLessons((ls) =>
                        ls.map((x, xi) => (xi === i ? { ...x, title: e.target.value } : x)),
                      )
                    }
                    placeholder="Título da lição"
                    className="flex-1"
                  />
                  <Input
                    type="number"
                    value={l.points}
                    onChange={(e) =>
                      setLessons((ls) =>
                        ls.map((x, xi) =>
                          xi === i ? { ...x, points: Number(e.target.value) } : x,
                        ),
                      )
                    }
                    className="w-20"
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setLessons((ls) => ls.filter((_, xi) => xi !== i))}
                  >
                    <Trash2 className="w-4 h-4 text-rose-400" />
                  </Button>
                </div>
                <Input
                  value={l.video_id}
                  onChange={(e) =>
                    setLessons((ls) =>
                      ls.map((x, xi) => (xi === i ? { ...x, video_id: e.target.value } : x)),
                    )
                  }
                  placeholder="URL ou ID do vídeo do YouTube (opcional)"
                />
              </div>
            ))}
          </div>

          <Button
            onClick={save}
            disabled={saving}
            className="w-full bg-emerald-600 hover:bg-emerald-700"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Salvar trilha'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ============ Tela principal ============
export function LearningModule() {
  const { currentUser } = useAuth()
  const isAdmin = currentUser?.role === 'gestor'
  const [tracks, setTracks] = useState<LmsTrack[]>([])
  const [progress, setProgress] = useState<LmsProgress[]>([])
  const [ranking, setRanking] = useState<LmsRankingRow[]>([])
  const [loading, setLoading] = useState(true)
  const [openLesson, setOpenLesson] = useState<{
    lesson: LmsLesson
    quiz: LmsQuizQuestion[]
  } | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingTrack, setEditingTrack] = useState<LmsTrack | null>(null)
  const [quizLesson, setQuizLesson] = useState<LmsLesson | null>(null)

  async function load() {
    setLoading(true)
    try {
      const [t, p, r] = await Promise.all([
        lmsService.listTracks(),
        lmsService.getProgress(),
        lmsService.getRanking(),
      ])
      setTracks(t)
      setProgress(p)
      setRanking(r)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  // sequência: lição i só abre se a anterior estiver concluída
  const unlockedUpTo = useMemo(() => {
    const byTrack: Record<string, Set<string>> = {}
    for (const p of progress) {
      if (p.status === 'concluida') {
        byTrack[p.track] = byTrack[p.track] || new Set()
        byTrack[p.track].add(p.lesson)
      }
    }
    return byTrack
  }, [progress])

  function isLessonUnlocked(track: LmsTrack, idx: number): boolean {
    if (idx === 0) return true
    const prev = track.lessons?.[idx - 1]
    if (!prev) return true
    return unlockedUpTo[track.id]?.has(prev.id) || false
  }

  async function openLessonModal(lesson: LmsLesson) {
    try {
      const quiz = await lmsService.getQuiz(lesson.id)
      setOpenLesson({ lesson, quiz })
    } catch {
      setOpenLesson({ lesson, quiz: [] })
    }
  }

  const myPoints = progress
    .filter((p) => p.status === 'concluida')
    .reduce((s, p) => s + (p.points_earned || 0), 0)
  const myRank = ranking.findIndex((r) => r.user_id === currentUser?.id) + 1

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Header gamificado */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <GraduationCap className="w-7 h-7 text-emerald-400" /> Trilha de Aprendizagem
          </h1>
          <p className="text-sm text-slate-400">Cursos em sequência com quiz, pontos e ranking</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-center">
            <div className="text-xl font-bold text-amber-300 flex items-center gap-1">
              <Star className="w-4 h-4" /> {myPoints}
            </div>
            <div className="text-[10px] text-amber-200/70 uppercase">meus pontos</div>
          </div>
          <div className="rounded-2xl border border-violet-500/40 bg-violet-500/10 px-4 py-2 text-center">
            <div className="text-xl font-bold text-violet-300">#{myRank || '—'}</div>
            <div className="text-[10px] text-violet-200/70 uppercase">meu ranking</div>
          </div>
          {isAdmin ? (
            <Button
              onClick={() => {
                setEditingTrack(null)
                setEditorOpen(true)
              }}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              <Plus className="w-4 h-4 mr-1" /> Nova trilha
            </Button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
        </div>
      ) : tracks.length === 0 ? (
        <Card className="bg-slate-900 border-slate-800 text-white">
          <CardContent className="py-12 text-center space-y-3">
            <Sparkles className="w-10 h-10 text-emerald-400 mx-auto" />
            <CardTitle className="text-lg">Nenhuma trilha ainda</CardTitle>
            <p className="text-sm text-slate-400">
              {isAdmin
                ? 'Crie a primeira trilha pra equipe.'
                : 'Aguarde — os cursos chegam em breve.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {tracks.map((track) => {
            const total = track.lessons?.length || 0
            const done = (track.lessons || []).filter((l) =>
              unlockedUpTo[track.id]?.has(l.id),
            ).length
            const pct = total ? Math.round((done / total) * 100) : 0
            const totalPts = (track.lessons || []).reduce((s, l) => s + l.points, 0)
            return (
              <Card
                key={track.id}
                className="overflow-hidden bg-slate-900 border-slate-800 text-white"
              >
                <div
                  className={`h-2 w-full bg-gradient-to-r ${COLORS[track.color || 'indigo'] || COLORS.indigo}`}
                />
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <span>{track.emoji || '🎓'}</span> {track.title}
                    <Badge
                      variant="secondary"
                      className="ml-auto bg-amber-500/20 text-amber-300 border-amber-500/30"
                    >
                      <Star className="w-3 h-3 mr-1" /> {totalPts} pts
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {track.description ? (
                    <p className="text-xs text-slate-400 line-clamp-2">{track.description}</p>
                  ) : null}
                  <Progress value={pct} className="h-2" />
                  <div className="text-[11px] text-slate-400">
                    {done}/{total} lições · {pct}%
                  </div>
                  <div className="space-y-1.5 pt-1">
                    {(track.lessons || []).map((lesson, i) => {
                      const unlocked = isLessonUnlocked(track, i)
                      const concluida = unlockedUpTo[track.id]?.has(lesson.id) || false
                      return (
                        <button
                          key={lesson.id}
                          disabled={!unlocked}
                          onClick={() => openLessonModal(lesson)}
                          className={`w-full flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-all ${
                            concluida
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                              : unlocked
                                ? 'border-slate-700 bg-slate-900 text-slate-200 hover:border-indigo-500/60'
                                : 'border-slate-800 bg-slate-950 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {concluida ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : unlocked ? (
                            <PlayCircle className="w-4 h-4 text-indigo-400 shrink-0" />
                          ) : (
                            <Lock className="w-4 h-4 text-slate-600 shrink-0" />
                          )}
                          <span className="flex-1 truncate">
                            {i + 1}. {lesson.title}
                          </span>
                          <span className="text-[10px] text-slate-500">{lesson.points} pts</span>
                        </button>
                      )
                    })}
                  </div>
                </CardContent>
                {isAdmin ? (
                  <div className="px-6 pb-4 flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingTrack(track)
                        setEditorOpen(true)
                      }}
                    >
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const first = (track.lessons || [])[0]
                        if (first) setQuizLesson(first)
                      }}
                    >
                      Quiz da 1ª lição
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        if (!confirm('Excluir trilha e todas as lições?')) return
                        await lmsService.deleteTrack(track.id)
                        load()
                      }}
                    >
                      <Trash2 className="w-4 h-4 text-rose-400" />
                    </Button>
                  </div>
                ) : null}
              </Card>
            )
          })}
        </div>
      )}

      {/* Ranking */}
      {ranking.length > 0 ? (
        <Card className="bg-slate-900 border-slate-800 text-white">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" /> Ranking da Equipe
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {ranking.map((r, i) => (
              <div
                key={r.user_id}
                className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${
                  r.user_id === currentUser?.id
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-slate-800 bg-slate-900/60'
                }`}
              >
                <span className="w-8 text-center text-lg">
                  {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}º`}
                </span>
                <span className="flex-1 text-sm font-medium">{r.name}</span>
                <span className="text-xs text-slate-400">{r.lessons} lições</span>
                <span className="text-sm font-bold text-amber-300">{r.points} pts</span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {editorOpen ? (
        <TrackEditorModal
          track={editingTrack}
          onClose={() => setEditorOpen(false)}
          onSaved={() => {
            setEditorOpen(false)
            load()
          }}
        />
      ) : null}

      {quizLesson ? (
        <QuizEditorModal
          lesson={quizLesson}
          onClose={() => setQuizLesson(null)}
          onSaved={() => {
            setQuizLesson(null)
            load()
          }}
        />
      ) : null}

      {openLesson ? (
        <LessonPlayerModal
          lesson={openLesson.lesson}
          quiz={openLesson.quiz}
          onClose={() => setOpenLesson(null)}
          onCompleted={load}
        />
      ) : null}
    </div>
  )
}
