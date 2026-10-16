import React, { useState, useEffect, useRef, useId } from 'react'
import {
  Search,
  UserPlus,
  Phone,
  User,
  Loader2,
  Sparkles,
  Building2,
  MessageSquare,
  Users,
  Smartphone,
  ChevronRight,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { clientService, whatsappService } from '@/services/dataService'
import { siafIntegrationService } from '@/services/siafIntegrationService'
import { formatPhone } from '@/lib/formatters'

export interface ContactSuggestion {
  phone: string
  rawPhone?: string
  name?: string
  sources: string[]
  primarySource?: string
  sectors?: string[]
  lastInteraction?: string | null
  instanceName?: string | null
  hasInteraction?: boolean
  isEvolutionAgendaOnly?: boolean
}

interface WhatsAppNewChatInputProps {
  sector: string
  onSelectContact: (params: { phone: string; name?: string }) => void
  onClose?: () => void
  existingNumbers?: string[]
}

// Hierarquia para ranqueamento e badge da melhor fonte
const SOURCE_PRIORITY: Record<string, number> = {
  clients: 100,
  siaf: 90,
  whatsapp_conversations: 80,
  whatsapp_messages: 75,
  instagram_messages: 70,
  leads: 60,
  evolution_instance: 20,
}

// Normaliza números para formato internacional completo (+55 DD XXXXX-XXXX)
export function normalizePhoneInternational(raw: string, defaultDDD = '67'): string {
  if (!raw) return ''
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''

  // 12 ou 13 dígitos começando com 55 (ex: 556799915464 ou 5561998765432)
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    return digits
  }

  // 10 ou 11 dígitos (com DDD) -> prefixa DDI 55
  if (digits.length === 10 || digits.length === 11) {
    return '55' + digits
  }

  // 8 ou 9 dígitos (agenda de celular da Evolution sem DDD tipo 7379-9255) -> infere DDD
  if (digits.length === 8 || digits.length === 9) {
    return '55' + defaultDDD + digits
  }

  return digits
}

// Regra de match mais rígido:
// - Nome: APENAS em início de palavras (\btermo), não substring solta no meio
// - Número: APENAS se a query tiver 4+ dígitos contíguos
export function matchesRigidQuery(name: string | undefined, phone: string, query: string): boolean {
  const trimmed = query.trim()
  if (!trimmed) return true

  const digitsQuery = trimmed.replace(/\D/g, '')
  const queryLower = trimmed.toLowerCase()

  // Match por número: apenas em sequências contíguas de 4+ dígitos
  if (digitsQuery.length >= 4) {
    const phoneDigits = phone.replace(/\D/g, '')
    if (phoneDigits.includes(digitsQuery)) return true
  }

  // Match por nome: início de palavra
  if (queryLower.length >= 2 && name) {
    const words = name.toLowerCase().split(/\s+/)
    for (const w of words) {
      if (w.startsWith(queryLower)) return true
    }
  }

  return false
}

