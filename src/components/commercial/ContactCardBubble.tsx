import React, { useState } from 'react'
import { User, Phone, UserPlus, Copy, Check, Building2, Share2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { formatPhone, getInitials, getAvatarColor } from '@/lib/formatters'
import { leadService, clientService } from '@/services/dataService'
import { LeadStage } from '@/types'

export interface ContactCardData {
  name: string
  phone: string
  rawVcard?: string
}

interface ContactCardBubbleProps {
  contact: ContactCardData
  channel?: 'WhatsApp' | 'Instagram'
  sector?: string
  isOutbound?: boolean
  onAddedToInflow?: () => void
}

export function parseVCardFromMessage(msg: {
  vcard_name?: string
  vcard_phone?: string
  vcard_raw?: string
  text?: string
}): ContactCardData | null {
  if (msg.vcard_name || msg.vcard_phone) {
    return {
      name: (msg.vcard_name || 'Contato').trim(),
      phone: (msg.vcard_phone || '').trim(),
      rawVcard: msg.vcard_raw,
    }
  }

  if (msg.text) {
    // Casar formato gerado pelo webhook ou importador: [Contato: Nome - Telefone]
    const contactMatch = msg.text.match(/^\[Contato:\s*([^\]-]+?)(?:\s*-\s*([^\]]+))?\]$/i)
    if (contactMatch) {
      return {
        name: contactMatch[1].trim() || 'Contato',
        phone: (contactMatch[2] || '').trim(),
        rawVcard: undefined,
      }
    }

    // Casar vCard puro caso tenha vindo em formato VCARD cru no texto
    if (msg.text.includes('BEGIN:VCARD')) {
      const fnMatch = msg.text.match(/FN:([^\r\n]+)/i)
      const telMatch = msg.text.match(/TEL[^:]*:([^\r\n]+)/i)
      const waidMatch = msg.text.match(/waid=(\d+)/i)
      const name = fnMatch ? fnMatch[1].trim() : 'Contato'
      const phone = waidMatch ? waidMatch[1] : telMatch ? telMatch[1].replace(/\D/g, '') : ''
      return {
        name,
        phone,
        rawVcard: msg.text,
      }
    }
  }

  return null
}

