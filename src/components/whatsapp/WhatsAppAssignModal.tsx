import React, { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { UserCheck, Shield, PhoneCall } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { whatsappService } from '@/services/dataService'
import { getSectorDisplayName } from '@/lib/formatters'
import { useAuth } from '@/context/AuthContext'
import type { WhatsAppNumberRecord, UserRecord } from '@/types'

interface WhatsAppAssignModalProps {
  isOpen: boolean
  onClose: () => void
  numberRecord: WhatsAppNumberRecord | null
  allUsers: UserRecord[]
  currentUserId?: string
  isGestor: boolean
  onSuccess: () => void
}

export const WhatsAppAssignModal: React.FC<WhatsAppAssignModalProps> = ({
  isOpen,
  onClose,
  numberRecord,
  allUsers,
  currentUserId,
  isGestor,
  onSuccess,
}) => {
  const { toast } = useToast()
  const { allSectors } = useAuth()
  const [selectedUserId, setSelectedUserId] = useState<string>(currentUserId || '')
  const [operatorName, setOperatorName] = useState<string>('')
  const [notes, setNotes] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Quando abre ou troca o usuário selecionado, sugere o nome cadastrado
  React.useEffect(() => {
    if (isOpen) {
      const initialId = isGestor ? selectedUserId || currentUserId || '' : currentUserId || ''
      setSelectedUserId(initialId)
      const foundUser = allUsers.find((u) => u.id === initialId)
      if (foundUser) {
        setOperatorName(foundUser.name || '')
      }
    }
  }, [isOpen, selectedUserId, currentUserId, isGestor, allUsers])

  const handleUserSelect = (uid: string) => {
    setSelectedUserId(uid)
    const found = allUsers.find((u) => u.id === uid)
    if (found) {
      setOperatorName(found.name || '')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!numberRecord) return
    if (!selectedUserId) {
      toast({
        title: 'Selecione o colaborador',
        description: 'É necessário selecionar um colaborador para atender neste número.',
        variant: 'destructive',
      })
      return
    }
    if (!operatorName.trim()) {
      toast({
        title: 'Nome de atendimento obrigatório',
        description: 'Informe o nome com o qual o colaborador se identificará nas mensagens.',
        variant: 'destructive',
      })
      return
    }

    setIsSubmitting(true)
    try {
      if (isGestor && currentUserId) {
        await whatsappService.assignOperator({
          whatsappNumberId: numberRecord.id,
          userId: selectedUserId,
          operatorName: operatorName.trim(),
          sector: numberRecord.sector,
          assignedBy: currentUserId,
          notes: notes.trim() || undefined,
        })
      } else {
        await whatsappService.claimNumber({
          whatsappNumberId: numberRecord.id,
          userId: selectedUserId,
          operatorName: operatorName.trim(),
          sector: numberRecord.sector,
          notes: notes.trim() || undefined,
        })
      }

      toast({
        title: 'Atendente registrado com sucesso!',
        description: `${operatorName.trim()} agora está vinculado ao WhatsApp do setor ${getSectorDisplayName(numberRecord.sector, allSectors)}. As mensagens enviadas indicarão seu nome.`,
      })
      onSuccess()
      onClose()
    } catch (err: any) {
      toast({
        title: 'Erro ao vincular atendente',
        description: err.message || 'Não foi possível vincular o colaborador.',
        variant: 'destructive',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md bg-[#161922] border border-white/10">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-[#F8FAFC]">
                {isGestor
                  ? `Alocar Colaborador no Setor ${getSectorDisplayName(numberRecord?.sector, allSectors)}`
                  : `Assumir Atendimento no Setor ${getSectorDisplayName(numberRecord?.sector, allSectors)}`}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#94A3B8]">
                Setor: <strong>{getSectorDisplayName(numberRecord?.sector, allSectors)}</strong> •
                Linha Oficial da Empresa
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {/* Regra de identificação obrigatória do colaborador */}
          <div className="p-3 rounded-xl bg-[#0F111A] border border-white/10 text-xs text-[#94A3B8] flex items-start gap-2.5">
            <PhoneCall className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Regra de Identificação:</strong> Cada colaborador atende através da linha
              oficial do setor{' '}
              <strong className="text-emerald-400">
                {getSectorDisplayName(numberRecord?.sector, allSectors)}
              </strong>{' '}
              cadastrando seu próprio nome. As mensagens enviadas levarão a identificação com seu
              nome para que clientes e equipe identifiquem quem está atendendo.
            </p>
          </div>

          {/* Seleção de Colaborador (Gestor escolhe qualquer um; Colaborador assume o próprio) */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-[#94A3B8]">
              Colaborador do Atendimento
            </Label>
            {isGestor ? (
              <Select value={selectedUserId} onValueChange={handleUserSelect}>
                <SelectTrigger className="text-xs h-9">
                  <SelectValue placeholder="Selecione um colaborador..." />
                </SelectTrigger>
                <SelectContent>
                  {allUsers.map((u) => (
                    <SelectItem key={u.id} value={u.id} className="text-xs">
                      {u.name} ({getSectorDisplayName(u.sector, allSectors) || 'Geral'}) -{' '}
                      {u.role === 'gestor' ? 'Gestor' : 'Colaborador'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                readOnly
                disabled
                value={allUsers.find((u) => u.id === selectedUserId)?.name || 'Você'}
                className="text-xs h-9 bg-[#0B0C11] border-white/10 text-[#F8FAFC]"
              />
            )}
          </div>

          {/* Nome de identificação nas mensagens */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-[#94A3B8]">
              Nome de Atendimento (Assinatura nas Mensagens) *
            </Label>
            <Input
              required
              placeholder="Ex: Thalyta, Camila, Cleiton..."
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              className="text-xs h-9"
            />
            <span className="text-[11px] text-[#94A3B8] block">
              Este nome aparecerá para o cliente no topo da mensagem e nos históricos internos de
              conversa.
            </span>
          </div>

          {/* Observações / Turno / Motivo */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-[#94A3B8]">
              Observação ou Turno (Opcional)
            </Label>
            <Input
              placeholder="Ex: Plantão manhã, atendimento de dúvidas, suporte técnico"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="text-xs h-9"
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              className="text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="shimmer-sheen bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs gap-1.5"
            >
              <UserCheck className="w-4 h-4" />
              {isSubmitting ? 'Vinculando...' : 'Confirmar Vínculo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
