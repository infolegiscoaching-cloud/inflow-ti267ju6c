import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Building2,
  Shield,
  Plus,
  Edit2,
  Trash2,
  Users,
  UserPlus,
  UserMinus,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  Layers,
  KanbanSquare,
  CalendarDays,
  CheckSquare2,
  MessageSquare,
  Info,
  Sparkles,
  ShieldAlert,
  ArrowRight,
  ShieldCheck,
  ChevronRight,
  FolderLock,
  ExternalLink,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { sectorService, userService } from '@/services/dataService'
import { toast } from '@/hooks/use-toast'
import type { SectorRecord, UserRecord } from '@/types'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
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
import { UserAvatar } from '@/components/UserAvatar'
import { OperatorManagementModal } from '@/components/OperatorManagementModal'

export const SectorManagementView: React.FC = () => {
  const { currentUser, allUsers, allSectors, refreshUsers, refreshSectors, getUserSectors } =
    useAuth()

  const [sectors, setSectors] = useState<SectorRecord[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [searchTerm, setSearchTerm] = useState<string>('')
  const [selectedSectorId, setSelectedSectorId] = useState<string | null>(null)

  // Modals state
  const [isSectorModalOpen, setIsSectorModalOpen] = useState<boolean>(false)
  const [sectorToEdit, setSectorToEdit] = useState<SectorRecord | null>(null)
  const [sectorName, setSectorName] = useState<string>('')
  const [sectorDesc, setSectorDesc] = useState<string>('')
  const [savingSector, setSavingSector] = useState<boolean>(false)

  // Delete modal state
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false)
  const [sectorToDelete, setSectorToDelete] = useState<SectorRecord | null>(null)
  const [deleteStats, setDeleteStats] = useState<{
    usersCount: number
    tasksCount: number
    appointmentsCount: number
    routinesCount: number
    checklistsCount: number
    channelsCount: number
  } | null>(null)
  const [loadingDeleteStats, setLoadingDeleteStats] = useState<boolean>(false)
  const [deletingSector, setDeletingSector] = useState<boolean>(false)

  // Add member modal state
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState<boolean>(false)
  const [targetSectorForMember, setTargetSectorForMember] = useState<SectorRecord | null>(null)
  const [selectedUserIdToAdd, setSelectedUserIdToAdd] = useState<string>('')
  const [addingMember, setAddingMember] = useState<boolean>(false)

  // Remove member state
  const [memberToRemove, setMemberToRemove] = useState<UserRecord | null>(null)
  const [isRemoveMemberModalOpen, setIsRemoveMemberModalOpen] = useState<boolean>(false)
  const [removingMember, setRemovingMember] = useState<boolean>(false)

  // Modal de cadastro/convite de operadores (reutilizado de MainLayout/CommercialModule)
  const [isOperatorsModalOpen, setIsOperatorsModalOpen] = useState<boolean>(false)

  // Load sectors from DB
  const loadSectors = useCallback(async () => {
    setLoading(true)
    try {
      const list = await sectorService.getAll()
      setSectors(list)
      if (list.length > 0 && !selectedSectorId) {
        setSelectedSectorId(list[0].id)
      }
    } catch (err) {
      console.error('Error loading sectors:', err)
      toast({
        title: 'Erro ao carregar setores',
        description: 'Não foi possível carregar a lista de setores do banco de dados.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [selectedSectorId])

  useEffect(() => {
    loadSectors()
  }, [loadSectors])

  // Active selected sector object
  const activeSector = useMemo(() => {
    if (!selectedSectorId && sectors.length > 0) return sectors[0]
    return sectors.find((s) => s.id === selectedSectorId) || sectors[0] || null
  }, [sectors, selectedSectorId])

  // Filtered sectors list for sidebar/cards
  const filteredSectors = useMemo(() => {
    if (!searchTerm.trim()) return sectors
    const term = searchTerm.toLowerCase()
    return sectors.filter(
      (s) =>
        s.name.toLowerCase().includes(term) ||
        (s.description && s.description.toLowerCase().includes(term)),
    )
  }, [sectors, searchTerm])

  // Members per sector computed from registered users (allUsers)
  const sectorMembersMap = useMemo(() => {
    const map = new Map<string, UserRecord[]>()
    sectors.forEach((s) => {
      map.set(s.name, [])
    })

    allUsers.forEach((u) => {
      const uSectors = getUserSectors(u)
      if (uSectors.length > 0) {
        uSectors.forEach((secName) => {
          if (!map.has(secName)) {
            map.set(secName, [])
          }
          if (!map.get(secName)!.some((existingUser) => existingUser.id === u.id)) {
            map.get(secName)!.push(u)
          }
        })
      } else if (u.sector) {
        if (!map.has(u.sector)) {
          map.set(u.sector, [])
        }
        if (!map.get(u.sector)!.some((existingUser) => existingUser.id === u.id)) {
          map.get(u.sector)!.push(u)
        }
      }
    })

    return map
  }, [sectors, allUsers, getUserSectors])

  // Available users to ADD to target sector (registered users not currently in this sector)
  const availableUsersToAdd = useMemo(() => {
    if (!targetSectorForMember) return []
    const targetNorm = targetSectorForMember.name.trim().toLowerCase()
    return allUsers.filter((u) => {
      const uSectors = getUserSectors(u).map((s) => s.trim().toLowerCase())
      return !uSectors.includes(targetNorm) && (u.sector || '').trim().toLowerCase() !== targetNorm
    })
  }, [allUsers, targetSectorForMember, getUserSectors])

  // Handlers for Create/Edit Sector
  const handleOpenCreateModal = () => {
    setSectorToEdit(null)
    setSectorName('')
    setSectorDesc('')
    setIsSectorModalOpen(true)
  }

  const handleOpenEditModal = (sec: SectorRecord) => {
    setSectorToEdit(sec)
    setSectorName(sec.name)
    setSectorDesc(sec.description || '')
    setIsSectorModalOpen(true)
  }

  const handleSaveSector = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanName = sectorName.trim()
    if (!cleanName) {
      toast({
        title: 'Nome obrigatório',
        description: 'Por favor, informe o nome do setor.',
        variant: 'destructive',
      })
      return
    }

    setSavingSector(true)
    try {
      if (sectorToEdit) {
        const oldName = sectorToEdit.name
        await sectorService.update(sectorToEdit.id, {
          name: cleanName,
          description: sectorDesc.trim(),
        })

        // If name changed, synchronize references across users, tasks, etc.
        if (oldName !== cleanName) {
          await sectorService.renameSectorEverywhere(oldName, cleanName)
          await refreshUsers()
        }

        toast({
          title: 'Setor atualizado com sucesso!',
          description: `O setor "${cleanName}" foi atualizado e propagado no sistema.`,
        })
      } else {
        // Check if name already exists
        const exists = sectors.some((s) => s.name.toLowerCase() === cleanName.toLowerCase())
        if (exists) {
          toast({
            title: 'Setor já existe',
            description: `Já existe um setor cadastrado com o nome "${cleanName}".`,
            variant: 'destructive',
          })
          setSavingSector(false)
          return
        }

        const created = await sectorService.create({
          name: cleanName,
          description: sectorDesc.trim(),
        })

        setSelectedSectorId(created.id)
        toast({
          title: 'Novo setor cadastrado!',
          description: `O setor "${cleanName}" foi criado e já está disponível em todo o sistema.`,
        })
      }

      await refreshSectors()
      await loadSectors()
      setIsSectorModalOpen(false)
    } catch (err: any) {
      console.error('Error saving sector:', err)
      toast({
        title: 'Erro ao salvar setor',
        description: err?.message || 'Ocorreu um erro ao persistir o setor.',
        variant: 'destructive',
      })
    } finally {
      setSavingSector(false)
    }
  }

  // Handlers for Delete Sector (with dependency detection)
  const handleOpenDeleteModal = async (sec: SectorRecord) => {
    setSectorToDelete(sec)
    setIsDeleteModalOpen(true)
    setLoadingDeleteStats(true)
    setDeleteStats(null)

    try {
      const stats = await sectorService.getSectorStats(sec.name)
      setDeleteStats(stats)
    } catch (err) {
      console.error('Error fetching dependencies:', err)
    } finally {
      setLoadingDeleteStats(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!sectorToDelete) return
    setDeletingSector(true)
    try {
      await sectorService.delete(sectorToDelete.id)

      toast({
        title: 'Setor excluído',
        description: `O setor "${sectorToDelete.name}" foi removido do sistema.`,
      })

      setIsDeleteModalOpen(false)
      setSectorToDelete(null)
      await refreshSectors()
      await loadSectors()
    } catch (err: any) {
      console.error('Error deleting sector:', err)
      toast({
        title: 'Erro ao excluir setor',
        description: err?.message || 'Falha ao excluir o setor.',
        variant: 'destructive',
      })
    } finally {
      setDeletingSector(false)
    }
  }

  // Handlers for Adding Member to Sector
  const handleOpenAddMemberModal = (sec: SectorRecord) => {
    setTargetSectorForMember(sec)
    setSelectedUserIdToAdd('')
    setIsAddMemberModalOpen(true)
  }

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!targetSectorForMember || !selectedUserIdToAdd) {
      toast({
        title: 'Selecione um colaborador',
        description: 'Escolha um usuário cadastrado para vincular a este setor.',
        variant: 'destructive',
      })
      return
    }

    setAddingMember(true)
    try {
      const targetUser = allUsers.find((u) => u.id === selectedUserIdToAdd)
      const currentList = targetUser ? getUserSectors(targetUser) : []
      const updatedList = Array.from(new Set([...currentList, targetSectorForMember.name]))

      await userService.updateUser(selectedUserIdToAdd, {
        setores: updatedList,
        sector: targetSectorForMember.name,
      })

      toast({
        title: 'Colaborador adicionado!',
        description: `${targetUser?.name || 'O colaborador'} agora faz parte do setor "${targetSectorForMember.name}".`,
      })

      setIsAddMemberModalOpen(false)
      await refreshUsers()
    } catch (err: any) {
      console.error('Error adding member to sector:', err)
      toast({
        title: 'Erro ao vincular colaborador',
        description: err?.message || 'Não foi possível atualizar o setor do colaborador.',
        variant: 'destructive',
      })
    } finally {
      setAddingMember(false)
    }
  }

  // Handlers for Removing Member from Sector
  const handleOpenRemoveMemberModal = (user: UserRecord) => {
    setMemberToRemove(user)
    setIsRemoveMemberModalOpen(true)
  }

  const handleConfirmRemoveMember = async () => {
    if (!memberToRemove) return
    setRemovingMember(true)
    try {
      const currentList = getUserSectors(memberToRemove)
      const secToRemove = activeSector?.name || memberToRemove.sector || ''
      const updatedList = currentList.filter(
        (s) => s.trim().toLowerCase() !== secToRemove.trim().toLowerCase(),
      )
      const primarySector = updatedList[0] || 'Geral'

      await userService.updateUser(memberToRemove.id, {
        setores: updatedList,
        sector: primarySector,
      })

      toast({
        title: 'Colaborador desvinculado',
        description: `${memberToRemove.name} foi removido do setor "${secToRemove}".`,
      })

      setIsRemoveMemberModalOpen(false)
      setMemberToRemove(null)
      await refreshUsers()
    } catch (err: any) {
      console.error('Error removing member:', err)
      toast({
        title: 'Erro ao desvincular colaborador',
        description: err?.message || 'Não foi possível remover o colaborador do setor.',
        variant: 'destructive',
      })
    } finally {
      setRemovingMember(false)
    }
  }

  // Verification: Colaborador guard check (even if protected by router/menu)
  if (currentUser?.role !== 'gestor') {
    return (
      <div className="bg-[#161922] rounded-xl border border-rose-500/20 p-8 text-center space-y-4 max-w-lg mx-auto shadow-sm">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 text-rose-400 flex items-center justify-center mx-auto ring-8 ring-rose-500/5">
          <FolderLock className="w-7 h-7" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-[#F8FAFC]">Acesso Restrito ao Gestor</h3>
          <p className="text-xs text-[#94A3B8] mt-1">
            Esta tela é exclusiva para administradores e gestores do sistema Inflow para gerenciar
            departamentos, regras e alocação de equipe.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#161922] rounded-xl border border-white/10 shadow-xs p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 text-xs font-bold uppercase rounded-md bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#D4AF37]" />
                Menu Exclusivo do Gestor
              </span>
              <Badge
                variant="outline"
                className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-xs font-semibold"
              >
                {sectors.length} Setores Cadastrados
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-[#94A3B8] max-w-3xl">
              Cadastre e edite os departamentos da empresa, adicione colaboradores reais aos setores
              e controle como as informações e regras de visibilidade fluem no Inflow.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={loadSectors}
              disabled={loading}
              className="h-10 px-3 border-white/10 text-[#94A3B8] hover:bg-[#1B1F2A] hover:text-[#F8FAFC]"
              title="Recarregar setores"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>

            <Button
              onClick={() => setIsOperatorsModalOpen(true)}
              className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] shadow-sm gap-2 font-semibold text-sm h-10 px-4"
              title="Cadastrar ou convidar novos operadores para a equipe"
            >
              <UserPlus className="w-4 h-4" />
              Cadastrar operadores
            </Button>

            <Button
              onClick={handleOpenCreateModal}
              className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] shadow-sm gap-2 font-semibold text-sm h-10 px-4"
            >
              <Plus className="w-4 h-4" />
              Novo Setor
            </Button>
          </div>
        </div>

        {/* Explainability Banner */}
        <div className="mt-5 pt-4 flex items-start gap-2.5 bg-[#D4AF37]/5 p-3 rounded-xl border border-[#D4AF37]/15 text-xs text-[#CBD5E1]">
          <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong>Como funcionam as regras de setor no Inflow:</strong> Os colaboradores
            pertencentes a cada setor visualizam exclusivamente o conteúdo relacionado à sua área
            (Quadro Kanban, Agenda de Compromissos, Checklists e Canais de Chat). O perfil de gestor
            possui visão global de todos os setores.
          </div>
        </div>
      </div>

      {/* Main Grid: Left Sectors List | Right Sector Details & Members */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: List of Sectors */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="border-white/10 bg-[#161922] shadow-xs">
            <CardHeader className="p-4 border-b border-white/5 pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#D4AF37]" />
                  Setores da Organização
                </CardTitle>
                <span className="text-xs text-[#94A3B8] font-medium">
                  {filteredSectors.length} ativos
                </span>
              </div>

              {/* Search Bar */}
              <div className="relative mt-2">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
                <Input
                  placeholder="Buscar setor pelo nome..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 text-xs h-8 bg-[#0B0C11] border-white/10 text-[#F8FAFC] placeholder:text-[#475569]"
                />
              </div>
            </CardHeader>

            <CardContent className="p-2 space-y-1.5 max-h-[600px] overflow-y-auto">
              {loading ? (
                <div className="py-12 text-center text-[#64748B] space-y-2">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#D4AF37]" />
                  <p className="text-xs font-medium">Carregando setores...</p>
                </div>
              ) : filteredSectors.length === 0 ? (
                <div className="py-12 text-center text-[#64748B] space-y-2">
                  <Building2 className="w-8 h-8 mx-auto text-[#475569]" />
                  <p className="text-xs font-medium">Nenhum setor encontrado.</p>
                </div>
              ) : (
                filteredSectors.map((sec) => {
                  const isSelected = activeSector?.id === sec.id
                  const members = sectorMembersMap.get(sec.name) || []

                  return (
                    <div
                      key={sec.id}
                      onClick={() => setSelectedSectorId(sec.id)}
                      className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-[#D4AF37]/10 border-[#D4AF37]/40 ring-1 ring-[#D4AF37]/20'
                          : 'bg-[#0F111A] border-white/10 hover:bg-[#1B1F2A] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 border ${getSectorColor(
                            sec.name,
                          )}`}
                        >
                          {sec.name.substring(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <h4 className="text-xs font-bold text-[#F8FAFC] truncate">
                              {sec.name}
                            </h4>
                          </div>
                          <p className="text-[11px] text-[#94A3B8] truncate mt-0.5">
                            {sec.description || 'Sem descrição definida'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Badge
                          variant="secondary"
                          className="text-[10px] font-semibold px-2 py-0.5 bg-[#1B1F2A] text-[#94A3B8]"
                        >
                          <Users className="w-3 h-3 mr-1 text-[#64748B]" />
                          {members.length} {members.length === 1 ? 'membro' : 'membros'}
                        </Badge>
                        <ChevronRight
                          className={`w-4 h-4 transition-transform ${
                            isSelected ? 'text-[#D4AF37] translate-x-0.5' : 'text-[#475569]'
                          }`}
                        />
                      </div>
                    </div>
                  )
                })
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Active Sector Detail, Actions & Members List */}
        <div className="lg:col-span-7 space-y-6">
          {activeSector ? (
            <>
              {/* Active Sector Summary Card */}
              <Card className="border-white/10 bg-[#161922] shadow-xs">
                <CardHeader className="p-4 sm:p-5 border-b border-white/5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-sm border shadow-xs ${getSectorColor(
                          activeSector.name,
                        )}`}
                      >
                        {activeSector.name.substring(0, 3).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-lg font-black text-[#F8FAFC]">{activeSector.name}</h3>
                          <Badge
                            variant="outline"
                            className={`text-xs font-bold ${getSectorColor(activeSector.name)}`}
                          >
                            Setor Ativo
                          </Badge>
                        </div>
                        <p className="text-xs text-[#94A3B8] mt-0.5">
                          {activeSector.description || 'Sem descrição cadastrada'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenEditModal(activeSector)}
                        className="h-8 text-xs font-semibold border-white/10 bg-[#0F111A] text-[#CBD5E1] hover:bg-[#1B1F2A] hover:text-[#F8FAFC] gap-1.5"
                      >
                        <Edit2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                        Editar Setor
                      </Button>

                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleOpenDeleteModal(activeSector)}
                        className="h-8 text-xs font-semibold bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/30 hover:text-rose-300 gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Excluir
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                {/* Integration touchpoints summary */}
                <CardContent className="p-4 sm:p-5 bg-[#0F111A]/60">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-2.5 rounded-xl bg-[#161922] border border-white/10">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block mb-0.5">
                        Membros
                      </span>
                      <span className="text-base font-extrabold text-[#F8FAFC]">
                        {(sectorMembersMap.get(activeSector.name) || []).length}
                      </span>
                      <span className="text-[10px] text-[#94A3B8] block">colaboradores</span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#161922] border border-white/10">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block mb-0.5">
                        Quadro
                      </span>
                      <span className="text-base font-extrabold text-[#D4AF37]">Ativo</span>
                      <span className="text-[10px] text-[#94A3B8] block">Visibilidade Kanban</span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#161922] border border-white/10">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block mb-0.5">
                        Agenda
                      </span>
                      <span className="text-base font-extrabold text-sky-400">Integrada</span>
                      <span className="text-[10px] text-[#94A3B8] block">Urgências e prazos</span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#161922] border border-white/10">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block mb-0.5">
                        Chat
                      </span>
                      <span className="text-base font-extrabold text-violet-400">Habilitado</span>
                      <span className="text-[10px] text-[#94A3B8] block">Canais do setor</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Sector Members Management */}
              <Card className="border-white/10 bg-[#161922] shadow-xs">
                <CardHeader className="p-4 sm:p-5 border-b border-white/5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <CardTitle className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
                        <Users className="w-5 h-5 text-[#D4AF37]" />
                        Membros do Setor ({activeSector.name})
                      </CardTitle>
                      <CardDescription className="text-xs text-[#94A3B8]">
                        Colaboradores com acesso concedido a este setor nas regras de visibilidade
                      </CardDescription>
                    </div>

                    <Button
                      size="sm"
                      onClick={() => handleOpenAddMemberModal(activeSector)}
                      className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs font-semibold gap-1.5 shadow-2xs"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Adicionar Colaborador
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="p-0 divide-y divide-white/5">
                  {(sectorMembersMap.get(activeSector.name) || []).length === 0 ? (
                    <div className="py-12 text-center text-[#94A3B8] space-y-3 p-4">
                      <div className="w-12 h-12 rounded-full bg-[#1B1F2A] flex items-center justify-center mx-auto text-[#475569]">
                        <Users className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-[#CBD5E1]">
                          Nenhum membro vinculado
                        </h4>
                        <p className="text-xs text-[#64748B] max-w-sm mx-auto mt-0.5">
                          Este setor ainda não possui colaboradores vinculados. Clique em "Adicionar
                          Colaborador" para alocar membros da equipe cadastrados no sistema.
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenAddMemberModal(activeSector)}
                        className="text-xs font-semibold text-[#D4AF37] border-[#D4AF37]/30 hover:bg-[#D4AF37]/10"
                      >
                        <UserPlus className="w-3.5 h-3.5 mr-1" />
                        Alocar Primeiro Colaborador
                      </Button>
                    </div>
                  ) : (
                    (sectorMembersMap.get(activeSector.name) || []).map((user) => (
                      <div
                        key={user.id}
                        className="p-3.5 sm:px-5 flex items-center justify-between gap-3 hover:bg-[#1B1F2A]/60 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar
                            user={user}
                            name={user.name}
                            className="w-9 h-9 ring-1 ring-white/10 shadow-2xs"
                            fallbackClassName="text-xs font-bold"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h5 className="text-xs font-bold text-[#F8FAFC] truncate">
                                {user.name}
                              </h5>
                              <Badge
                                variant="outline"
                                className={`text-[9px] px-1.5 py-0 rounded ${
                                  user.role === 'gestor'
                                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                    : 'bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/30'
                                }`}
                              >
                                {user.role === 'gestor' ? 'Gestor' : 'Colaborador'}
                              </Badge>
                            </div>
                            <span className="text-[11px] text-[#94A3B8] truncate block">
                              {user.email}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenRemoveMemberModal(user)}
                            className="h-8 px-2.5 text-xs text-[#94A3B8] hover:text-rose-400 hover:bg-rose-500/10 gap-1 rounded-lg"
                            title="Remover deste setor"
                          >
                            <UserMinus className="w-3.5 h-3.5 text-rose-400" />
                            <span className="hidden sm:inline">Remover do Setor</span>
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </>
          ) : (
            <div className="bg-[#161922] rounded-xl border border-white/10 p-12 text-center text-[#64748B] space-y-2">
              <Building2 className="w-10 h-10 mx-auto text-[#475569]" />
              <p className="text-sm font-medium">
                Selecione um setor ao lado para visualizar os detalhes.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ======================================================== */}
      {/* DIALOG 1: CRIAR / EDITAR SETOR                           */}
      {/* ======================================================== */}
      <Dialog open={isSectorModalOpen} onOpenChange={setIsSectorModalOpen}>
        <DialogContent className="sm:max-w-[480px] bg-[#161922] border-white/10">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-[#F8FAFC]">
              {sectorToEdit ? 'Editar Setor' : 'Novo Setor'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#94A3B8]">
              {sectorToEdit
                ? 'Atualize o nome e descrição do setor. As mudanças refletem instantaneamente em todo o sistema.'
                : 'Cadastre um novo setor organizacional para segmentar tarefas, prazos, checklists e canais.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveSector} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="sector-name" className="text-xs font-semibold text-[#94A3B8]">
                Nome do Setor <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="sector-name"
                placeholder="Ex: Comercial, Financeiro, Jurídico..."
                value={sectorName}
                onChange={(e) => setSectorName(e.target.value)}
                className="bg-[#0B0C11] border-white/10 text-[#F8FAFC] text-sm focus-visible:ring-[#D4AF37]"
                required
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sector-desc" className="text-xs font-semibold text-[#94A3B8]">
                Descrição ou Atribuições
              </Label>
              <Textarea
                id="sector-desc"
                placeholder="Descreva as principais responsabilidades ou rotinas deste setor..."
                rows={3}
                value={sectorDesc}
                onChange={(e) => setSectorDesc(e.target.value)}
                className="bg-[#0B0C11] border-white/10 text-[#F8FAFC] text-sm focus-visible:ring-[#D4AF37]"
              />
            </div>

            <DialogFooter className="pt-3 border-t border-white/10 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsSectorModalOpen(false)}
                disabled={savingSector}
                className="border-white/10 bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC] text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={savingSector || !sectorName.trim()}
                className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs font-semibold gap-1.5"
              >
                {savingSector && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                {sectorToEdit ? 'Salvar Alterações' : 'Cadastrar Setor'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ======================================================== */}
      {/* DIALOG 2: ADICIONAR COLABORADOR A UM SETOR               */}
      {/* ======================================================== */}
      <Dialog open={isAddMemberModalOpen} onOpenChange={setIsAddMemberModalOpen}>
        <DialogContent className="sm:max-w-[480px] bg-[#161922] border-white/10">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#F8FAFC] flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[#D4AF37]" />
              Adicionar Colaborador ao Setor
            </DialogTitle>
            <DialogDescription className="text-xs text-[#94A3B8]">
              Selecione um usuário cadastrado na base do sistema para alocá-lo no setor{' '}
              <strong className="text-[#F8FAFC]">{targetSectorForMember?.name}</strong>.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddMember} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="select-user-member" className="text-xs font-semibold text-[#94A3B8]">
                Colaborador Disponível <span className="text-rose-500">*</span>
              </Label>
              <Select value={selectedUserIdToAdd} onValueChange={setSelectedUserIdToAdd}>
                <SelectTrigger
                  id="select-user-member"
                  className="border-white/10 bg-[#0B0C11] text-xs text-[#F8FAFC]"
                >
                  <SelectValue placeholder="Selecione um colaborador da lista..." />
                </SelectTrigger>
                <SelectContent className="bg-[#161922] border-white/10">
                  {availableUsersToAdd.length === 0 ? (
                    <div className="p-3 text-xs text-[#64748B] text-center">
                      Todos os usuários cadastrados já pertencem a este setor.
                    </div>
                  ) : (
                    availableUsersToAdd.map((u) => (
                      <SelectItem key={u.id} value={u.id} className="text-xs py-2">
                        <div className="flex items-center gap-2">
                          <UserAvatar
                            user={u}
                            name={u.name}
                            className="w-5 h-5"
                            fallbackClassName="text-[8px] font-bold"
                          />
                          <span className="font-semibold text-[#F8FAFC]">{u.name}</span>
                          <span className="text-[#64748B] text-[10px]">
                            (Setores:{' '}
                            {getUserSectors(u).length > 0
                              ? getUserSectors(u).join(', ')
                              : u.sector || 'Sem setor'}
                            )
                          </span>
                        </div>
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <p className="text-[11px] text-[#94A3B8] bg-[#0F111A] p-2.5 rounded-lg border border-white/10 leading-relaxed">
              💡 <strong>Regra:</strong> Ao adicionar o colaborador, ele passará a visualizar o
              quadro, agenda, rotinas e canais de chat do setor{' '}
              <strong>"{targetSectorForMember?.name}"</strong>.
            </p>

            <DialogFooter className="pt-3 border-t border-white/10 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddMemberModalOpen(false)}
                disabled={addingMember}
                className="border-white/10 bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC] text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={addingMember || !selectedUserIdToAdd}
                className="bg-[#D4AF37] hover:bg-[#B8962E] text-[#0B0C11] text-xs font-semibold gap-1.5"
              >
                {addingMember && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                Confirmar Alocação
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ======================================================== */}
      {/* ALERT DIALOG: EXCLUIR SETOR COM AVISO DE VÍNCULOS        */}
      {/* ======================================================== */}
      <AlertDialog open={isDeleteModalOpen} onOpenChange={setIsDeleteModalOpen}>
        <AlertDialogContent className="bg-[#161922] border-white/10 sm:max-w-[500px]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold flex items-center gap-2 text-rose-400">
              <AlertTriangle className="w-5 h-5 text-rose-400" />
              Confirmar exclusão de setor?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-[#94A3B8] leading-relaxed space-y-3">
              <p>
                Você está prestes a excluir o setor{' '}
                <strong className="text-[#F8FAFC]">"{sectorToDelete?.name}"</strong>.
              </p>

              {loadingDeleteStats ? (
                <div className="py-4 text-center text-[#64748B]">
                  <RefreshCw className="w-4 h-4 animate-spin mx-auto text-[#D4AF37] mb-1" />
                  <span>Verificando membros e tarefas vinculadas...</span>
                </div>
              ) : deleteStats ? (
                <div className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/20 text-xs space-y-2">
                  <div className="font-bold flex items-center gap-1.5 text-amber-400">
                    <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Aviso de Dependências Vinculadas:</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-[11px] text-amber-400/90 pl-1">
                    <li>
                      <strong>{deleteStats.usersCount}</strong> membro(s) cadastrado(s) neste setor.
                    </li>
                    <li>
                      <strong>{deleteStats.tasksCount}</strong> tarefa(s) no quadro de tarefas.
                    </li>
                    <li>
                      <strong>{deleteStats.appointmentsCount}</strong> compromisso(s) na agenda.
                    </li>
                    <li>
                      <strong>{deleteStats.routinesCount}</strong> rotina(s) e{' '}
                      <strong>{deleteStats.checklistsCount}</strong> checklist(s) mensais.
                    </li>
                    <li>
                      <strong>{deleteStats.channelsCount}</strong> canal(is) de chat vinculados.
                    </li>
                  </ul>
                  <p className="text-[11px] text-amber-400/80 pt-1 border-t border-amber-500/20 font-medium">
                    Ao confirmar a exclusão, este setor deixará de estar disponível nos filtros e
                    cadastros do sistema.
                  </p>
                </div>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter className="gap-2 sm:gap-0 pt-2">
            <AlertDialogCancel
              disabled={deletingSector}
              className="border-white/10 bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC] text-xs"
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                handleConfirmDelete()
              }}
              disabled={deletingSector || loadingDeleteStats}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold gap-1.5"
            >
              {deletingSector && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              Sim, Excluir Setor
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ======================================================== */}
      {/* ALERT DIALOG: DESVINCULAR COLABORADOR DO SETOR          */}
      {/* ======================================================== */}
      <AlertDialog open={isRemoveMemberModalOpen} onOpenChange={setIsRemoveMemberModalOpen}>
        <AlertDialogContent className="bg-[#161922] border-white/10">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-[#F8FAFC]">
              Desvincular Colaborador do Setor?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-[#94A3B8] leading-relaxed">
              Deseja remover <strong className="text-[#F8FAFC]">"{memberToRemove?.name}"</strong> do
              setor <strong className="text-[#F8FAFC]">"{memberToRemove?.sector}"</strong>? O
              colaborador deixará de ter visibilidade restrita a este setor até que seja alocado em
              outro.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-0">
            <AlertDialogCancel
              disabled={removingMember}
              className="border-white/10 bg-[#0F111A] text-[#94A3B8] hover:text-[#F8FAFC] text-xs"
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                handleConfirmRemoveMember()
              }}
              disabled={removingMember}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold gap-1.5"
            >
              {removingMember && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              Confirmar Desvinculação
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ======================================================== */}
      {/* MODAL: CADASTRO / CONVITE DE OPERADORES                  */}
      {/* ======================================================== */}
      <OperatorManagementModal
        isOpen={isOperatorsModalOpen}
        onClose={() => setIsOperatorsModalOpen(false)}
      />
    </div>
  )
}
