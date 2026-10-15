import React, { useState } from 'react'
import {
  Layers,
  Lock,
  Mail,
  User,
  Shield,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  Sparkles,
  Eye,
  EyeOff,
  CheckCircle2,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { userService } from '@/services/dataService'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { toast } from '@/hooks/use-toast'

interface LoginPageProps {
  onSuccess?: () => void
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess }) => {
  const { login, systemHasUsers, checkSetupStatus } = useAuth()

  // Login form state
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // First admin setup states
  const [isSettingUpAdmin, setIsSettingUpAdmin] = useState(false)
  const [adminName, setAdminName] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState('')
  const [showAdminPassword, setShowAdminPassword] = useState(false)

  const isFirstSetup = systemHasUsers === false

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (!email.trim() || !password) {
      setErrorMessage('Por favor, informe seu e-mail e sua senha.')
      return
    }

    setIsLoading(true)
    try {
      const res = await login(email, password)
      if (!res.success) {
        setErrorMessage(res.error || 'E-mail ou senha incorretos.')
      } else {
        toast({
          title: 'Login efetuado com sucesso!',
          description: 'Bem-vindo de volta ao Inflow.',
        })
        onSuccess?.()
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'E-mail ou senha incorretos.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleSetupFirstAdmin = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (!adminName.trim() || !adminEmail.trim() || !adminPassword) {
      setErrorMessage('Todos os campos são obrigatórios.')
      return
    }

    if (adminPassword.length < 8) {
      setErrorMessage('A senha deve conter no mínimo 8 caracteres.')
      return
    }

    if (adminPassword !== adminPasswordConfirm) {
      setErrorMessage('As senhas não coincidem.')
      return
    }

    setIsSettingUpAdmin(true)
    try {
      await userService.setupInitialAdmin({
        name: adminName.trim(),
        email: adminEmail.trim().toLowerCase(),
        password: adminPassword,
      })

      toast({
        title: 'Primeiro acesso configurado com sucesso!',
        description: 'Você já é o Gestor do sistema. Conectando...',
      })

      // Realizar login automático com a conta recém-criada
      const loginRes = await login(adminEmail.trim().toLowerCase(), adminPassword)
      if (loginRes.success) {
        onSuccess?.()
      } else {
        await checkSetupStatus()
      }
    } catch (err: any) {
      console.error('Setup error:', err)
      setErrorMessage(err?.message || 'Falha ao configurar a conta do gestor.')
    } finally {
      setIsSettingUpAdmin(false)
    }
  }

  return (
    <div className="min-h-screen min-h-[100dvh] w-full bg-[#0B0C11] text-[#F8FAFC] flex flex-col justify-between items-center p-4 sm:p-6 md:p-8 relative overflow-hidden font-sans select-none">
      {/* Background radial gradients & subtle animated aurora/dots */}
      <div
        className="absolute inset-0 bg-dot-grid opacity-60 pointer-events-none"
        aria-hidden="true"
      />

      {/* Discreto glow radial dourado no topo central (Linear/Vercel aesthetic) */}
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] sm:w-[800px] h-[340px] bg-gradient-to-b from-[#D4AF37]/10 via-[#D4AF37]/[0.02] to-transparent rounded-full blur-3xl pointer-events-none animate-pulse-subtle"
        aria-hidden="true"
      />

      {/* Glow secundário sutil na base grafite */}
      <div
        className="absolute -bottom-32 -right-32 w-96 h-96 bg-[#1B1F2A]/60 rounded-full blur-3xl pointer-events-none"
        aria-hidden="true"
      />

      {/* Top spacing / subtle status pill */}
      <header className="relative z-10 pt-2 sm:pt-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#161922]/80 border border-white/10 backdrop-blur-md text-[11px] font-medium text-[#94A3B8]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-pulse" />
          <span>Plataforma Corporativa Segura</span>
        </div>
      </header>

      {/* Center Container: Card SaaS Moderno (Linear-inspired glass/grafite) */}
      <main className="w-full max-w-[420px] relative z-10 my-auto py-4">
        {/* Card Principal */}
        <div className="relative rounded-2xl bg-[#161922]/90 border border-white/10 backdrop-blur-xl shadow-2xl shadow-black/60 p-6 sm:p-8 transition-all animate-fade-in-up duration-300">
          {/* Subtle top border highlight */}
          <div
            className="absolute -top-px left-8 right-8 h-px bg-gradient-to-r from-transparent via-[#D4AF37]/40 to-transparent"
            aria-hidden="true"
          />

          {/* Logo Inflow em destaque: símbolo em dourado #D4AF37 + wordmark com shimmer */}
          <div className="text-center space-y-3 mb-6">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#0B0C11] border border-white/10 text-[#D4AF37] shadow-inner shadow-[#D4AF37]/10 transition-transform duration-200 hover:scale-105">
              <Layers className="w-6 h-6 text-[#D4AF37]" />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-center gap-1.5">
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight leading-none">
                  <span className="inflow-brand-shimmer">Inflow</span>
                </h1>
              </div>
              <p className="text-xs text-[#94A3B8] font-normal">
                {isFirstSetup
                  ? 'Configuração Inicial de Gestão'
                  : 'Gestão Inteligente & Produtividade'}
              </p>
            </div>
          </div>

          {/* Title and subtitle */}
          <div className="text-center mb-6">
            <h2 className="text-base sm:text-lg font-bold text-[#F8FAFC] tracking-tight">
              {isFirstSetup ? 'Criar Acesso do Gestor' : 'Bem-vindo de volta'}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              {isFirstSetup
                ? 'Configure a conta principal para iniciar as operações'
                : 'Informe seu e-mail corporativo para acessar sua equipe'}
            </p>
          </div>

          {/* Alerta de erro com design clean */}
          {errorMessage && (
            <Alert
              variant="destructive"
              className="mb-5 bg-rose-500/10 border-rose-500/30 text-rose-300 text-xs py-2.5 px-3 rounded-xl flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <AlertDescription className="text-xs text-rose-200 leading-relaxed font-normal">
                {errorMessage}
              </AlertDescription>
            </Alert>
          )}

          {isFirstSetup ? (
            /* Modo Primeiro Gestor (banco limpo) */
            <form onSubmit={handleSetupFirstAdmin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-name" className="text-xs font-medium text-[#CBD5E1]">
                  Nome Completo
                </Label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
                  <Input
                    id="admin-name"
                    type="text"
                    placeholder="Carlos Oliveira"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    required
                    autoFocus
                    className="pl-9 h-10 bg-[#1B1F2A] border-[#222736] text-[#F8FAFC] text-xs rounded-xl focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]/50 placeholder:text-[#64748B] transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-email" className="text-xs font-medium text-[#CBD5E1]">
                  E-mail Corporativo
                </Label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
                  <Input
                    id="admin-email"
                    type="email"
                    placeholder="gestor@empresa.com.br"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    required
                    className="pl-9 h-10 bg-[#1B1F2A] border-[#222736] text-[#F8FAFC] text-xs rounded-xl focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]/50 placeholder:text-[#64748B] transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-pass" className="text-xs font-medium text-[#CBD5E1]">
                  Definir Senha (mínimo 8 caracteres)
                </Label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
                  <Input
                    id="admin-pass"
                    type={showAdminPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    required
                    minLength={8}
                    className="pl-9 pr-9 h-10 bg-[#1B1F2A] border-[#222736] text-[#F8FAFC] text-xs rounded-xl focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]/50 placeholder:text-[#64748B] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword(!showAdminPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#CBD5E1] transition-colors"
                    tabIndex={-1}
                    aria-label={showAdminPassword ? 'Ocultar senha' : 'Ver senha'}
                  >
                    {showAdminPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-pass-confirm" className="text-xs font-medium text-[#CBD5E1]">
                  Confirmar Senha
                </Label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
                  <Input
                    id="admin-pass-confirm"
                    type={showAdminPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={adminPasswordConfirm}
                    onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                    required
                    minLength={8}
                    className="pl-9 pr-9 h-10 bg-[#1B1F2A] border-[#222736] text-[#F8FAFC] text-xs rounded-xl focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]/50 placeholder:text-[#64748B] transition-colors"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSettingUpAdmin}
                className="w-full h-10 mt-2 bg-[#D4AF37] hover:bg-[#B8962E] active:bg-[#997B20] text-[#0B0C11] font-bold text-xs gap-2 rounded-xl inline-flex items-center justify-center transition-all duration-150 shadow-md shadow-[#D4AF37]/20 shimmer-sheen cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSettingUpAdmin ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-[#0B0C11]" />
                    <span>Configurando Acesso...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#0B0C11]" />
                    <span>Criar Gestor & Iniciar Inflow</span>
                    <ArrowRight className="w-4 h-4 text-[#0B0C11]" />
                  </>
                )}
              </button>
            </form>
          ) : (
            /* Formulário Padrão de Login */
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-email" className="text-xs font-medium text-[#CBD5E1]">
                  E-mail Corporativo
                </Label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
                  <Input
                    id="login-email"
                    type="email"
                    placeholder="seu.email@empresa.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoFocus
                    autoComplete="email"
                    className="pl-9 h-10 bg-[#1B1F2A] border-[#222736] text-[#F8FAFC] text-xs rounded-xl focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]/50 placeholder:text-[#64748B] transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="login-pass" className="text-xs font-medium text-[#CBD5E1]">
                    Senha de Acesso
                  </Label>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
                  <Input
                    id="login-pass"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className="pl-9 pr-9 h-10 bg-[#1B1F2A] border-[#222736] text-[#F8FAFC] text-xs rounded-xl focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]/50 placeholder:text-[#64748B] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#CBD5E1] transition-colors"
                    tabIndex={-1}
                    aria-label={showPassword ? 'Ocultar senha' : 'Ver senha'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Botão de envio dourado com shimmer e feedback de loading */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-10 mt-2 bg-[#D4AF37] hover:bg-[#B8962E] active:bg-[#997B20] text-[#0B0C11] font-bold text-xs gap-2 rounded-xl inline-flex items-center justify-center transition-all duration-150 shadow-md shadow-[#D4AF37]/20 shimmer-sheen cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-[#0B0C11]" />
                    <span>Autenticando...</span>
                  </>
                ) : (
                  <>
                    <span>Entrar no Inflow</span>
                    <ArrowRight className="w-4 h-4 text-[#0B0C11]" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* Divisor discreto e link de ativação */}
          <div className="mt-6 pt-5 border-t border-white/5 space-y-3">
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
              <span>Recebeu um convite da gestão?</span>
              <a
                href="/ativar"
                className="font-medium text-[#D4AF37] hover:text-[#FDE047] transition-colors hover:underline inline-flex items-center gap-1"
              >
                <span>Ativar conta</span>
                <ArrowRight className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      </main>

      {/* Footer corporativo seguro e sutil */}
      <footer className="relative z-10 py-3 text-center space-y-1 text-[#64748B]">
        <div className="flex items-center justify-center gap-1.5 text-xs text-[#94A3B8]">
          <Shield className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Acesso protegido por autenticação corporativa Inflow</span>
        </div>
        <p className="text-[11px] text-[#64748B]">Infolegis • Soluções em Gestão & Produtividade</p>
      </footer>
    </div>
  )
}

export default LoginPage
