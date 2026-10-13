import React, { useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Plus, Settings2, Loader2, Trash2 } from 'lucide-react'

// Painel do gestor: criar trilha → adicionar lições → quiz por lição
export function LmsManager({ onSaved }: { onSaved: () => void }) {
  const { currentUser } = useAuth() as unknown as {
    currentUser: { id: string } | null
  }
  const { toast } = useToast()
  const [openTrack, setOpenTrack] = useState(false)
  const [openLesson, setOpenLesson] = useState(false)
  const [saving, setSaving] = useState(false)

  // trilha
  const [tTitle, setTTitle] = useState('')
  const [tEmoji, setTEmoji] = useState('🎯')
  const [tColor, setTColor] = useState('indigo')
  const [tDesc, setTDesc] = useState('')

  // lição
  const [lTrack, setLTrack] = useState('')
  const [lTitle, setLTitle] = useState('')
  const [lUrl, setLUrl] = useState('')
  const [lPoints, setLPoints] = useState('50')
  const [lOrder, setLOrder] = useState('1')
  const [lMaterial, setLMaterial] = useState('')

  const [tracks, setTracks] = useState<{ id: string; title: string }[]>([])

  const openLessonModal = async () => {
    try {
      const ts = await pb.collection('lms_tracks').getFullList({ sort: 'created' })
      setTracks(ts as unknown as { id: string; title: string }[])
      if (ts.length === 0) {
        toast({
          title: 'Crie uma trilha primeiro',
          description: 'A lição precisa pertencer a uma trilha.',
        })
        return
      }
      setLTrack((ts[0] as unknown as { id: string }).id)
      setOpenLesson(true)
    } catch (_) {
      /* noop */
    }
  }

  const saveTrack = async () => {
    if (!tTitle.trim() || saving) return
    setSaving(true)
    try {
      await pb.collection('lms_tracks').create({
        title: tTitle.trim(),
        description: tDesc.trim(),
        emoji: tEmoji || '🎯',
        color: tColor,
        status: 'ativa',
        created_by: currentUser?.id,
      })
      toast({ title: '✅ Trilha criada!', description: tTitle })
      setTTitle('')
      setTDesc('')
      setOpenTrack(false)
      onSaved()
    } catch (err) {
      toast({
        title: 'Erro ao criar trilha',
        description: String((err as Error).message || ''),
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const saveLesson = async () => {
    if (!lTitle.trim() || !lTrack || saving) return
    setSaving(true)
    try {
      const m = lUrl.match(
        /(?:watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
      )
      const videoId = m ? m[1] : ''
      await pb.collection('lms_lessons').create({
        track: lTrack,
        title: lTitle.trim(),
        video_id: videoId,
        video_url: lUrl.trim() || undefined,
        material: lMaterial.trim() || undefined,
        order: parseInt(lOrder, 10) || 1,
        points: parseInt(lPoints, 10) || 50,
        status: 'ativa',
        created_by: currentUser?.id,
      })
      toast({
        title: '✅ Lição adicionada!',
        description: videoId
          ? 'Vídeo vinculado. Agora adicione o quiz.'
          : 'Lição sem vídeo (só material).',
      })
      setLTitle('')
      setLUrl('')
      setLMaterial('')
      setOpenLesson(false)
      onSaved()
    } catch (err) {
      toast({
        title: 'Erro ao criar lição',
        description: String((err as Error).message || ''),
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex gap-2">
      <Button
        size="sm"
        className="bg-amber-600 hover:bg-amber-700"
        onClick={() => setOpenTrack(true)}
      >
        <Plus className="w-4 h-4" /> Nova trilha
      </Button>
      <Button size="sm" variant="outline" onClick={openLessonModal}>
        <Plus className="w-4 h-4" /> Nova lição
      </Button>

      {/* modal trilha */}
      <Dialog open={openTrack} onOpenChange={setOpenTrack}>
        <DialogContent className="bg-slate-950 border-slate-700 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white">Nova trilha de aprendizagem</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-slate-300">Título *</Label>
              <Input
                value={tTitle}
                onChange={(e) => setTTitle(e.target.value)}
                placeholder="Ex.: Rotinas Fiscais — Fundamentos"
                className="bg-slate-900 border-slate-700 text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-slate-300">Emoji</Label>
                <Input
                  value={tEmoji}
                  onChange={(e) => setTEmoji(e.target.value)}
                  className="bg-slate-900 border-slate-700 text-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-slate-300">Cor</Label>
                <select
                  value={tColor}
                  onChange={(e) => setTColor(e.target.value)}
                  className="w-full rounded-md bg-slate-900 border border-slate-700 text-white text-sm px-3 py-2"
                >
                  <option value="indigo">Índigo</option>
                  <option value="emerald">Verde</option>
                  <option value="rose">Rosa</option>
                  <option value="amber">Âmbar</option>
                  <option value="sky">Azul</option>
                  <option value="violet">Violeta</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Descrição</Label>
              <Textarea
                value={tDesc}
                onChange={(e) => setTDesc(e.target.value)}
                rows={2}
                placeholder="O que o colaborador vai aprender…"
                className="bg-slate-900 border-slate-700 text-white"
              />
            </div>
            <Button
              className="w-full bg-amber-600 hover:bg-amber-700"
              disabled={!tTitle.trim() || saving}
              onClick={saveTrack}
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Criar trilha
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* modal lição */}
      <Dialog open={openLesson} onOpenChange={setOpenLesson}>
        <DialogContent className="bg-slate-950 border-slate-700 max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-white">Nova lição</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-slate-300">Trilha *</Label>
              <select
                value={lTrack}
                onChange={(e) => setLTrack(e.target.value)}
                className="w-full rounded-md bg-slate-900 border border-slate-700 text-white text-sm px-3 py-2"
              >
                {tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Título da lição *</Label>
              <Input
                value={lTitle}
                onChange={(e) => setLTitle(e.target.value)}
                placeholder="Ex.: O que é o DAS e quando pagar"
                className="bg-slate-900 border-slate-700 text-white"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">URL do vídeo do YouTube</Label>
              <Input
                value={lUrl}
                onChange={(e) => setLUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=…"
                className="bg-slate-900 border-slate-700 text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-slate-300">Ordem na trilha</Label>
                <Input
                  type="number"
                  value={lOrder}
                  onChange={(e) => setLOrder(e.target.value)}
                  className="bg-slate-900 border-slate-700 text-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-slate-300">Pontos</Label>
                <Input
                  type="number"
                  value={lPoints}
                  onChange={(e) => setLPoints(e.target.value)}
                  className="bg-slate-900 border-slate-700 text-white"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Material de apoio (texto/transcrição)</Label>
              <Textarea
                value={lMaterial}
                onChange={(e) => setLMaterial(e.target.value)}
                rows={4}
                placeholder="Cole aqui a transcrição, resumo ou passos…"
                className="bg-slate-900 border-slate-700 text-white"
              />
            </div>
            <Button
              className="w-full bg-amber-600 hover:bg-amber-700"
              disabled={!lTitle.trim() || saving}
              onClick={saveLesson}
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Adicionar lição
            </Button>
            <p className="text-[11px] text-slate-500 text-center">
              O quiz de cada lição é adicionado na próxima etapa (abrir lição como gestor).
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// Editor de quiz de uma lição (usado dentro do modal da lição, para gestores)
export function QuizEditor({ lessonId }: { lessonId: string }) {
  const { toast } = useToast()
  const [questions, setQuestions] = useState<{ id: string; question: string }[]>([])
  const [qText, setQText] = useState('')
  const [opts, setOpts] = useState(['', '', '', ''])
  const [correct, setCorrect] = useState(0)
  const [saving, setSaving] = useState(false)

  const load = async () => {
    try {
      const qs = await pb
        .collection('lms_quizzes')
        .getFullList({ filter: `lesson = "${lessonId}"`, sort: 'created' })
      setQuestions(
        (qs as unknown as { id: string; question: string }[]).map((q) => ({
          id: q.id,
          question: q.question,
        })),
      )
    } catch (_) {
      /* noop */
    }
  }

  React.useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId])

  const addQuestion = async () => {
    if (!qText.trim() || saving) return
    if (opts.filter((o) => o.trim()).length < 2) {
      toast({
        title: 'Mínimo 2 opções',
        description: 'Preencha pelo menos 2 alternativas.',
        variant: 'destructive',
      })
      return
    }
    setSaving(true)
    try {
      await pb.collection('lms_quizzes').create({
        lesson: lessonId,
        question: qText.trim(),
        options: opts.filter((o) => o.trim()),
        correct_index: correct,
      })
      setQText('')
      setOpts(['', '', '', ''])
      setCorrect(0)
      await load()
      toast({ title: '✅ Questão adicionada' })
    } catch (err) {
      toast({
        title: 'Erro ao salvar questão',
        description: String((err as Error).message || ''),
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const removeQuestion = async (id: string) => {
    try {
      await pb.collection('lms_quizzes').delete(id)
      await load()
    } catch (_) {
      /* noop */
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-900/60 p-4">
      <p className="text-xs font-bold text-white flex items-center gap-1.5">
        <Settings2 className="w-3.5 h-3.5 text-indigo-400" /> Quiz da lição ({questions.length}{' '}
        questões)
      </p>
      {questions.map((q) => (
        <div
          key={q.id}
          className="flex items-center gap-2 text-xs text-slate-300 bg-slate-900 rounded-lg px-3 py-2"
        >
          <span className="flex-1">{q.question}</span>
          <button
            type="button"
            onClick={() => removeQuestion(q.id)}
            className="text-rose-400 hover:text-rose-300"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
      <Input
        value={qText}
        onChange={(e) => setQText(e.target.value)}
        placeholder="Nova pergunta…"
        className="bg-slate-900 border-slate-700 text-white text-xs"
      />
      <div className="grid grid-cols-2 gap-2">
        {opts.map((o, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCorrect(i)}
              className={`w-5 h-5 rounded-full border text-[9px] font-bold shrink-0 ${
                correct === i
                  ? 'bg-emerald-500 border-emerald-500 text-white'
                  : 'border-slate-600 text-slate-400'
              }`}
              title="Marcar como correta"
            >
              {String.fromCharCode(65 + i)}
            </button>
            <Input
              value={o}
              onChange={(e) => {
                const n = [...opts]
                n[i] = e.target.value
                setOpts(n)
              }}
              placeholder={`Opção ${String.fromCharCode(65 + i)}`}
              className="bg-slate-900 border-slate-700 text-white text-xs"
            />
          </div>
        ))}
      </div>
      <Button size="sm" variant="outline" disabled={saving || !qText.trim()} onClick={addQuestion}>
        {saving ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Plus className="w-3.5 h-3.5" />
        )}
        Adicionar questão
      </Button>
    </div>
  )
}
