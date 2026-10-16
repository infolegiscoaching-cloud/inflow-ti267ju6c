import React, { useState, useEffect, useRef, useId } from 'react'
import {
  Search,
  UserPlus,
  Phone,
  User,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  Building2,
  History,
  Sparkles,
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
  sectors?: string[]
  lastInteraction?: string | null
  instanceName?: string | null
}

interface WhatsAppNewChatInputProps {
  sector: string
  onSelectContact: (params: { phone: string; name?: string }) => void
  onClose?: () => void
  existingNumbers?: string[]
}

export const WhatsAppNewChatInput: React.FC<WhatsAppNewChatInputProps> = ({
  sector,
  onSelectContact,
  onClose,
}) => {
  const { toast } = useToast()
  const listboxId = useId()

  const [inputQuery, setInputQuery] = useState('')
  const [suggestions, setSuggestions] = useState<ContactSuggestion[]>([])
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

  // Busca sugestões em todas as fontes
  useEffect(() => {
    if (showInlineCreate) return

    const trimmed = inputQuery.trim()
    if (!trimmed) {
      setSuggestions([])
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
        // 1. Busca unificada no Inflow (clients, leads, whatsapp, instagram, evolution)
        // 2. Consulta direta à base de clientes do SIAF Financeiro
        const [unifiedRes, siafRes] = await Promise.allSettled([
          whatsappService.searchUnifiedContacts(trimmed, sector),
          siafIntegrationService.searchContacts({ query: trimmed }),
        ])

        const combinedMap: Record<string, ContactSuggestion> = {}

        // Adiciona contatos do Inflow
        if (
          unifiedRes.status === 'fulfilled' &&
          unifiedRes.value?.success &&
          Array.isArray(unifiedRes.value.contacts)
        ) {
          for (const c of unifiedRes.value.contacts) {
            const key = c.phone || c.rawPhone || ''
            if (key) {
              combinedMap[key] = { ...c }
            }
          }
        }

        // Adiciona / mescla contatos do SIAF Financeiro
        if (
          siafRes.status === 'fulfilled' &&
          siafRes.value?.success &&
          Array.isArray(siafRes.value.contacts)
        ) {
          for (const sc of siafRes.value.contacts) {
            let key = (sc.phone || sc.rawPhone || '').replace(/\D/g, '')
            if (key.length === 10 || key.length === 11) key = '55' + key
            if (!key) continue

            const existing = combinedMap[key]
            if (existing) {
              if (!existing.sources.includes('siaf')) {
                existing.sources.unshift('siaf')
              }
              if (!existing.name && sc.name) {
                existing.name = sc.name
              }
            } else {
              combinedMap[key] = {
                phone: key,
                rawPhone: sc.rawPhone || sc.phone,
                name: sc.name || 'Cliente SIAF',
                sources: ['siaf'],
                sectors: ['Financeiro'],
                instanceName:
                  sc.city || sc.state
                    ? [sc.city, sc.state].filter(Boolean).join('/')
                    : 'SIAF Financeiro',
                lastInteraction: null,
              }
            }
          }
        }

        const combinedList = Object.values(combinedMap)

        setSuggestions(combinedList)
        setIsDropdownOpen(true)
        setSelectedIndex(-1)
      } catch (err) {
        console.warn('Erro ao buscar contatos unificados com SIAF:', err)
        setSuggestions([])
      } finally {
        setLoadingSuggestions(false)
      }
    }, 220)

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    }
  }, [inputQuery, sector, showInlineCreate])

  // Formata o número padrão Brasil se necessário
  const normalizeFinalPhone = (raw: string) => {
    let digits = raw.replace(/\D/g, '')
    if (digits.length === 10 || digits.length === 11) {
      digits = '55' + digits
    }
    return digits
  }

  // Ao selecionar um contato da lista de autocomplete
  const handleSelectSuggestion = (item: ContactSuggestion) => {
    const finalPhone = normalizeFinalPhone(item.phone)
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
    if (selectedIndex >= 0 && suggestions[selectedIndex]) {
      handleSelectSuggestion(suggestions[selectedIndex])
      return
    }

    // Se a query bater exatamente com alguma sugestão
    const exact = suggestions.find(
      (s) => s.phone.includes(cleanDigits) || cleanDigits.includes(s.phone.replace(/^55/, '')),
    )
    if (exact) {
      handleSelectSuggestion(exact)
      return
    }

    const finalPhone = normalizeFinalPhone(cleanDigits)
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

    const finalPhone = normalizeFinalPhone(rawPhoneDigits)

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
    if (!isDropdownOpen || suggestions.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev + 1 < suggestions.length ? prev + 1 : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev - 1 >= 0 ? prev - 1 : suggestions.length - 1))
    } else if (e.key === 'Enter' && selectedIndex >= 0) {
      e.preventDefault()
      if (suggestions[selectedIndex]) {
        handleSelectSuggestion(suggestions[selectedIndex])
      }
    } else if (e.key === 'Escape') {
      setIsDropdownOpen(false)
    }
  }

  const formatSourceBadge = (source: string) => {
    switch (source) {
      case 'siaf':
        return {
          label: 'SIAF Financeiro',
          color: 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/50 font-bold',
        }
      case 'clients':
        return {
          label: 'Cliente',
          color: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        }
      case 'leads':
        return { label: 'CRM Lead', color: 'bg-amber-500/15 text-amber-300 border-amber-500/30' }
      case 'evolution_instance':
        return {
          label: 'Evolution API',
          color: 'bg-amber-400/15 text-amber-300 border-amber-400/30',
        }
      case 'whatsapp_messages':
        return { label: 'WhatsApp Antigo', color: 'bg-sky-500/15 text-sky-300 border-sky-500/30' }
      case 'instagram_messages':
        return { label: 'Instagram', color: 'bg-pink-500/15 text-pink-300 border-pink-500/30' }
      default:
        return { label: 'Histórico', color: 'bg-slate-500/15 text-slate-300 border-slate-500/30' }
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
              placeholder="WhatsApp do cliente (DDD + Número) ou Nome..."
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
              className="absolute left-0 right-0 top-[38px] z-50 bg-[#161922] border border-[#D4AF37]/40 rounded-lg shadow-2xl overflow-hidden max-h-64 flex flex-col divide-y divide-white/5 animate-in fade-in-50 duration-100"
            >
              {suggestions.length === 0 ? (
                <div className="p-3 text-center space-y-1.5">
                  <p className="text-xs text-[#94A3B8]">
                    Nenhum contato encontrado para{' '}
                    <strong className="text-[#F8FAFC]">"{inputQuery}"</strong>.
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Você pode abrir o chat com este número direto ou cadastrá-lo.
                  </p>
                </div>
              ) : (
                <div className="overflow-y-auto max-h-48 divide-y divide-white/5">
                  {suggestions.map((item, idx) => {
                    const isSelected = idx === selectedIndex
                    const mainSource = item.sources[0] || 'clients'
                    const badge = formatSourceBadge(mainSource)

                    return (
                      <button
                        key={`${item.phone}-${idx}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleSelectSuggestion(item)}
                        className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#D4AF37]/20 border-l-2 border-[#D4AF37]'
                            : 'hover:bg-[#1B1F2A]'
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
