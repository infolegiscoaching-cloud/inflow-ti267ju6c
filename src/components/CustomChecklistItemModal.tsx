import React, { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { checklistService } from '@/services/dataService'
import { toast } from '@/hooks/use-toast'
import type { ChecklistItemRecord } from '@/types'
import { Loader2 } from 'lucide-react'

interface CustomChecklistItemModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  checklistId: string
  sector: string
  yearMonth: string
}

export const CustomChecklistItemModal: React.FC<CustomChecklistItemModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  checklistId,
  sector,
  yearMonth,
}) => {
  const [loading, setLoading] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')

  React.useEffect(() => {
    if (isOpen) {
      setTitle('')
      setDescription('')
    }
  }, [isOpen])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast({
        title: 'Campo obrigatório',
        description: 'Por favor, informe o título da tarefa avulsa.',
        variant: 'destructive',
      })
      return
    }

    setLoading(true)
    try {
      await checklistService.createCustomItem({
        checklist: checklistId,
        title: title.trim(),
        description: description.trim(),
        sector,
        year_month: yearMonth,
        completed: false,
        order: Date.now(),
      })

      toast({
        title: 'Tarefa adicionada ao checklist!',
        description: `"${title}" foi incluída neste mês com sucesso.`,
      })

      onSuccess()
      onClose()
    } catch (err: any) {
      console.error('Error adding custom item:', err)
      toast({
        title: 'Erro ao adicionar item',
        description: err?.message || 'Ocorreu um erro ao adicionar o item ao checklist.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px] bg-white border-slate-200">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-slate-900">
            Adicionar Tarefa Avulsa ao Mês
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            Inclua uma atividade pontual para o checklist de {sector} nesta competência.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="item-title" className="text-slate-700 font-medium">
              Título da Tarefa <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="item-title"
              placeholder="Ex: Envio complementar da DIRF retificadora..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="border-slate-300 focus-visible:ring-indigo-500"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="item-desc" className="text-slate-700 font-medium">
              Descrição ou observações
            </Label>
            <Textarea
              id="item-desc"
              placeholder="Detalhes adicionais sobre a entrega..."
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="border-slate-300 focus-visible:ring-indigo-500"
            />
          </div>

          <DialogFooter className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={loading}
              className="border-slate-300 text-slate-700"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="bg-indigo-600 hover:bg-indigo-700 text-white gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Adicionar ao Mês
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
