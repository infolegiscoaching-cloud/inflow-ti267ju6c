import React, { useState } from 'react'
import {
  Layers,
  Lock,
  Mail,
  User,
  Shield,
  ArrowRight,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Building2,
  Sparkles,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { userService } from '@/services/dataService'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { toast } from '@/hooks/use-toast'

interface LoginPageProps {
  onSuccess?: () => void
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess }) => {
  const { login, systemHasUsers, checkSetupStatus } = useAuth()

  // Form state
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // First admin setup states
  const [isSettingUpAdmin, setIsSettingUpAdmin] = useState(false)
  const [adminName, setAdminName] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState('')
  const [setupSuccess, setSetupSuccess] = useState(false)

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
        setErrorMessage(res.error || 'Credenciais inválidas.')
      } else {
        toast({
          title: 'Login efetuado com sucesso!',
          description: 'Bem-vindo de volta ao Inflow Gestão de Equipe.',
        })
        onSuccess?.()
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erro inesperado ao realizar login.')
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

      setSetupSuccess(true)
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
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4 relative overflow-hidden font-sans">
      {/* Background Glows */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-purple-600/20 rounded-full blur-3xl pointer-events-none" />

      {/* Main Container */}
      <div className="w-full max-w-md relative z-10 space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-indigo-400 text-white shadow-xl shadow-indigo-600/30 mb-2">
            <Layers className="w-8 h-8" />
          </div>
          <h1 className="text-3xl font-black text-white tracking-tight">Inflow</h1>
          <p className="text-sm text-slate-400">Sistema Integrado de Gestão & Produtividade</p>
        </div>

        {/* First Setup Mode Banner */}
        {isFirstSetup ? (
          <Card className="border-indigo-500/40 bg-slate-900/90 text-white shadow-2xl backdrop-blur-md">
            <CardHeader className="p-6 pb-3 text-center border-b border-slate-800">
              <div className="mx-auto w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center border border-amber-500/30 mb-2">
                <Sparkles className="w-5 h-5" />
              </div>
              <CardTitle className="text-lg font-bold text-white">
                Configuração Inicial do Sistema
              </CardTitle>
              <CardDescription className="text-xs text-slate-400">
                O sistema foi limpo e está pronto para uso. Crie a conta do primeiro{' '}
                <strong className="text-amber-300">Gestor Geral</strong> para começar a cadastrar os
                operadores.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6">
              {errorMessage && (
                <Alert
                  variant="destructive"
                  className="mb-4 bg-rose-950/50 border-rose-800 text-rose-200 text-xs"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400" />
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              )}

              <form onSubmit={handleSetupFirstAdmin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="admin-name" className="text-xs font-semibold text-slate-300">
                    Seu Nome Completo (Gestor)
                  </Label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <Input
                      id="admin-name"
                      placeholder="Ex: Carlos Oliveira"
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      required
                      className="pl-9 bg-slate-950/80 border-slate-800 text-white text-xs h-10 focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="admin-email" className="text-xs font-semibold text-slate-300">
                    Seu E-mail de Acesso
                  </Label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <Input
                      id="admin-email"
                      type="email"
                      placeholder="gestor@empresa.com.br"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      required
                      className="pl-9 bg-slate-950/80 border-slate-800 text-white text-xs h-10 focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="admin-pass" className="text-xs font-semibold text-slate-300">
                    Definir Senha (mínimo 8 caracteres)
                  </Label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <Input
                      id="admin-pass"
                      type="password"
                      placeholder="••••••••"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      required
                      minLength={8}
                      className="pl-9 bg-slate-950/80 border-slate-800 text-white text-xs h-10 focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="admin-pass-confirm"
                    className="text-xs font-semibold text-slate-300"
                  >
                    Confirmar Senha
                  </Label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <Input
                      id="admin-pass-confirm"
                      type="password"
                      placeholder="••••••••"
                      value={adminPasswordConfirm}
                      onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                      required
                      minLength={8}
                      className="pl-9 bg-slate-950/80 border-slate-800 text-white text-xs h-10 focus:border-indigo-500"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isSettingUpAdmin}
                  className="w-full h-10 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-2 shadow-lg shadow-indigo-600/30 mt-2"
                >
                  {isSettingUpAdmin ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                  Criar Acesso Gestor & Iniciar Inflow
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : (
          /* Standard Login Card */
          <Card className="border-slate-800 bg-slate-900/90 text-white shadow-2xl backdrop-blur-md">
            <CardHeader className="p-6 pb-3 text-center border-b border-slate-800/80">
              <CardTitle className="text-xl font-bold text-white">Acesso ao Inflow</CardTitle>
              <CardDescription className="text-xs text-slate-400">
                Digite suas credenciais corporativas para entrar
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6">
              {errorMessage && (
                <Alert
                  variant="destructive"
                  className="mb-4 bg-rose-950/50 border-rose-800 text-rose-200 text-xs"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400" />
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-email" className="text-xs font-semibold text-slate-300">
                    E-mail Corporativo
                  </Label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <Input
                      id="login-email"
                      type="email"
                      placeholder="seu.email@empresa.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoFocus
                      className="pl-9 bg-slate-950/80 border-slate-800 text-white text-xs h-10 focus:border-indigo-500 placeholder:text-slate-600"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="login-pass" className="text-xs font-semibold text-slate-300">
                      Senha
                    </Label>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <Input
                      id="login-pass"
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="pl-9 bg-slate-950/80 border-slate-800 text-white text-xs h-10 focus:border-indigo-500 placeholder:text-slate-600"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-10 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-2 shadow-lg shadow-indigo-600/30 mt-2"
                >
                  {isLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                  Entrar no Sistema
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Security Footer Notice */}
        <div className="text-center space-y-1">
          <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-indigo-400" />
            Acesso restrito e protegido por autenticação de operadores.
          </p>
          <p className="text-[10px] text-slate-600">
            Cadastros são realizados pelo Gestor com envio de link de validação por e-mail.
          </p>
        </div>
      </div>
    </div>
  )
}