export const WhatsAppNewChatInput: React.FC<WhatsAppNewChatInputProps> = ({
  sector,
  onSelectContact,
  onClose,
}) => {
  const { toast } = useToast()
  const listboxId = useId()

  const [inputQuery, setInputQuery] = useState('')
  const [prioritySuggestions, setPrioritySuggestions] = useState<ContactSuggestion[]>([])
  const [evolutionFallbackSuggestions, setEvolutionFallbackSuggestions] = useState<
    ContactSuggestion[]
  >([])
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState<number>(-1)

  // Mini-formulário inline de cadastro de cliente
  const [showInlineCreate, setShowInlineCreate] = useState(false)
  const [newClientName, setNewClientName] = useState('')
  const [newClientPhone, setNewClientPhone] = useState('')
  const [savingClient, setSavingClient] = useState(false)

  const containerRef = useRef<HTMLDivElement>(null)
  const debounceTimerRef = useRef<any>(null)

  // Normaliza telefone digitado
  const cleanDigits = inputQuery.replace(/\D/g, '')

  // Lista plana unificada para navegação por teclado (Enter, setas)
  const flatSuggestions = [...prioritySuggestions, ...evolutionFallbackSuggestions]

  // Fecha dropdown ao clicar fora
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Busca sugestões em todas as fontes com regras rígidas de ranqueamento e deduplicação
  useEffect(() => {
    if (showInlineCreate) return

    const trimmed = inputQuery.trim()
    if (!trimmed) {
      setPrioritySuggestions([])
      setEvolutionFallbackSuggestions([])
      setIsDropdownOpen(false)
      return
    }

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }

    debounceTimerRef.current = setTimeout(async () => {
      setLoadingSuggestions(true)
      try {
        // Consulta em paralelo:
        // 1. Busca unificada no Inflow (clients, siaf, whatsapp, instagram, evolution)
        // 2. Consulta direta à base de clientes do SIAF Financeiro para redundância segura
        const [unifiedRes, siafRes] = await Promise.allSettled([
          whatsappService.searchUnifiedContacts(trimmed, sector),
          siafIntegrationService.searchContacts({ query: trimmed }),
        ])

        // Mapa indexado por telefone internacional normalizado (+55...)
        const unifiedMap: Record<string, ContactSuggestion> = {}

        // 1. Processa retorno da busca unificada do Inflow
        if (
          unifiedRes.status === 'fulfilled' &&
          unifiedRes.value?.success &&
          Array.isArray(unifiedRes.value.contacts)
        ) {
          for (const c of unifiedRes.value.contacts) {
            const normKey = normalizePhoneInternational(c.phone || c.rawPhone || '')
            if (!normKey || normKey.length < 10) continue

            const isAgendaOnly =
              c.sources.length === 1 && c.sources[0] === 'evolution_instance' && !c.hasInteraction

            unifiedMap[normKey] = {
              ...c,
              phone: normKey,
              isEvolutionAgendaOnly: isAgendaOnly,
            }
          }
        }

        // 2. Mescla / enriquece com dados diretos do SIAF Financeiro
        if (
          siafRes.status === 'fulfilled' &&
          siafRes.value?.success &&
          Array.isArray(siafRes.value.contacts)
        ) {
          for (const sc of siafRes.value.contacts) {
            const normKey = normalizePhoneInternational(sc.phone || sc.rawPhone || '')
            if (!normKey || normKey.length < 10) continue

            const existing = unifiedMap[normKey]
            if (existing) {
              if (!existing.sources.includes('siaf')) {
                existing.sources.unshift('siaf')
              }
              existing.primarySource = 'siaf'
              existing.isEvolutionAgendaOnly = false
              if (!existing.name && sc.name) {
                existing.name = sc.name
              }
            } else {
              unifiedMap[normKey] = {
                phone: normKey,
                rawPhone: sc.rawPhone || sc.phone,
                name: sc.name || 'Cliente SIAF',
                sources: ['siaf'],
                primarySource: 'siaf',
                sectors: ['Financeiro'],
                instanceName:
                  sc.city || sc.state
                    ? [sc.city, sc.state].filter(Boolean).join('/')
                    : 'SIAF Financeiro',
                lastInteraction: null,
                isEvolutionAgendaOnly: false,
              }
            }
          }
        }

        // 3. Aplica filtro rígido em memória:
        // - Nome: início de palavra
        // - Número: apenas 4+ dígitos contíguos
        const allCandidates = Object.values(unifiedMap).filter((item) =>
          matchesRigidQuery(item.name, item.phone, trimmed),
        )

        // 4. Separa em dois grupos:
        // Grupo A: Prioritários (Clientes, SIAF Financeiro, conversas reais, leads, e evolution COM interação)
        // Grupo B: Agenda da Evolution sem interação
        const priorityList: ContactSuggestion[] = []
        const evolutionAgendaList: ContactSuggestion[] = []

        for (const item of allCandidates) {
          const isPureAgenda = Boolean(item.isEvolutionAgendaOnly)
          if (isPureAgenda) {
            // Regra 2: Agenda da Evolution sem interação só aparece se a busca tiver 3+ caracteres
            if (trimmed.length >= 3) {
              evolutionAgendaList.push(item)
            }
          } else {
            priorityList.push(item)
          }
        }

        // Ordenação estrita do Grupo Prioritário:
        // 1. Clientes / SIAF primeiro
        // 2. Conversas reais / quem tem interação
        // 3. Leads
        priorityList.sort((a, b) => {
          const aSource = a.primarySource || a.sources[0] || ''
          const bSource = b.primarySource || b.sources[0] || ''
          const aRank = SOURCE_PRIORITY[aSource] || 0
          const bRank = SOURCE_PRIORITY[bSource] || 0
          if (aRank !== bRank) return bRank - aRank

          if (a.hasInteraction && !b.hasInteraction) return -1
          if (!a.hasInteraction && b.hasInteraction) return 1

          if (a.name && !b.name) return -1
          if (!a.name && b.name) return 1

          if (a.lastInteraction && b.lastInteraction) {
            return a.lastInteraction < b.lastInteraction ? 1 : -1
          }
          return 0
        })

        // Ordena grupo de agenda da Evolution alfabeticamente
        evolutionAgendaList.sort((a, b) => (a.name || '').localeCompare(b.name || ''))

        setPrioritySuggestions(priorityList.slice(0, 30))
        setEvolutionFallbackSuggestions(evolutionAgendaList.slice(0, 15))
        setIsDropdownOpen(true)
        setSelectedIndex(-1)
      } catch (err) {
        console.warn('Erro ao buscar contatos unificados com SIAF:', err)
        setPrioritySuggestions([])
        setEvolutionFallbackSuggestions([])
      } finally {
        setLoadingSuggestions(false)
      }
    }, 200)

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    }
  }, [inputQuery, sector, showInlineCreate])

  // Ao selecionar um contato da lista de autocomplete
  const handleSelectSuggestion = (item: ContactSuggestion) => {
    const finalPhone = normalizePhoneInternational(item.phone)
    setIsDropdownOpen(false)
    onSelectContact({
      phone: finalPhone,
      name: item.name?.trim() || undefined,
    })
  }

  // Submissão direta de número digitado no input
  const handleSubmitDirect = (e: React.FormEvent) => {
    e.preventDefault()
    if (!cleanDigits) {
      toast({
        title: 'Número obrigatório',
        description: 'Digite o telefone do cliente com DDD.',
        variant: 'destructive',
      })
      return
    }

    // Se estiver com item selecionado na navegação por teclado
    if (selectedIndex >= 0 && flatSuggestions[selectedIndex]) {
      handleSelectSuggestion(flatSuggestions[selectedIndex])
      return
    }

    // Se a query bater exatamente com alguma sugestão
    const exact = flatSuggestions.find(
      (s) => s.phone.includes(cleanDigits) || cleanDigits.includes(s.phone.replace(/^55/, '')),
    )
    if (exact) {
      handleSelectSuggestion(exact)
      return
    }

    const finalPhone = normalizePhoneInternational(cleanDigits)
    setIsDropdownOpen(false)
    onSelectContact({
      phone: finalPhone,
      name: undefined,
    })
  }

  // Abrir mini-formulário inline
  const handleOpenInlineCreate = () => {
    setIsDropdownOpen(false)
    setShowInlineCreate(true)
    setNewClientPhone(cleanDigits || inputQuery)
    setNewClientName(cleanDigits ? '' : inputQuery)
  }

  // Salvar cliente inline + checar duplicidade (SIAF + outras instâncias Evolution)
  const handleSaveClientInline = async (e: React.FormEvent) => {
    e.preventDefault()
    const nameTrim = newClientName.trim()
    const rawPhoneDigits = newClientPhone.replace(/\D/g, '')

    if (!nameTrim) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome do cliente.',
        variant: 'destructive',
      })
      return
    }

    if (!rawPhoneDigits || rawPhoneDigits.length < 8) {
      toast({
        title: 'Número inválido',
        description: 'Informe o WhatsApp do cliente com DDD (mínimo 8 dígitos).',
        variant: 'destructive',
      })
      return
    }

    const finalPhone = normalizePhoneInternational(rawPhoneDigits)

    setSavingClient(true)
    try {
      // 1. Salva cliente na coleção 'clients'
      await clientService.create({
        name: nameTrim,
        phone: finalPhone,
        sector: sector,
        status: 'prospect',
        notes: 'Cadastrado direto pela tela Nova Conversa do WhatsApp',
      })

      // 2. Checagem de duplicidade paralela:
      // a) Em outras instâncias da Evolution API / histórico do Inflow
      // b) No SIAF Financeiro (via camada de serviço isolada)
      const [dupCheck, siafCheck] = await Promise.allSettled([
        whatsappService.checkDuplicateContact({
          phone: finalPhone,
          name: nameTrim,
          sector: sector,
        }),
        siafIntegrationService.searchContact({
          phone: finalPhone,
          name: nameTrim,
        }),
      ])

      const warnings: string[] = []

      if (dupCheck.status === 'fulfilled' && dupCheck.value?.isDuplicate) {
        warnings.push(
          dupCheck.value.message ||
            'Este contato já possui interações em outra instância ou setor conectado.',
        )
      }

      if (siafCheck.status === 'fulfilled' && siafCheck.value?.exists) {
        warnings.push(siafCheck.value.warning || 'Este contato já consta no SIAF Financeiro.')
      }

      if (warnings.length > 0) {
        // Alerta claro de duplicidade no tema dark e dourado sem bloquear abertura da conversa
        toast({
          title: 'Aviso de Duplicidade',
          description: warnings.join(' • '),
          className: 'bg-[#161922] border-2 border-[#D4AF37] text-[#F8FAFC] shadow-2xl',
        })
      } else {
        toast({
          title: 'Cliente cadastrado com sucesso!',
          description: `${nameTrim} já está disponível para toda a equipe.`,
        })
      }

      // Conclui e abre o atendimento direto com o nome salvo
      setShowInlineCreate(false)
      onSelectContact({
        phone: finalPhone,
        name: nameTrim,
      })
    } catch (err: any) {
      toast({
        title: 'Erro ao cadastrar cliente',
        description: err?.message || 'Não foi possível cadastrar. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSavingClient(false)
    }
  }

  // Teclado: setas para cima/baixo e enter
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen || flatSuggestions.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev + 1 < flatSuggestions.length ? prev + 1 : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev - 1 >= 0 ? prev - 1 : flatSuggestions.length - 1))
    } else if (e.key === 'Enter' && selectedIndex >= 0) {
      e.preventDefault()
      if (flatSuggestions[selectedIndex]) {
        handleSelectSuggestion(flatSuggestions[selectedIndex])
      }
    } else if (e.key === 'Escape') {
      setIsDropdownOpen(false)
    }
  }

  // Badges por melhor fonte identificada
  const formatSourceBadge = (source: string, isAgendaFallback?: boolean) => {
    if (isAgendaFallback) {
      return {
        label: 'Agenda Celular',
        color: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
      }
    }
    switch (source) {
      case 'siaf':
        return {
          label: 'SIAF Financeiro',
          color: 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/50 font-bold',
        }
      case 'clients':
        return {
          label: 'Cliente',
          color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-semibold',
        }
      case 'whatsapp_conversations':
      case 'whatsapp_messages':
        return {
          label: 'Conversa WhatsApp',
          color: 'bg-sky-500/20 text-sky-300 border-sky-500/40 font-medium',
        }
      case 'instagram_messages':
        return {
          label: 'Instagram Direct',
          color: 'bg-pink-500/20 text-pink-300 border-pink-500/40 font-medium',
        }
      case 'leads':
        return {
          label: 'CRM Lead',
          color: 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-medium',
        }
      case 'evolution_instance':
        return {
          label: 'WhatsApp Instância',
          color: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        }
      default:
        return {
          label: 'Histórico',
          color: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
        }
    }
  }

  return (
    <div
      ref={containerRef}
      className="p-3 bg-[#0F111A] border-b border-white/10 space-y-2 animate-in fade-in slide-in-from-top-1 duration-150 relative"
    >
      {/* Cabeçalho */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-[#F8FAFC]">Nova Conversa</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20 font-medium">
            Autocomplete Unificado
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-[#64748B] hover:text-[#F8FAFC] transition-colors"
          >
            Fechar
          </button>
        )}
      </div>

      {/* Se estiver no modo de cadastro inline */}
      {showInlineCreate ? (
        <form
          onSubmit={handleSaveClientInline}
          className="space-y-2.5 p-3 rounded-lg bg-[#161922] border border-[#D4AF37]/40 shadow-inner"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[#D4AF37] flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-[#D4AF37]" />
              Cadastrar cliente na hora
            </span>
            <button
              type="button"
              onClick={() => setShowInlineCreate(false)}
              className="text-[10px] text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              Cancelar
            </button>
          </div>

          <div className="space-y-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-[#94A3B8] block mb-1">
                Nome do cliente *
              </label>
              <Input
                placeholder="Ex: Dra. Juliana Santos"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                autoFocus
                className="text-xs h-8 bg-[#0B0C11] border-white/10 text-[#F8FAFC] focus-visible:ring-[#D4AF37]/50"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-[#94A3B8] block mb-1">
                WhatsApp com DDD *
              </label>
              <Input
                placeholder="Ex: (61) 99876-5432"
                value={newClientPhone}
                onChange={(e) => setNewClientPhone(e.target.value)}
                className="text-xs h-8 bg-[#0B0C11] border-white/10 text-[#F8FAFC] focus-visible:ring-[#D4AF37]/50"
              />
            </div>
          </div>

          <p className="text-[10px] text-[#94A3B8] leading-tight flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-[#D4AF37] shrink-0" />
            Salva na base e verifica duplicidade no SIAF e em outras linhas.
          </p>

          <div className="flex gap-2 pt-1">
            <Button
              type="submit"
              disabled={savingClient}
              size="sm"
              className="flex-1 text-xs h-8 bg-[#D4AF37] hover:bg-[#c49f2f] text-[#0B0C11] font-bold shadow-xs cursor-pointer"
            >
              {savingClient ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  Salvando...
                </>
              ) : (
                'Salvar e Abrir Atendimento'
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowInlineCreate(false)}
              className="text-xs h-8 border-white/10 text-[#94A3B8] hover:text-[#F8FAFC] bg-transparent"
            >
              Voltar
            </Button>
          </div>
        </form>
      ) : (
        /* Formulário padrão com autocomplete unificado */
        <form onSubmit={handleSubmitDirect} className="space-y-2 relative">
          <div className="relative">
            <Input
              placeholder="Buscar por nome (início de palavra) ou número (4+ dígitos)..."
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              onFocus={() => {
                if (inputQuery.trim()) setIsDropdownOpen(true)
              }}
              onKeyDown={handleKeyDown}
              className="text-xs h-8.5 bg-[#0B0C11] border-white/10 text-[#F8FAFC] pr-8 focus-visible:ring-[#D4AF37]/50 focus-visible:border-[#D4AF37]"
              autoFocus
              role="combobox"
              aria-expanded={isDropdownOpen}
              aria-controls={listboxId}
              aria-autocomplete="list"
            />
            <div className="absolute right-2.5 top-2 text-[#94A3B8] pointer-events-none">
              {loadingSuggestions ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
              ) : (
                <Search className="w-4 h-4" />
              )}
            </div>
          </div>

          {/* DROPDOWN DE AUTOCOMPLETE COM TEMA ESCURO E DOURADO NO FOCO */}
          {isDropdownOpen && inputQuery.trim().length > 0 && (
            <div
              id={listboxId}
              role="listbox"
              className="absolute left-0 right-0 top-[38px] z-50 bg-[#161922] border border-[#D4AF37]/40 rounded-lg shadow-2xl overflow-hidden max-h-72 flex flex-col divide-y divide-white/5 animate-in fade-in-50 duration-100"
            >
              {flatSuggestions.length === 0 ? (
                <div className="p-3 text-center space-y-1.5">
                  <p className="text-xs text-[#94A3B8]">
                    Nenhum contato relevante encontrado para{' '}
                    <strong className="text-[#F8FAFC]">"{inputQuery}"</strong>.
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Você pode abrir o chat com este número direto ou cadastrá-lo.
                  </p>
                </div>
              ) : (
                <div className="overflow-y-auto max-h-56 divide-y divide-white/5">
                  {/* SEÇÃO 1: SUGESTÕES PRIORITÁRIAS (Clientes, SIAF, Conversas Reais, Leads) */}
                  {prioritySuggestions.length > 0 && (
                    <div>
                      <div className="px-3 py-1 bg-[#10121A] text-[10px] font-bold text-[#D4AF37] uppercase tracking-wider flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Sparkles className="w-3 h-3 text-[#D4AF37]" />
                          Clientes & Conversas Reais ({prioritySuggestions.length})
                        </span>
                        <span className="text-[9px] text-[#64748B] font-normal normal-case">
                          Prioridade alta
                        </span>
                      </div>

                      {prioritySuggestions.map((item, idx) => {
                        const isSelected = idx === selectedIndex
                        const mainSource = item.primarySource || item.sources[0] || 'clients'
                        const badge = formatSourceBadge(mainSource, false)

                        return (
                          <button
                            key={`priority-${item.phone}-${idx}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => handleSelectSuggestion(item)}
                            className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer border-l-2 ${
                              isSelected
                                ? 'bg-[#D4AF37]/20 border-[#D4AF37]'
                                : 'border-transparent hover:bg-[#1B1F2A]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <User className="w-3 h-3 text-[#D4AF37] shrink-0" />
                                <span className="text-xs font-semibold text-[#F8FAFC] truncate">
                                  {item.name || 'Contato sem nome'}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-[#94A3B8] font-mono mt-0.5">
                                <span>{formatPhone(item.phone) || item.phone}</span>
                                {item.instanceName && (
                                  <span className="text-[10px] text-[#64748B] font-sans truncate">
                                    • {item.instanceName}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-0.5 shrink-0">
                              <span
                                className={`text-[9px] font-medium px-1.5 py-0.5 rounded border ${badge.color}`}
                              >
                                {badge.label}
                              </span>
                              {item.sectors && item.sectors.length > 0 && (
                                <span className="text-[9px] text-[#64748B]">
                                  {item.sectors.join(', ')}
                                </span>
                              )}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {/* SEÇÃO 2: CONTATOS DA INSTÂNCIA / AGENDA EVOLUTION (Fallback / Secundário) */}
                  {evolutionFallbackSuggestions.length > 0 && (
                    <div>
                      <div className="px-3 py-1 bg-[#0D0F16] text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider flex items-center justify-between border-t border-white/5">
                        <span className="flex items-center gap-1.5">
                          <Smartphone className="w-3 h-3 text-slate-400" />
                          Contatos da Instância (Agenda sem atendimento) (
                          {evolutionFallbackSuggestions.length})
                        </span>
                        <span className="text-[9px] text-[#64748B] font-normal normal-case">
                          Fallback
                        </span>
                      </div>

                      {evolutionFallbackSuggestions.map((item, fallbackIdx) => {
                        const globalIdx = prioritySuggestions.length + fallbackIdx
                        const isSelected = globalIdx === selectedIndex
                        const badge = formatSourceBadge('evolution_instance', true)

                        return (
                          <button
                            key={`evo-${item.phone}-${fallbackIdx}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => handleSelectSuggestion(item)}
                            className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer border-l-2 opacity-85 hover:opacity-100 ${
                              isSelected
                                ? 'bg-white/10 border-slate-400'
                                : 'border-transparent hover:bg-[#1B1F2A]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <User className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="text-xs font-medium text-slate-300 truncate">
                                  {item.name || 'Contato da Agenda'}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono mt-0.5">
                                <span>{formatPhone(item.phone) || item.phone}</span>
                                {item.instanceName && (
                                  <span className="text-[10px] text-slate-500 font-sans truncate">
                                    • {item.instanceName}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-0.5 shrink-0">
                              <span
                                className={`text-[9px] px-1.5 py-0.5 rounded border ${badge.color}`}
                              >
                                {badge.label}
                              </span>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* RODAPÉ DO DROPDOWN: Botão discreto para Cadastrar Cliente na hora */}
              <div className="p-2 bg-[#0F111A] flex items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={handleOpenInlineCreate}
                  className="text-xs font-bold text-[#D4AF37] hover:text-[#ecc449] hover:underline flex items-center gap-1.5 py-1 px-1 transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5 text-[#D4AF37]" />+ Cadastrar cliente
                </button>
                <span className="text-[10px] text-[#64748B]">Disponível para toda equipe</span>
              </div>
            </div>
          )}

          {/* Botões do form */}
          <div className="flex gap-2 pt-0.5">
            <Button
              type="submit"
              size="sm"
              className="flex-1 text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
            >
              Abrir Atendimento
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenInlineCreate}
              className="text-xs h-8 border-[#D4AF37]/30 text-[#D4AF37] hover:bg-[#D4AF37]/10 bg-transparent flex items-center gap-1 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Cadastrar
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
