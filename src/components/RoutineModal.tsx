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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { routineService } from '@/services/dataService'
import { toast } from '@/hooks/use-toast'
import type { SectorRoutineRecord } from '@/types'
import { Loader2, Trash2 } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

interface RoutineModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  defaultSector?: string
  routineToEdit?: SectorRoutineRecord | null
}

export const RoutineModal: React.FC<RoutineModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  defaultSector = 'Fiscal',
  routineToEdit = null,
}) => {
  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const isEditing = !!routineToEdit

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [sector, setSector] = useState<string>(defaultSector)
  const [order, setOrder] = useState<number>(1)
  const [steps, setSteps] = useState<string[]>([])
  const [newStepText, setNewStepText] = useState('')

  React.useEffect(() => {
    if (isOpen) {
      if (routineToEdit) {
        setTitle(routineToEdit.title || '')
        setDescription(routineToEdit.description || '')
        setSector(routineToEdit.sector || defaultSector)
        setOrder(routineToEdit.order || 1)

        // Parse steps
        if (Array.isArray(routineToEdit.steps)) {
          setSteps(routineToEdit.steps.map((s: any) => (typeof s === 'string' ? s : s.title || '')))
        } else {
          setSteps([])
        }
      } else {
        setTitle('')
        setDescription('')
        setSector(defaultSector)
        setOrder(1)
        setSteps([])
      }
      setNewStepText('')
    }
  }, [isOpen, defaultSector, routineToEdit])

  const handleAddStep = () => {
    if (!newStepText.trim()) return
    setSteps((prev) => [...prev, newStepText.trim()])
    setNewStepText('')
  }

  const handleRemoveStep = (index: number) => {
    setSteps((prev) => prev.filter((_, i) => i !== index))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast({
        title: 'Campo obrigatório',
        description: 'Por favor, informe o título da rotina mensal.',
        variant: 'destructive',
      })
      return
    }

    setLoading(true)
    try {
      const structuredSteps = steps.map((s, idx) => ({
        id: `step_${idx + 1}`,
        title: s,
      }))

      if (isEditing && routineToEdit) {
        await routineService.update(routineToEdit.id, {
          title: title.trim(),
          description: description.trim(),
          sector,
          order: Number(order) || 1,
          steps: structuredSteps,
        })
        toast({
          title: 'Rotina atualizada!',
          description: `A rotina "${title}" com ${steps.length} passos foi atualizada com sucesso.`,
        })
      } else {
        await routineService.create({
          title: title.trim(),
          description: description.trim(),
          sector,
          order: Number(order) || 1,
          is_active: true,
          steps: structuredSteps,
        })
        toast({
          title: 'Rotina cadastrada!',
          description: `A rotina "${title}" com ${steps.length} passos foi adicionada ao template do setor ${sector}.`,
        })
      }

      onSuccess()
      onClose()
    } catch (err: any) {
      console.error('Error saving routine:', err)
      toast({
        title: 'Erro ao salvar rotina',
        description: err?.message || 'Ocorreu um erro ao salvar a rotina recorrente.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async () => {
    if (!routineToEdit) return
    setDeleting(true)
    try {
      await routineService.delete(routineToEdit.id)
      toast({
        title: 'Rotina removida',
        description: `"${routineToEdit.title}" foi removida do template do setor.`,
      })
      setShowDeleteConfirm(false)
      onSuccess()
      onClose()
    } catch (err: any) {
      console.error('Error deleting routine:', err)
      toast({
        title: 'Erro ao excluir rotina',
        description: err?.message || 'Ocorreu um erro ao excluir a rotina.',
        variant: 'destructive',
      })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-[520px] bg-[#161922] border border-white/10">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-[#F8FAFC]">
              {isEditing ? 'Editar Rotina Mensal' : 'Nova Rotina Recorrente'}
            </DialogTitle>
            <DialogDescription className="text-sm text-[#94A3B8]">
              {isEditing
                ? 'Atualize a definição desta rotina recorrente de setor.'
                : 'Cadastre uma tarefa que deve ser executada mensalmente pelo setor.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="routine-title" className="text-[#94A3B8] font-medium">
                Título da Rotina <span className="text-rose-400">*</span>
              </Label>
              <Input
                id="routine-title"
                placeholder="Ex: Apuração do Simples Nacional / DAS..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="border-white/10 bg-[#0B0C11] text-[#F8FAFC] focus-visible:ring-[#D4AF37]/60"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="routine-desc" className="text-[#94A3B8] font-medium">
                Instruções / Procedimento padrão
              </Label>
              <Textarea
                id="routine-desc"
                placeholder="Descreva orientações gerais, prazos legais ou links de sistemas..."
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="border-white/10 bg-[#0B0C11] text-[#F8FAFC] focus-visible:ring-[#D4AF37]/60"
              />
            </div>

            {/* Passos predefinidos do checklist desta rotina */}
            <div className="space-y-2 rounded-xl bg-[#1B1F2A]/60 border border-white/10 p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-[#F8FAFC]">
                  Passos Predefinidos do Checklist ({steps.length})
                </Label>
                <span className="text-[11px] text-[#94A3B8]">Definidos pelo gestor</span>
              </div>
              <p className="text-[11px] text-[#94A3B8] leading-tight">
                Estes passos compõem o checklist padrão que o colaborador executará todo mês.
              </p>

              {/* Steps list */}
              {steps.length > 0 && (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {steps.map((st, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 bg-[#161922] px-2.5 py-1.5 rounded-lg border border-white/10 text-xs"
                    >
                      <span className="font-semibold text-[#D4AF37] w-5">{idx + 1}.</span>
                      <span className="flex-1 text-[#F8FAFC]">{st}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveStep(idx)}
                        className="h-6 w-6 text-[#94A3B8] hover:text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {/* Add step input */}
              <div className="flex items-center gap-1.5 pt-1">
                <Input
                  placeholder="Ex: Baixar extratos bancários em OFX..."
                  value={newStepText}
                  onChange={(e) => setNewStepText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleAddStep()
                    }
                  }}
                  className="h-8 text-xs bg-[#0B0C11] border-white/10 text-[#F8FAFC]"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddStep}
                  className="h-8 text-xs font-semibold shrink-0 bg-[#161922] border-white/10 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1B1F2A]"
                >
                  Adicionar Passo
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="routine-sector" className="text-[#94A3B8] font-medium">
                  Setor Responsável
                </Label>
                <Select value={sector} onValueChange={setSector}>
                  <SelectTrigger
                    id="routine-sector"
                    className="border-white/10 bg-[#0B0C11] text-[#F8FAFC]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Fiscal">Fiscal</SelectItem>
                    <SelectItem value="Contábil">Contábil</SelectItem>
                    <SelectItem value="RH">RH</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="routine-order" className="text-[#94A3B8] font-medium">
                  Ordem de Execução
                </Label>
                <Input
                  id="routine-order"
                  type="number"
                  min="1"
                  max="99"
                  value={order}
                  onChange={(e) => setOrder(Number(e.target.value))}
                  className="border-white/10 bg-[#0B0C11] text-[#F8FAFC] focus-visible:ring-[#D4AF37]/60"
                />
              </div>
            </div>

            <DialogFooter className="pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                {isEditing && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setShowDeleteConfirm(true)}
                    disabled={loading || deleting}
                    className="bg-rose-500/10 text-rose-400 border border-rose-500/30 hover:bg-rose-500/20 hover:text-rose-300 gap-1.5 w-full sm:w-auto"
                  >
                    <Trash2 className="w-4 h-4" />
                    Excluir
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2 justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  disabled={loading || deleting}
                  className="border-white/10 bg-[#0B0C11] text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={loading || deleting}
                  className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] gap-2 shimmer-sheen"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isEditing ? 'Salvar Alterações' : 'Cadastrar Rotina'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent className="bg-[#161922] border border-white/10">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-[#F8FAFC]">
              Confirmar exclusão da rotina?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-[#94A3B8]">
              Deseja remover a rotina recorrente{' '}
              <strong className="text-[#F8FAFC]">"{routineToEdit?.title}"</strong>? Os checklists de
              meses anteriores já gerados não serão alterados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-0">
            <AlertDialogCancel
              disabled={deleting}
              className="border-white/10 bg-[#0B0C11] text-[#94A3B8]"
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                handleDelete()
              }}
              disabled={deleting}
              className="bg-rose-600 hover:bg-rose-700 text-white gap-2 font-semibold"
            >
              {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
              Sim, Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