export const ContactCardBubble: React.FC<ContactCardBubbleProps> = ({
  contact,
  channel = 'WhatsApp',
  sector = 'Comercial',
  isOutbound = false,
  onAddedToInflow,
}) => {
  const { toast } = useToast()
  const [copied, setCopied] = useState(false)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [saveType, setSaveType] = useState<'lead' | 'client'>('lead')
  const [name, setName] = useState(contact.name || '')
  const [phone, setPhone] = useState(contact.phone || '')
  const [company, setCompany] = useState('')
  const [notes, setNotes] = useState('Contato recebido via ' + channel)
  const [saving, setSaving] = useState(false)

  const handleCopyPhone = async (e: React.MouseEvent) => {
    e.stopPropagation()
    const targetPhone = contact.phone || contact.name
    if (!targetPhone) return

    try {
      await navigator.clipboard.writeText(targetPhone)
      setCopied(true)
      toast({
        title: 'Número copiado!',
        description: `${formatPhone(targetPhone)} transferido para a área de transferência.`,
      })
      setTimeout(() => setCopied(false), 2500)
    } catch {
      toast({
        title: 'Erro ao copiar',
        description: 'Não foi possível acessar a área de transferência.',
        variant: 'destructive',
      })
    }
  }

  const handleOpenAddModal = (e: React.MouseEvent) => {
    e.stopPropagation()
    setName(contact.name || '')
    setPhone(contact.phone || '')
    setIsModalOpen(true)
  }

  const handleSaveToInflow = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    setSaving(true)
    try {
      if (saveType === 'lead') {
        await leadService.create({
          name: name.trim(),
          contact: phone.trim() || undefined,
          company: company.trim() || undefined,
          channel: channel === 'Instagram' ? 'Instagram' : 'WhatsApp',
          stage: 'Novo Lead' as LeadStage,
          sector: sector || 'Comercial',
          notes: notes.trim() || undefined,
        })
        toast({
          title: 'Lead adicionado no Inflow!',
          description: `${name} foi registrado no funil comercial com sucesso.`,
        })
      } else {
        await clientService.create({
          name: company.trim() || name.trim(),
          contact_name: name.trim(),
          phone: phone.trim() || undefined,
          sector: sector || 'Comercial',
          status: 'ativo',
          notes: notes.trim() || undefined,
        })
        toast({
          title: 'Cliente cadastrado no Inflow!',
          description: `${name} foi adicionado à carteira com sucesso.`,
        })
      }

      setIsModalOpen(false)
      if (onAddedToInflow) onAddedToInflow()
    } catch (err: any) {
      toast({
        title: 'Erro ao adicionar no Inflow',
        description: err.message || 'Falha ao salvar registro.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const avatarPalette = getAvatarColor(contact.name || 'Contato')
  const initials = getInitials(contact.name || 'C')
  const formattedPhone = contact.phone ? formatPhone(contact.phone) : 'Sem número informado'

  return (
    <>
      <div className="w-full min-w-[240px] max-w-[320px] rounded-xl bg-[#0F111A] border border-[#D4AF37]/30 shadow-md p-3 my-1">
        {/* Topo do Cartão de Contato */}
        <div className="flex items-center gap-3 pb-2.5 border-b border-white/10">
          <div
            className={`w-11 h-11 rounded-full flex items-center justify-center font-bold text-sm text-white shrink-0 shadow-sm ${avatarPalette.bg}`}
          >
            {initials || <User className="w-5 h-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[10px] uppercase font-bold text-[#D4AF37] tracking-wider block">
              Cartão de Contato
            </span>
            <h4 className="text-sm font-bold text-[#F8FAFC] truncate leading-tight">
              {contact.name || 'Contato'}
            </h4>
            <div className="flex items-center gap-1 text-xs text-[#94A3B8] font-mono mt-0.5 truncate">
              <Phone className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="truncate">{formattedPhone}</span>
            </div>
          </div>
        </div>

        {/* Botões de Ação do Cartão */}
        <div className="grid grid-cols-2 gap-2 pt-2.5">
          <Button
            type="button"
            size="sm"
            onClick={handleOpenAddModal}
            className="h-8 text-xs font-semibold bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] gap-1 px-2.5 shadow-sm rounded-lg transition-all"
            title="Adicionar à base de Leads ou Clientes do Inflow"
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Adicionar no Inflow</span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleCopyPhone}
            disabled={!contact.phone}
            className={`h-8 text-xs font-medium gap-1 px-2.5 rounded-lg border transition-all ${
              copied
                ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                : 'border-white/15 bg-[#161922] hover:bg-[#1B1F2A] text-[#F8FAFC]'
            }`}
            title="Copiar número de telefone"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-emerald-300">Copiado!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                <span className="truncate">Copiar número</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Modal de Adicionar no Inflow (Leads ou Clientes) */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-md bg-[#161922] border border-white/10 text-[#F8FAFC]">
          <DialogHeader>
            <div className="flex items-center gap-2 text-[#D4AF37]">
              <Sparkles className="w-5 h-5 text-[#D4AF37]" />
              <DialogTitle className="text-base font-bold text-[#F8FAFC]">
                Adicionar Contato no Inflow
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-[#94A3B8]">
              Cadastre este contato diretamente na base comercial sem sair do chat.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveToInflow} className="space-y-3.5 py-2">
            {/* Seletor Lead vs Cliente */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#0F111A] rounded-lg border border-white/10">
              <button
                type="button"
                onClick={() => setSaveType('lead')}
                className={`py-1.5 text-xs font-bold rounded-md transition-all flex items-center justify-center gap-1.5 ${
                  saveType === 'lead'
                    ? 'bg-[#D4AF37] text-[#0B0C11] shadow-xs'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Como Lead (Funil)</span>
              </button>
              <button
                type="button"
                onClick={() => setSaveType('client')}
                className={`py-1.5 text-xs font-bold rounded-md transition-all flex items-center justify-center gap-1.5 ${
                  saveType === 'client'
                    ? 'bg-[#D4AF37] text-[#0B0C11] shadow-xs'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Como Cliente</span>
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                Nome do Contato *
              </label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Carlos Eduardo"
                className="bg-[#0F111A] border-white/10 text-[#F8FAFC] text-xs h-9"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                Telefone / WhatsApp
              </label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ex: (11) 98765-4321"
                className="bg-[#0F111A] border-white/10 text-[#F8FAFC] text-xs h-9 font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                Empresa / Órgão (Opcional)
              </label>
              <Input
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Ex: Prefeitura Municipal de ..."
                className="bg-[#0F111A] border-white/10 text-[#F8FAFC] text-xs h-9"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[#94A3B8] block mb-1">
                Anotações Iniciais
              </label>
              <Textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Detalhes ou contexto do contato..."
                className="bg-[#0F111A] border-white/10 text-[#F8FAFC] text-xs resize-none"
              />
            </div>

            <DialogFooter className="pt-2 gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsModalOpen(false)}
                className="text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving || !name.trim()}
                className="text-xs font-bold bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] px-4"
              >
                {saving ? 'Cadastrando...' : 'Confirmar no Inflow'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
