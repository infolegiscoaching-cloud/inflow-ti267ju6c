import React, { useState, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Hash, Plus, Users, Sparkles, Building2 } from 'lucide-react'
import { chatService } from '@/services/dataService'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/hooks/use-toast'
import type { ChatConversationRecord } from '@/types'

interface CreateChannelModalProps {
  isOpen: boolean
  onClose: () => void
  onCreated: (channel: ChatConversationRecord) => void
}

export const CreateChannelModal: React.FC<CreateChannelModalProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const { currentUser, allSectors } = useAuth()
  const { toast } = useToast()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')

  const availableSectors = useMemo(() => {
    const list = (allSectors || []).map((s) => s.name)
    if (!list.includes('Geral')) list.push('Geral')
    return list
  }, [allSectors])

  const [sector, setSector] = useState<string>(
    currentUser?.role === 'gestor'
      ? availableSectors[0] || 'Gestão'
      : currentUser?.sector || availableSectors[0] || 'Geral',
  )
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Por favor, informe um nome para o canal.',
        variant: 'destructive',
      })
      return
    }

    try {
      setIsSubmitting(true)
      const created = await chatService.createChannel({
        title: title.trim(),
        description: description.trim(),
        sector,
      })

      toast({
        title: 'Canal criado com sucesso!',
        description: `O canal #${created.title} está disponível para o setor ${sector}.`,
      })
      onCreated(created)
      setTitle('')
      setDescription('')
      onClose()
    } catch (err) {
      console.error('Error creating channel:', err)
      toast({
        title: 'Erro ao criar canal',
        description: 'Não foi possível salvar o canal no momento.',
        variant: 'destructive',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md bg-[#161922] border border-white/10 shadow-2xl rounded-2xl">
        <DialogHeader>
          <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 flex items-center justify-center text-[#D4AF37] mb-2">
            <Hash className="w-5 h-5" />
          </div>
          <DialogTitle className="text-lg font-bold text-[#F8FAFC]">
            Criar Novo Canal de Setor
          </DialogTitle>
          <p className="text-xs text-[#94A3B8]">
            Canais reúnem colaboradores por setor ou finalidade para alinhamentos em tempo real.
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label htmlFor="channel-title" className="text-xs font-semibold text-[#94A3B8]">
              Nome do Canal *
            </Label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-[#64748B] font-bold">#</span>
              <Input
                id="channel-title"
                placeholder="ex: Canal Marketing & Mídias"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="pl-8 text-sm bg-[#0B0C11] border-white/10 text-[#F8FAFC] focus:bg-[#0F111A]"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="channel-sector" className="text-xs font-semibold text-[#94A3B8]">
              Setor do Canal *
            </Label>
            <Select value={sector} onValueChange={setSector}>
              <SelectTrigger
                id="channel-sector"
                className="text-sm bg-[#0B0C11] border-white/10 text-[#F8FAFC]"
              >
                <SelectValue placeholder="Selecione o setor" />
              </SelectTrigger>
              <SelectContent className="bg-[#1B1F2A] border-white/10">
                {availableSectors.map((sec) => (
                  <SelectItem key={sec} value={sec}>
                    <div className="flex items-center gap-2">
                      <Building2 className="w-3.5 h-3.5 text-[#94A3B8]" />
                      <span>{sec}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-[#64748B]">
              {currentUser?.role === 'gestor'
                ? 'Como gestor, você pode criar canais para qualquer setor.'
                : `Colaboradores do setor ${sector} terão acesso a este canal.`}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="channel-desc" className="text-xs font-semibold text-[#94A3B8]">
              Descrição do Canal (opcional)
            </Label>
            <Textarea
              id="channel-desc"
              placeholder="Descreva o propósito deste canal..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="text-sm bg-[#0B0C11] border-white/10 text-[#F8FAFC] focus:bg-[#0F111A] resize-none"
            />
          </div>

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              className="border-white/10 bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC] hover:border-white/20"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !title.trim()}
              className="shimmer-sheen bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold"
            >
              {isSubmitting ? 'Criando...' : 'Criar Canal'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
