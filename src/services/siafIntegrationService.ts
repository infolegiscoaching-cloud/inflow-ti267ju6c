/**
 * Serviço de Integração com o SIAF Financeiro
 *
 * Responsável por consultar clientes/contatos na base do SIAF Financeiro
 * e checar duplicidade ou pendências financeiras.
 *
 * Configuração por variáveis de ambiente:
 * - VITE_SIAF_API_URL: Endereço base da API REST do SIAF Financeiro (ex: https://siaf.infolegis.net/api/v1)
 * - VITE_SIAF_API_KEY / VITE_SIAF_API_TOKEN: Chave/Token de autenticação do SIAF
 * - VITE_SIAF_TIMEOUT_MS: Timeout das chamadas em ms (padrão: 8000)
 */

export interface SiafContact {
  id?: string
  name: string
  phone?: string
  document?: string // CPF/CNPJ
  email?: string
  status?: 'ativo' | 'inadimplente' | 'bloqueado' | 'cancelado'
  source?: string
  unitOrBranch?: string
}

export interface SiafCheckResult {
  exists: boolean
  contacts: SiafContact[]
  warning?: string
  isConfigured: boolean
  error?: string
}

class SiafIntegrationService {
  private get baseUrl(): string {
    return (
      (import.meta.env.VITE_SIAF_API_URL as string) ||
      (import.meta.env.VITE_FINANCEIRO_API_URL as string) ||
      ''
    ).replace(/\/$/, '')
  }

  private get apiKey(): string {
    return (
      (import.meta.env.VITE_SIAF_API_KEY as string) ||
      (import.meta.env.VITE_SIAF_API_TOKEN as string) ||
      (import.meta.env.VITE_FINANCEIRO_API_KEY as string) ||
      ''
    )
  }

  /**
   * Indica se as credenciais do SIAF estão configuradas no ambiente
   */
  public isConfigured(): boolean {
    return Boolean(this.baseUrl && this.apiKey)
  }

  /**
   * Retorna os detalhes da configuração atual para exibição de diagnóstico
   */
  public getConfigStatus() {
    return {
      configured: this.isConfigured(),
      baseUrl: this.baseUrl || null,
      hasKey: Boolean(this.apiKey),
      missingFields: [
        !this.baseUrl && 'VITE_SIAF_API_URL',
        !this.apiKey && 'VITE_SIAF_API_KEY',
      ].filter(Boolean) as string[],
    }
  }

  /**
   * Consulta se um número ou nome já consta no SIAF Financeiro.
   * Não quebra nem bloqueia o fluxo caso a API esteja inacessível ou sem credenciais.
   */
  public async searchContact(params: { phone?: string; name?: string }): Promise<SiafCheckResult> {
    if (!this.isConfigured()) {
      return {
        exists: false,
        contacts: [],
        isConfigured: false,
        warning: undefined,
      }
    }

    const { phone, name } = params
    const digitsOnly = (phone || '').replace(/\D/g, '')

    try {
      const queryParams = new URLSearchParams()
      if (digitsOnly) queryParams.set('phone', digitsOnly)
      if (name?.trim()) queryParams.set('name', name.trim())

      const timeoutMs = Number(import.meta.env.VITE_SIAF_TIMEOUT_MS) || 6000
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)

      const response = await fetch(`${this.baseUrl}/contacts/search?${queryParams.toString()}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
          'X-Api-Key': this.apiKey,
        },
        signal: controller.signal,
      })

      clearTimeout(timer)

      if (!response.ok) {
        return {
          exists: false,
          contacts: [],
          isConfigured: true,
          error: `SIAF retornou status HTTP ${response.status}`,
        }
      }

      const data = await response.json()
      const list: SiafContact[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.contacts)
            ? data.contacts
            : []

      if (list.length > 0) {
        const first = list[0]
        return {
          exists: true,
          contacts: list,
          isConfigured: true,
          warning: `Este contato já consta no SIAF Financeiro (${first.name || 'Cliente registrado'}${
            first.status ? ` - ${first.status.toUpperCase()}` : ''
          }).`,
        }
      }

      return {
        exists: false,
        contacts: [],
        isConfigured: true,
      }
    } catch (err: any) {
      // Abort ou erro de rede não interrompe o operador
      return {
        exists: false,
        contacts: [],
        isConfigured: true,
        error: err.name === 'AbortError' ? 'Timeout na API SIAF' : err.message,
      }
    }
  }
}

export const siafIntegrationService = new SiafIntegrationService()
