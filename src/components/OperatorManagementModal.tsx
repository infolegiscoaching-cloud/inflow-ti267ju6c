import React, { useState } from 'react'
import {
  Users,
  UserPlus,
  Mail,
  Shield,
  Building2,
  CheckCircle2,
  Clock,
  Send,
  RefreshCw,
  Search,
  ExternalLink,
  Copy,
  AlertCircle,
  ShieldAlert,
  Trash2,
  Edit2,
  Briefcase,
  AlertTriangle,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { userService } from '@/services/dataService'
import { toast } from '@/hooks/use-toast'
import type { UserRecord } from '@/types'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { UserAvatar } from '@/components/UserAvatar'
import { resizeAndCompressImage } from '@/lib/imageCompressor'
import { Camera, Upload } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getSectorColor } from '@/lib/formatters'

export const OperatorManagementModal: React.FC<{
  isOpen: boolean
  onClose: () => void
}> = ({ isOpen, onClose }) => {
  const { allUsers, allSectors, currentUser, refreshUsers } = useAuth()

  // Form states for new operator
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'gestor' | 'colaborador'>('colaborador')
  const [selectedSectors, setSelectedSectors] = useState<string[]>([
    allSectors[0]?.name || 'Gestão',
  ])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')

  // Result of invite modal
  const [lastInviteResult, setLastInviteResult] = useState<{
    name: string
    email: string
    activationUrl: string
    emailSent: boolean
  } | null>(null)

  // Result of access recovery (resend activation / reset access) — same banner pattern
  const [recoveryResult, setRecoveryResult] = useState<{
    name: string
    email: string
    activationUrl: string
    emailSent: boolean
    mode: 'resend' | 'reset'
  } | null>(null)
  const [isRecovering, setIsRecovering] = useState(false)
  // Operator e-mail typed in the invite form that hit an "already exists" error —
  // the UI then offers the recovery actions instead of just the error.
  const [conflictEmail, setConflictEmail] = useState<string | null>(null)

  // Edit modal state
  const [userToEdit, setUserToEdit] = useState<UserRecord | null>(null)
  const [editName, setEditName] = useState('')
  const [editSelectedSectors, setEditSelectedSectors] = useState<string[]>([])
  const [editRole, setEditRole] = useState<'gestor' | 'colaborador'>('colaborador')
  const [editAvatarFile, setEditAvatarFile] = useState<File | null>(null)
  const [editAvatarPreview, setEditAvatarPreview] = useState<string | null>(null)
  const [removeEditAvatar, setRemoveEditAvatar] = useState(false)
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const editFileInputRef = React.useRef<HTMLInputElement>(null)

  // Delete modal state
  const [userToDelete, setUserToDelete] = useState<UserRecord | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteStats, setDeleteStats] = useState<{
    tasksCount: number
    appointmentsCount: number
    leadsCount: number
  } | null>(null)
  const [loadingDeleteStats, setLoadingDeleteStats] = useState(false)

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !email.trim()) {
      toast({
        title: 'Campos obrigatórios',
        description: 'Informe o nome e o e-mail do operador.',
        variant: 'destructive',
      })
      return
    }

    if (selectedSectors.length === 0) {
      toast({
        title: 'Setor obrigatório',
        description: 'Selecione pelo menos um setor para o operador.',
        variant: 'destructive',
      })
      return
    }

    setIsSubmitting(true)
    const normalizedEmail = email.trim().toLowerCase()
    try {
      const primarySector = selectedSectors[0]
      const res = await userService.inviteOperator({
        name: name.trim(),
        email: normalizedEmail,
        role,
        sector: primarySector,
        setores: selectedSectors,
      })

      setConflictEmail(null)
      setLastInviteResult({
        name: name.trim(),
        email: normalizedEmail,
        activationUrl: res.activation_url,
        emailSent: res.email_sent,
      })

      toast({
        title: 'Operador cadastrado com sucesso!',
        description: res.email_sent
          ? `Link de ativação enviado para ${res.email}.`
          : `Cadastro realizado. O link de validação foi gerado.`,
      })

      setName('')
      setEmail('')
      setSelectedSectors([allSectors[0]?.name || 'Gestão'])
      await refreshUsers()
    } catch (err: any) {
      console.error('Error inviting operator:', err)
      const rawMessage = String(err?.message || err?.response?.message || '')
      const isDuplicateEmail =
        /já existe|existe um operador|duplicate|unique|e-mail.*exist/i.test(rawMessage) ||
        err?.status === 400
      if (isDuplicateEmail) {
        // E-mail já cadastrado: oferecer as ações de resgate em vez de só o erro.
        setConflictEmail(normalizedEmail)
        setLastInviteResult(null)
        toast({
          title: 'E-mail já cadastrado',
          description: `${normalizedEmail} já existe no sistema. Use uma das opções de resgate abaixo para reenviar o link de ativação ou redefinir o acesso.`,
        })
      } else {
        toast({
          title: 'Erro ao cadastrar operador',
          description: rawMessage || 'Falha ao cadastrar e enviar convite.',
          variant: 'destructive',
        })
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  // (1) Reenviar link de ativação — operador existente ainda NÃO verificado.
  const handleResendActivation = async (targetEmail?: string) => {
    const emailToRecover = (targetEmail || conflictEmail || '').trim().toLowerCase()
    if (!emailToRecover) {
      toast({
        title: 'E-mail necessário',
        description: 'Informe o e-mail do operador para reenviar o link de ativação.',
        variant: 'destructive',
      })
      return
    }

    setIsRecovering(true)
    try {
      const res = await userService.resendActivation(emailToRecover)
      setRecoveryResult({
        name: res.name,
        email: res.email,
        activationUrl: res.activation_url,
        emailSent: res.email_sent,
        mode: 'resend',
      })
      setConflictEmail(null)
      toast({
        title: 'Link de ativação reenviado!',
        description: res.email_sent
          ? `Novo link enviado para ${res.email}.`
          : 'Novo link gerado — copie abaixo e envie ao operador.',
      })
      await refreshUsers()
    } catch (err: any) {
      console.error('Error resending activation:', err)
      toast({
        title: 'Erro ao reenviar link',
        description: err?.message || 'Não foi possível reenviar o link de ativação.',
        variant: 'destructive',
      })
    } finally {
      setIsRecovering(false)
    }
  }

  // (2) Redefinir acesso — operador JÁ verificado com senha perdida:
  // invalida a senha antiga e gera novo link de ativação (/ativar?token=).
  const handleResetAccess = async (targetEmail?: string) => {
    const emailToRecover = (targetEmail || conflictEmail || '').trim().toLowerCase()
    if (!emailToRecover) {
      toast({
        title: 'E-mail necessário',
        description: 'Informe o e-mail do operador para redefinir o acesso.',
        variant: 'destructive',
      })
      return
    }

    const knownUser = allUsers.find((u) => (u.email || '').trim().toLowerCase() === emailToRecover)
    const isConfirmed =
      knownUser && window.confirm
        ? window.confirm(
            `Redefinir o acesso de ${knownUser.name} (${emailToRecover})? A senha atual será invalidada e um novo link de ativação será enviado.`,
          )
        : true
    if (!isConfirmed) return

    setIsRecovering(true)
    try {
      const res = await userService.resetOperatorAccess(emailToRecover)
      setRecoveryResult({
        name: res.name,
        email: res.email,
        activationUrl: res.activation_url,
        emailSent: res.email_sent,
        mode: 'reset',
      })
      setConflictEmail(null)
      toast({
        title: 'Acesso redefinido!',
        description: res.email_sent
          ? `Instruções enviadas para ${res.email}. A senha anterior foi desativada.`
          : 'Novo link gerado — copie abaixo e envie ao operador.',
      })
      await refreshUsers()
    } catch (err: any) {
      console.error('Error resetting access:', err)
      toast({
        title: 'Erro ao redefinir acesso',
        description: err?.message || 'Não foi possível redefinir o acesso do operador.',
        variant: 'destructive',
      })
    } finally {
      setIsRecovering(false)
    }
  }

  const handleCopyLink = (url: string) => {
    navigator.clipboard.writeText(url)
    toast({
      title: 'Link copiado!',
      description: 'O link de ativação foi copiado para sua área de transferência.',
    })
  }

  const getUserSectorsList = (u?: UserRecord | null): string[] => {
    if (!u) return []
    const list: string[] = []
    if (Array.isArray(u.setores)) {
      u.setores.forEach((s) => {
        const trimmed = (s || '').trim()
        if (trimmed && !list.includes(trimmed)) list.push(trimmed)
      })
    }
    if (u.sector && !list.includes(u.sector.trim())) {
      list.push(u.sector.trim())
    }
    return list
  }

  const handleOpenEdit = (user: UserRecord) => {
    setUserToEdit(user)
    setEditName(user.name)
    const sectors = getUserSectorsList(user)
    setEditSelectedSectors(sectors.length > 0 ? sectors : [allSectors[0]?.name || 'Geral'])
    setEditRole((user.role as 'gestor' | 'colaborador') || 'colaborador')
    setEditAvatarFile(null)
    setEditAvatarPreview(null)
    setRemoveEditAvatar(false)
  }

  const handleEditAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      toast({
        title: 'Arquivo inválido',
        description: 'Selecione uma imagem válida (JPG, PNG, WEBP).',
        variant: 'destructive',
      })
      return
    }

    try {
      const compressed = await resizeAndCompressImage(file, 512, 0.85)
      setEditAvatarFile(compressed)
      setEditAvatarPreview(URL.createObjectURL(compressed))
      setRemoveEditAvatar(false)
    } catch (err: any) {
      toast({
        title: 'Erro ao processar foto',
        description: err?.message || 'Falha ao processar a imagem.',
        variant: 'destructive',
      })
    }
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userToEdit) return
    if (!editName.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome do operador.',
        variant: 'destructive',
      })
      return
    }

    if (editSelectedSectors.length === 0) {
      toast({
        title: 'Setor obrigatório',
        description: 'Selecione pelo menos um setor para o operador.',
        variant: 'destructive',
      })
      return
    }

    setIsSavingEdit(true)
    try {
      const primarySector = editSelectedSectors[0]
      // 1. Atualizar campos cadastrais (e opcionalmente avatar via FormData se houver novo arquivo)
      if (editAvatarFile) {
        const formData = new FormData()
        formData.append('name', editName.trim())
        formData.append('sector', primarySector)
        formData.append('setores', JSON.stringify(editSelectedSectors))
        formData.append('role', editRole)
        formData.append('avatar', editAvatarFile)
        await userService.updateUser(userToEdit.id, formData)
      } else if (removeEditAvatar) {
        await userService.updateUser(userToEdit.id, {
          name: editName.trim(),
          sector: primarySector,
          setores: editSelectedSectors,
          role: editRole,
          avatar: null as any,
        })
      } else {
        await userService.updateUser(userToEdit.id, {
          name: editName.trim(),
          sector: primarySector,
          setores: editSelectedSectors,
          role: editRole,
        })
      }

      toast({
        title: 'Operador atualizado',
        description: `Os dados de ${editName} foram atualizados com sucesso.`,
      })
      setUserToEdit(null)
      await refreshUsers()
    } catch (err: any) {
      console.error('Error updating operator:', err)
      toast({
        title: 'Erro ao atualizar operador',
        description: err?.message || 'Não foi possível salvar as alterações.',
        variant: 'destructive',
      })
    } finally {
      setIsSavingEdit(false)
    }
  }

  const handleOpenDelete = async (user: UserRecord) => {
    setUserToDelete(user)
    setLoadingDeleteStats(true)
    setDeleteStats(null)
    try {
      const stats = await userService.getOperatorStats(user.id)
      setDeleteStats(stats)
    } catch (err) {
      console.error('Error fetching operator stats for delete:', err)
    } finally {
      setLoadingDeleteStats(false)
    }
  }

  const handleDeleteUser = async () => {
    if (!userToDelete) return
    setIsDeleting(true)
    try {
      await userService.delete(userToDelete.id)
      toast({
        title: 'Operador removido',
        description: `O cadastro de ${userToDelete.name} foi excluído do sistema.`,
      })
      setUserToDelete(null)
      await refreshUsers()
    } catch (err: any) {
      toast({
        title: 'Erro ao excluir operador',
        description: err?.message || 'Não foi possível excluir o operador.',
        variant: 'destructive',
      })
    } finally {
      setIsDeleting(false)
    }
  }

  const toggleSectorSelection = (
    sectorName: string,
    currentList: string[],
    setList: (val: string[]) => void,
  ) => {
    if (currentList.includes(sectorName)) {
      if (currentList.length === 1) {
        toast({
          title: 'Aviso',
          description: 'O operador deve pertencer a pelo menos um setor.',
        })
        return
      }
      setList(currentList.filter((s) => s !== sectorName))
    } else {
      setList([...currentList, sectorName])
    }
  }

  const filteredUsers = allUsers.filter((u) => {
    const sectors = getUserSectorsList(u).join(' ').toLowerCase()
    return (
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      sectors.includes(searchTerm.toLowerCase())
    )
  })

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-[760px] max-h-[90vh] overflow-y-auto bg-[#161922] border-white/10 p-0">
          <DialogHeader className="p-6 pb-4 border-b border-white/10 bg-[#1B1F2A]/60">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#D4AF37] flex items-center justify-center text-[#0B0C11] shadow-md shadow-[#D4AF37]/20">
                <Users className="w-5 h-5 text-[#0B0C11]" />
              </div>
              <div>
                <DialogTitle className="text-xl font-bold text-[#F8FAFC]">
                  Cadastro & Gestão de Operadores
                </DialogTitle>
                <DialogDescription className="text-xs text-[#94A3B8] mt-0.5">
                  Cadastre novos operadores com envio de e-mail com link de validação e ativação de
                  acesso.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-6 space-y-6">
            {/* New Operator Form */}
            <Card className="border-[#D4AF37]/20 bg-[#1B1F2A]/60 shadow-xs">
              <CardHeader className="p-4 pb-2 border-b border-[#D4AF37]/10">
                <CardTitle className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#D4AF37]" />
                  Cadastrar Novo Operador
                </CardTitle>
                <CardDescription className="text-xs text-[#94A3B8]">
                  O operador receberá um e-mail transacional com link para validar o cadastro e
                  criar a própria senha.
                </CardDescription>
              </CardHeader>

              <CardContent className="p-4">
                <form onSubmit={handleInvite} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="op-name" className="text-xs font-semibold text-[#94A3B8]">
                        Nome Completo <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        id="op-name"
                        placeholder="Ex: Ana Paula Souza"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        className="text-xs h-9 bg-[#0B0C11] border-white/10 text-[#F8FAFC] placeholder:text-[#475569]"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="op-email" className="text-xs font-semibold text-[#94A3B8]">
                        E-mail Corporativo <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        id="op-email"
                        type="email"
                        placeholder="operador@empresa.com.br"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        className="text-xs h-9 bg-[#0B0C11] border-white/10 text-[#F8FAFC] placeholder:text-[#475569]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="op-role" className="text-xs font-semibold text-[#94A3B8]">
                        Nível de Acesso (Perfil) <span className="text-rose-500">*</span>
                      </Label>
                      <Select
                        value={role}
                        onValueChange={(v) => setRole(v as 'gestor' | 'colaborador')}
                      >
                        <SelectTrigger
                          id="op-role"
                          className="text-xs h-9 bg-[#0B0C11] border-white/10 text-[#F8FAFC]"
                        >
                          <SelectValue placeholder="Selecione o perfil" />
                        </SelectTrigger>
                        <SelectContent className="bg-[#161922] border-white/10">
                          <SelectItem value="colaborador" className="text-xs">
                            Colaborador (Vê setores atribuídos)
                          </SelectItem>
                          <SelectItem value="gestor" className="text-xs">
                            Gestor (Visão global e regras de setor)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1 sm:col-span-1">
                      <Label className="text-xs font-semibold text-[#94A3B8]">
                        Setores de Atuação <span className="text-rose-500">*</span>
                      </Label>
                      <p className="text-[10px] text-[#64748B]">
                        O primeiro selecionado é o primário. Clique para alternar.
                      </p>
                    </div>
                  </div>

                  {/* Multi-select chips for new operator */}
                  <div className="space-y-1.5 p-3 bg-[#0B0C11] rounded-xl border border-white/10">
                    <div className="flex flex-wrap gap-1.5">
                      {allSectors.map((s, idx) => {
                        const isSelected = selectedSectors.includes(s.name)
                        const isPrimary = selectedSectors[0] === s.name
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() =>
                              toggleSectorSelection(s.name, selectedSectors, setSelectedSectors)
                            }
                            className={`text-xs px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1.5 transition-all ${
                              isSelected
                                ? isPrimary
                                  ? 'bg-[#D4AF37] text-[#0B0C11] border-[#D4AF37] shadow-xs'
                                  : 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/40 hover:bg-[#D4AF37]/30'
                                : 'bg-transparent text-[#94A3B8] border-white/10 hover:border-white/20 hover:text-[#F8FAFC]'
                            }`}
                          >
                            <span>{s.name}</span>
                            {isPrimary && (
                              <span className="text-[9px] px-1 py-0 rounded bg-[#0B0C11]/20 font-bold uppercase">
                                Primário
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <p className="text-[11px] text-[#94A3B8] flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                      O acesso só é liberado após a validação e definição de senha pelo link.
                    </p>

                    <Button
                      type="submit"
                      disabled={isSubmitting || !name.trim() || !email.trim()}
                      className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] font-semibold text-xs h-9 gap-1.5 shadow-sm"
                    >
                      {isSubmitting ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      Enviar Convite de Acesso
                    </Button>
                  </div>
                </form>

                {/* Recovery conflict: e-mail already exists — offer rescue actions */}
                {conflictEmail && !lastInviteResult && (
                  <div className="mt-4 p-3 bg-amber-500/10 rounded-xl border border-amber-500/20 space-y-2 animate-fade-in text-xs text-amber-400">
                    <div className="flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5 text-amber-400">
                        <AlertTriangle className="w-4 h-4 text-amber-400" />
                        E-mail já cadastrado: {conflictEmail}
                      </span>
                      <Badge
                        variant="outline"
                        className="bg-amber-500/10 text-amber-400 border-amber-500/30 text-[10px]"
                      >
                        Resgate de Acesso
                      </Badge>
                    </div>
                    <p className="text-[11px] text-amber-400/90 leading-relaxed">
                      Já existe um operador com este e-mail. Escolha a ação adequada: se a conta
                      ainda não foi ativada, reenvie o link de ativação; se a senha foi perdida,
                      redefina o acesso (a senha atual será invalidada).
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        disabled={isRecovering}
                        onClick={() => handleResendActivation(conflictEmail)}
                        className="h-7 px-2 text-xs font-semibold gap-1 bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] border border-[#D4AF37]"
                      >
                        {isRecovering ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <Send className="w-3 h-3" />
                        )}
                        Reenviar link de ativação
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isRecovering}
                        onClick={() => handleResetAccess(conflictEmail)}
                        className="h-7 px-2 text-xs font-semibold gap-1 text-amber-400 border-amber-500/30 hover:bg-amber-500/10"
                      >
                        {isRecovering ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <ShieldAlert className="w-3 h-3" />
                        )}
                        Redefinir acesso
                      </Button>
                    </div>
                  </div>
                )}

                {/* Banner with last invite generated */}
                {lastInviteResult && (
                  <div className="mt-4 p-3 bg-emerald-500/10 rounded-xl border border-emerald-500/20 space-y-2 animate-fade-in text-xs text-emerald-400">
                    <div className="flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5 text-emerald-400">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        Convite gerado para {lastInviteResult.name} ({lastInviteResult.email})
                      </span>
                      <Badge
                        variant="outline"
                        className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 text-[10px]"
                      >
                        {lastInviteResult.emailSent ? 'E-mail Enviado' : 'Link Pronto'}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-emerald-400/90 leading-relaxed">
                      Link de ativação gerado. O operador pode clicar no link do e-mail ou você pode
                      copiar diretamente:
                    </p>
                    <div className="flex items-center gap-2 bg-[#0B0C11] p-2 rounded-lg border border-emerald-500/20">
                      <code className="text-[11px] text-emerald-400 font-mono truncate flex-1">
                        {lastInviteResult.activationUrl}
                      </code>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleCopyLink(lastInviteResult.activationUrl)}
                        className="h-7 px-2 text-xs font-semibold gap-1 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
                      >
                        <Copy className="w-3 h-3" />
                        Copiar Link
                      </Button>
                    </div>
                  </div>
                )}

                {/* Banner with recovery result (resend activation / reset access) */}
                {recoveryResult && (
                  <div
                    className={`mt-4 p-3 rounded-xl border space-y-2 animate-fade-in text-xs ${
                      recoveryResult.mode === 'reset'
                        ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                        : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5">
                        {recoveryResult.mode === 'reset' ? (
                          <>
                            <ShieldAlert className="w-4 h-4 text-amber-400" />
                            Acesso redefinido para {recoveryResult.name} ({recoveryResult.email})
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            Link reenviado para {recoveryResult.name} ({recoveryResult.email})
                          </>
                        )}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${
                          recoveryResult.mode === 'reset'
                            ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                        }`}
                      >
                        {recoveryResult.emailSent ? 'E-mail Enviado' : 'Link Pronto'}
                      </Badge>
                    </div>
                    <p className="text-[11px] opacity-90 leading-relaxed">
                      {recoveryResult.mode === 'reset'
                        ? 'A senha anterior foi invalidada. O operador deve abrir o link abaixo, definir uma nova senha e então entrar.'
                        : 'Novo link de ativação gerado para o cadastro existente (sem duplicar registro). O operador pode usar o e-mail ou o link abaixo:'}
                    </p>
                    <div
                      className={`flex items-center gap-2 bg-[#0B0C11] p-2 rounded-lg border ${
                        recoveryResult.mode === 'reset'
                          ? 'border-amber-500/20'
                          : 'border-emerald-500/20'
                      }`}
                    >
                      <code className="text-[11px] font-mono truncate flex-1">
                        {recoveryResult.activationUrl}
                      </code>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleCopyLink(recoveryResult.activationUrl)}
                        className={`h-7 px-2 text-xs font-semibold gap-1 ${
                          recoveryResult.mode === 'reset'
                            ? 'text-amber-400 border-amber-500/30 hover:bg-amber-500/10'
                            : 'text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10'
                        }`}
                      >
                        <Copy className="w-3 h-3" />
                        Copiar Link
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Existing Operators List */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#D4AF37]" />
                    Operadores Registrados ({allUsers.length})
                  </h4>
                  <p className="text-xs text-[#94A3B8]">
                    Lista de todos os operadores e seus respectivos status de acesso
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
                  <Input
                    placeholder="Buscar operador..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8 text-xs h-8 bg-[#0B0C11] border-white/10 text-[#F8FAFC] placeholder:text-[#475569]"
                  />
                </div>
              </div>

              <div className="border border-white/10 rounded-xl divide-y divide-white/5 max-h-72 overflow-y-auto">
                {filteredUsers.length === 0 ? (
                  <div className="py-8 text-center text-[#64748B] text-xs">
                    Nenhum operador encontrado.
                  </div>
                ) : (
                  filteredUsers.map((user) => {
                    const isSelf = user.id === currentUser?.id
                    return (
                      <div
                        key={user.id}
                        className="p-3 flex items-center justify-between gap-3 hover:bg-[#1B1F2A]/60 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar
                            user={user}
                            className="w-8 h-8 ring-1 ring-white/10"
                            fallbackClassName="text-xs font-bold"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-[#F8FAFC] truncate">
                                {user.name}
                              </span>
                              {isSelf && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#D4AF37]/10 text-[#D4AF37] font-semibold">
                                  Você
                                </span>
                              )}
                              <Badge
                                variant="outline"
                                className={`text-[9px] px-1.5 py-0 h-4 ${
                                  user.role === 'gestor'
                                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                    : 'bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/30'
                                }`}
                              >
                                {user.role === 'gestor' ? 'Gestor' : 'Colaborador'}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-[#94A3B8] mt-0.5">
                              <span className="truncate">{user.email}</span>
                              <span>•</span>
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="font-medium text-[#CBD5E1]">Setores:</span>
                                {getUserSectorsList(user).map((sec, idx) => (
                                  <Badge
                                    key={idx}
                                    variant="outline"
                                    className="text-[9px] px-1.5 py-0 h-3.5 bg-white/5 border-white/10 text-[#CBD5E1]"
                                  >
                                    {sec}
                                    {idx === 0 && (
                                      <span className="ml-1 text-[8px] text-[#D4AF37] font-bold">
                                        ★
                                      </span>
                                    )}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {user.verified ? (
                            <Badge
                              variant="outline"
                              className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[10px] font-semibold gap-1"
                            >
                              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                              Ativo
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="bg-amber-500/10 text-amber-400 border-amber-500/20 text-[10px] font-semibold gap-1"
                            >
                              <Clock className="w-3 h-3 text-amber-400" />
                              Aguardando Ativação
                            </Badge>
                          )}

                          {/* Access recovery: resend activation (unverified) / reset access (verified) */}
                          {!isSelf && (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={isRecovering}
                              onClick={() =>
                                user.verified
                                  ? handleResetAccess(user.email)
                                  : handleResendActivation(user.email)
                              }
                              className="h-8 w-8 p-0 text-[#64748B] hover:text-amber-400 hover:bg-[#1B1F2A] rounded-lg"
                              title={
                                user.verified
                                  ? 'Redefinir acesso (gerar novo link de ativação e invalidar a senha atual)'
                                  : 'Reenviar link de ativação'
                              }
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                            </Button>
                          )}

                          {/* Edit button: allowed for all operators */}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenEdit(user)}
                            className="h-8 w-8 p-0 text-[#64748B] hover:text-[#D4AF37] hover:bg-[#1B1F2A] rounded-lg"
                            title="Editar operador e setor"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Button>

                          {!isSelf && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleOpenDelete(user)}
                              className="h-8 w-8 p-0 text-[#64748B] hover:text-rose-400 hover:bg-[#1B1F2A] rounded-lg"
                              title="Excluir operador"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="p-4 bg-[#1B1F2A]/60 border-t border-white/10">
            <Button
              variant="outline"
              onClick={onClose}
              className="text-xs border-white/10 bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Operator Modal */}
      <Dialog open={Boolean(userToEdit)} onOpenChange={() => setUserToEdit(null)}>
        <DialogContent className="sm:max-w-[480px] bg-[#161922] border-white/10">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
              <Edit2 className="w-4 h-4 text-[#D4AF37]" />
              Editar Dados do Operador
            </DialogTitle>
            <DialogDescription className="text-xs text-[#94A3B8]">
              Altere o setor ou o nível de acesso de {userToEdit?.name}.
            </DialogDescription>
          </DialogHeader>

          {userToEdit && (
            <form onSubmit={handleSaveEdit} className="space-y-4 pt-2">
              {/* Operator Avatar preview and upload */}
              <div className="flex items-center gap-4 p-3 bg-[#0F111A] rounded-xl border border-white/10">
                <div className="relative shrink-0">
                  <UserAvatar
                    user={removeEditAvatar ? { ...userToEdit, avatar: undefined } : userToEdit}
                    avatarUrl={editAvatarPreview || (removeEditAvatar ? null : undefined)}
                    className="w-14 h-14 ring-2 ring-white/10 shadow-xs text-base"
                  />
                  <button
                    type="button"
                    onClick={() => editFileInputRef.current?.click()}
                    title="Alterar foto do operador"
                    className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] flex items-center justify-center shadow-xs border border-white/10"
                  >
                    <Camera className="w-3 h-3" />
                  </button>
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <span className="text-xs font-semibold text-[#F8FAFC] block">
                    Foto de Perfil do Operador
                  </span>
                  <p className="text-[11px] text-[#94A3B8]">
                    Defina uma foto ou remova para utilizar as iniciais com cor determinística.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => editFileInputRef.current?.click()}
                      className="h-7 text-xs px-2 border-white/10 text-[#CBD5E1] hover:bg-[#1B1F2A] gap-1"
                    >
                      <Upload className="w-3 h-3 text-[#D4AF37]" />
                      Alterar Foto
                    </Button>

                    {(userToEdit.avatar || editAvatarPreview) && !removeEditAvatar && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditAvatarFile(null)
                          setEditAvatarPreview(null)
                          setRemoveEditAvatar(true)
                        }}
                        className="h-7 text-xs px-2 text-rose-400 hover:bg-rose-500/10 hover:text-rose-400 gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remover Foto
                      </Button>
                    )}

                    {removeEditAvatar && (
                      <span className="text-[10px] text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                        Foto será removida ao salvar
                      </span>
                    )}
                  </div>
                </div>

                <input
                  ref={editFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleEditAvatarChange}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-name" className="text-xs font-semibold text-[#94A3B8]">
                  Nome Completo <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="edit-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  className="text-xs h-9 bg-[#0B0C11] border-white/10 text-[#F8FAFC]"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold text-[#94A3B8]">E-mail Corporativo</Label>
                <Input
                  value={userToEdit.email || 'Não informado'}
                  disabled
                  className="text-xs h-9 bg-[#0F111A] border-white/10 text-[#64748B] cursor-not-allowed"
                />
                <p className="text-[10px] text-[#64748B]">
                  O e-mail é a chave de login e ativação do operador.
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-[#94A3B8]">
                    Setores de Atuação <span className="text-rose-500">*</span>
                  </Label>
                  <span className="text-[10px] text-[#64748B]">
                    O 1º setor é o primário. Clique para adicionar/remover.
                  </span>
                </div>

                <div className="p-3 bg-[#0B0C11] rounded-xl border border-white/10 flex flex-wrap gap-1.5">
                  {allSectors.map((s) => {
                    const isSelected = editSelectedSectors.includes(s.name)
                    const isPrimary = editSelectedSectors[0] === s.name
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          toggleSectorSelection(s.name, editSelectedSectors, setEditSelectedSectors)
                        }
                        className={`text-xs px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1.5 transition-all ${
                          isSelected
                            ? isPrimary
                              ? 'bg-[#D4AF37] text-[#0B0C11] border-[#D4AF37] shadow-xs'
                              : 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/40 hover:bg-[#D4AF37]/30'
                            : 'bg-transparent text-[#94A3B8] border-white/10 hover:border-white/20 hover:text-[#F8FAFC]'
                        }`}
                      >
                        <span>{s.name}</span>
                        {isPrimary && (
                          <span className="text-[9px] px-1 py-0 rounded bg-[#0B0C11]/20 font-bold uppercase">
                            Primário
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-role" className="text-xs font-semibold text-[#94A3B8]">
                  Nível de Acesso (Perfil) <span className="text-rose-500">*</span>
                </Label>
                <Select
                  value={editRole}
                  onValueChange={(v) => setEditRole(v as 'gestor' | 'colaborador')}
                >
                  <SelectTrigger
                    id="edit-role"
                    className="text-xs h-9 bg-[#0B0C11] border-white/10 text-[#F8FAFC]"
                  >
                    <SelectValue placeholder="Selecione o perfil" />
                  </SelectTrigger>
                  <SelectContent className="bg-[#161922] border-white/10">
                    <SelectItem value="colaborador" className="text-xs">
                      Colaborador (Vê apenas seu setor)
                    </SelectItem>
                    <SelectItem value="gestor" className="text-xs">
                      Gestor (Visão global e regras de setor)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <DialogFooter className="pt-3 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setUserToEdit(null)}
                  disabled={isSavingEdit}
                  className="text-xs border-white/10 bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingEdit}
                  className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs font-semibold gap-1.5"
                >
                  {isSavingEdit && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  Salvar Alterações
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirm deletion alert dialog */}
      <AlertDialog open={Boolean(userToDelete)} onOpenChange={() => setUserToDelete(null)}>
        <AlertDialogContent className="bg-[#161922] border-white/10 sm:max-w-[480px]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold flex items-center gap-2 text-rose-400">
              <ShieldAlert className="w-5 h-5 text-rose-400" />
              Excluir cadastro de operador?
            </AlertDialogTitle>
            <div className="text-xs text-[#94A3B8] leading-relaxed space-y-3 pt-1">
              <p>
                Você está prestes a excluir o acesso de{' '}
                <strong className="text-[#F8FAFC]">"{userToDelete?.name}"</strong>
                {userToDelete?.email ? (
                  <>
                    {' '}
                    (<strong className="text-[#CBD5E1]">{userToDelete.email}</strong>)
                  </>
                ) : null}
                . O operador perderá o acesso ao Inflow imediatamente.
              </p>

              {loadingDeleteStats ? (
                <div className="p-3 bg-[#0F111A] rounded-xl border border-white/10 flex items-center justify-center gap-2 text-[#94A3B8]">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
                  <span>Verificando vínculos do operador...</span>
                </div>
              ) : deleteStats &&
                (deleteStats.tasksCount > 0 ||
                  deleteStats.appointmentsCount > 0 ||
                  deleteStats.leadsCount > 0) ? (
                <div className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/20 space-y-1.5">
                  <div className="font-bold flex items-center gap-1.5 text-amber-400 text-xs">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Aviso de Vínculos Registrados:</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-[11px] text-amber-400/90 pl-1">
                    {deleteStats.tasksCount > 0 && (
                      <li>
                        <strong>{deleteStats.tasksCount}</strong> tarefa(s) atribuída(s) no quadro.
                      </li>
                    )}
                    {deleteStats.appointmentsCount > 0 && (
                      <li>
                        <strong>{deleteStats.appointmentsCount}</strong> compromisso(s) na agenda.
                      </li>
                    )}
                    {deleteStats.leadsCount > 0 && (
                      <li>
                        <strong>{deleteStats.leadsCount}</strong> lead(s) sob responsabilidade deste
                        operador.
                      </li>
                    )}
                  </ul>
                  <p className="text-[11px] text-amber-400/80 pt-1 border-t border-amber-500/20">
                    Ao confirmar, os vínculos serão automaticamente desatribuídos mantendo o
                    histórico no sistema.
                  </p>
                </div>
              ) : null}
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="pt-2">
            <AlertDialogCancel
              disabled={isDeleting}
              className="text-xs border-white/10 bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                handleDeleteUser()
              }}
              disabled={isDeleting || loadingDeleteStats}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold gap-1.5"
            >
              {isDeleting ? <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
              Confirmar Exclusão
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
