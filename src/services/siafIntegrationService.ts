/**
 * Serviço de Integração com o SIAF Financeiro da Infolegis
 *
 * Responsável por consultar clientes/contatos na base do SIAF Financeiro
 * e checar duplicidade de cadastro na tela Nova Conversa do Comercial.
 *
 * Arquitetura de Segurança:
 * - A URL base e a Chave de API ficam protegidas como SECRETS no backend do PocketBase
 *   (SIAF_BASE_URL e SIAF_API_KEY).
 * - O frontend nunca expõe nem armazena as chaves no bundle do cliente.
 * - As consultas passam pelo endpoint seguro do backend `/backend/v1/siaf/search`
 *   e `/backend/v1/siaf/check-duplicate`.
 */

import pb from '@/lib/pocketbase/client'

export interface SiafContact {
  id?: string
  name: string
  phone?: string
  rawPhone?: string
  document?: string // CPF/CNPJ
  email?: string
  status?: string
  city?: string
  state?: string
  type?: string
  source?: string
  unitOrBranch?: string
}

export interface SiafCheckResult {
  exists: boolean
  contacts: SiafContact[]
  warning?: string
  isConfigured: boolean
  endpoint?: string
  error?: string
}

class SiafIntegrationService {
  /**
   * Consulta clientes no SIAF Financeiro por termo genérico, telefone ou nome.
   * Utiliza o proxy autenticado do PocketBase para proteger as credenciais.
   */
  public async searchContacts(params: { query?: string; phone?: string; name?: string }): Promise<{
    success: boolean
    isConfigured: boolean
    total: number
    contacts: SiafContact[]
    endpoint?: string
    error?: string
  }> {
    const qs = new URLSearchParams()
    if (params.query) qs.set('q', params.query.trim())
    if (params.phone) qs.set('phone', params.phone.trim())
    if (params.name) qs.set('name', params.name.trim())

    const queryString = qs.toString() ? `?${qs.toString()}` : ''

    try {
      const res = await pb.send<{
        success: boolean
        isConfigured: boolean
        total: number
        contacts: SiafContact[]
        endpoint?: string
        error?: string
      }>(`/backend/v1/siaf/search${queryString}`, {
        method: 'GET',
      })

      return {
        success: Boolean(res?.success),
        isConfigured: res?.isConfigured ?? true,
        total: res?.total || (res?.contacts ? res.contacts.length : 0),
        contacts: Array.isArray(res?.contacts) ? res.contacts : [],
        endpoint: res?.endpoint,
        error: res?.error,
      }
    } catch (err: any) {
      console.warn('Erro ao consultar SIAF via backend:', err?.message || err)
      return {
        success: false,
        isConfigured: true,
        total: 0,
        contacts: [],
        error: err?.message || String(err),
      }
    }
  }

  /**
   * Consulta se um número ou nome já consta no SIAF Financeiro.
   * Não quebra nem bloqueia o fluxo caso a API esteja inacessível ou sem credenciais.
   */
  public async searchContact(params: { phone?: string; name?: string }): Promise<SiafCheckResult> {
    const { phone, name } = params

    try {
      const res = await pb.send<{
        exists: boolean
        isConfigured: boolean
        contacts: SiafContact[]
        warning?: string
        endpoint?: string
        error?: string
      }>('/backend/v1/siaf/check-duplicate', {
        method: 'POST',
        body: {
          phone: phone || '',
          name: name || '',
        },
      })

      const contacts = Array.isArray(res?.contacts) ? res.contacts : []
      const exists = Boolean(res?.exists || contacts.length > 0)

      let warning = res?.warning
      if (exists && !warning) {
        const first = contacts[0]
        const extra: string[] = []
        if (first?.name) extra.push(first.name)
        if (first?.city || first?.state) {
          extra.push([first.city, first.state].filter(Boolean).join('/'))
        }
        warning = `Este contato já consta no SIAF Financeiro${
          extra.length > 0 ? ` (${extra.join(' • ')})` : ''
        }.`
      }

      return {
        exists,
        contacts,
        warning,
        isConfigured: res?.isConfigured ?? true,
        endpoint: res?.endpoint,
        error: res?.error,
      }
    } catch (err: any) {
      console.warn('Erro ao checar duplicidade no SIAF:', err?.message || err)
      return {
        exists: false,
        contacts: [],
        isConfigured: true,
        error: err?.message || 'Falha na comunicação com o SIAF',
      }
    }
  }
}

export const siafIntegrationService = new SiafIntegrationService()
