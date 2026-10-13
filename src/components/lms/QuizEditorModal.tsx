import React, { useState } from 'react'
import { Loader2, Plus, Trash2, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { lmsService } from '@/services/lmsService'
import type { LmsLesson } from '@/types'

type Q = { question: string; options: string[]; correct_index: number; explanation: string }

export function QuizEditorModal({
  lesson,
  onClose,
  onSaved,
}: {
  lesson: LmsLesson
  onClose: () => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const [questions, setQuestions] = useState<Q[]>([
    { question: '', options: ['', ''], correct_index: 0, explanation: '' },
  ])
  const [saving, setSaving] = useState(false)

  function setQ(i: number, patch: Partial<Q>) {
    setQuestions((qs) => qs.map((x, xi) => (xi === i ? { ...x, ...patch } : x)))
  }

  async function save() {
    const valid = questions.filter(
      (q) => q.question.trim() && q.options.filter((o) => o.trim()).length >= 2,
    )
    if (!valid.length) {
      toast({ title: 'Cadastre ao menos 1 pergunta com 2 opções', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      await lmsService.createQuiz(lesson.id, valid)
      onSaved()
      toast({
        title: 'Quiz salvo!',
        description: `${valid.length} pergunta(s) na lição "${lesson.title}".`,
      })
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: err?.message || 'Falha ao salvar quiz.',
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
          <DialogTitle>Quiz da lição: {lesson.title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {questions.map((q, i) => (
            <div
              key={i}
              className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3"
            >
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-400">P{i + 1}</span>
                <Textarea
                  value={q.question}
                  onChange={(e) => setQ(i, { question: e.target.value })}
                  placeholder="Enunciado da pergunta"
                  rows={2}
                  className="flex-1"
                />
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => setQuestions((qs) => qs.filter((_, xi) => xi !== i))}
                >
                  <Trash2 className="w-4 h-4 text-rose-400" />
                </Button>
              </div>
              <div className="space-y-2">
                {q.options.map((opt, oi) => (
                  <div key={oi} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQ(i, { correct_index: oi })}
                      title="Marcar como resposta correta"
                      className={`w-6 h-6 rounded-full border text-[10px] font-bold shrink-0 ${
                        q.correct_index === oi
                          ? 'border-emerald-500 bg-emerald-500/30 text-emerald-300'
                          : 'border-slate-600 text-slate-500'
                      }`}
                    >
                      {String.fromCharCode(65 + oi)}
                    </button>
                    <Input
                      value={opt}
                      onChange={(e) =>
                        setQ(i, {
                          options: q.options.map((o, x) => (x === oi ? e.target.value : o)),
                        })
                      }
                      placeholder={`Opção ${String.fromCharCode(65 + oi)}`}
                      className="flex-1"
                    />
                  </div>
                ))}
                {q.options.length < 5 ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setQ(i, { options: [...q.options, ''] })}
                  >
                    <Plus className="w-3 h-3 mr-1" /> opção
                  </Button>
                ) : null}
              </div>
              <Input
                value={q.explanation}
                onChange={(e) => setQ(i, { explanation: e.target.value })}
                placeholder="Explicação (aparece na correção — opcional)"
              />
            </div>
          ))}
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() =>
                setQuestions((qs) => [
                  ...qs,
                  { question: '', options: ['', ''], correct_index: 0, explanation: '' },
                ])
              }
            >
              <Plus className="w-4 h-4 mr-1" /> Pergunta
            </Button>
            <Button
              onClick={save}
              disabled={saving}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-1" />
              )}{' '}
              Salvar quiz
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
