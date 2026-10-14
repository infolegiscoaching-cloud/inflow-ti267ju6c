import React, { useState, useEffect } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import {
  Layers,
  Lock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  ShieldCheck,
  UserCheck,
  Building2,
} from 'lucide-react'
import { userService } from '@/services/dataService'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { toast } from '@/hooks/use-toast'

export const ActivateAccountPage: React.FC = () => {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token') || ''

  const [isValidating, setIsValidating] = useState(true)
  const [tokenValid, setTokenValid] = useState(false)
  const [operatorInfo, setOperatorInfo] = useState<{
    name?: string
    email?: string
    sector?: string
    role?: string
  } | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)

  // Password submission state
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSuccess, setIsSuccess] = useState(false)

  // Validate token on mount
  useEffect(() => {
    const validate = async () => {
      if (!token) {
        setIsValidating(false)
        setTokenValid(false)
        setValidationError('Link de ativação inválido: token não informado.')
        return
      }

      try {
        const res = await userService.validateInviteToken(token)
        if (res.valid) {
          setTokenValid(true)
          setOperatorInfo({
            name: res.name,
            email: res.email,
            sector: res.sector,
            role: res.role,
          })
        } else {
          setTokenValid(false)
          setValidationError(res.error || 'Este link de ativação é inválido ou já foi utilizado.')
        }
      } catch (err: any) {
        setTokenValid(false)
        setValidationError(err?.message || 'Não foi possível validar o link de ativação.')
      } finally {
        setIsValidating(false)
      }
    }

    validate()
  }, [token])

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)

    if (!password || password.length < 8) {
      setSubmitError('A senha deve conter no mínimo 8 caracteres.')
      return
    }

    if (password !== passwordConfirm) {
      setSubmitError('As senhas digitadas não coincidem.')
      return
    }

    setIsSubmitting(true)
    try {
      const res = await userService.activateOperator({
        token,
        password,
      })

      setIsSuccess(true)
      toast({
        title: 'Cadastro ativado com sucesso!',
        description: 'Sua senha foi definida. Você já pode acessar o sistema Inflow.',
      })
    } catch (err: any) {
      console.error('Activation error:', err)
      setSubmitError(err?.message || 'Falha ao ativar o cadastro.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#0B0C11] text-[#F3F4F6] flex flex-col justify-center items-center p-4 relative overflow-hidden font-sans">
      {/* Background Glows */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-[#E2C06B]/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-[#151821] rounded-full blur-3xl pointer-events-none" />

      {/* Main Card */}
      <div className="w-full max-w-md relative z-10 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-lg bg-[#151821] border border-[#222736] text-[#E2C06B] shadow-xl mb-2">
            <Layers className="w-7 h-7 text-[#E2C06B]" />
          </div>
          <h1 className="text-3xl font-black text-[#F3F4F6] tracking-tight">Inflow</h1>
          <p className="text-xs text-[#A7ADBA]">by Infolegis • Ativação de Operador</p>
        </div>

        <Card className="border-[#222736] bg-[#151821] text-[#F3F4F6] shadow-2xl">
          {' '}
          {isValidating ? (
            <CardContent className="p-8 text-center space-y-3">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto text-indigo-500" />
              <p className="text-sm font-medium text-slate-300">Validando link de acesso...</p>
              <p className="text-xs text-slate-500">Aguarde enquanto verificamos seu convite.</p>
            </CardContent>
          ) : !tokenValid ? (
            <CardContent className="p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto border border-rose-500/30">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">Link Inválido ou Expirado</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {validationError ||
                    'Este link de validação não é mais válido. Se sua conta já foi ativada, faça o login normalmente.'}
                </p>
              </div>
              <Button
                onClick={() => navigate('/')}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold h-9 px-4 w-full"
              >
                Ir para a Tela de Login
              </Button>
            </CardContent>
          ) : isSuccess ? (
            <CardContent className="p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-white">Cadastro Ativado!</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Sua conta foi validada com sucesso e sua senha está configurada.
                </p>
              </div>
              <Button
                onClick={() => navigate('/')}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold h-10 px-4 w-full gap-2 shadow-lg shadow-indigo-600/30"
              >
                <ArrowRight className="w-4 h-4" />
                Acessar o Inflow Agora
              </Button>
            </CardContent>
          ) : (
            <>
              <CardHeader className="p-6 pb-3 border-b border-slate-800/80">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-indigo-400" />
                  <CardTitle className="text-lg font-bold text-white">
                    Validação de Cadastro
                  </CardTitle>
                </div>
                <CardDescription className="text-xs text-slate-400">
                  Defina sua senha de acesso para liberar a sua conta de operador.
                </CardDescription>

                {/* Operator Details Badge */}
                {operatorInfo && (
                  <div className="mt-3 p-3 bg-slate-950/70 rounded-xl border border-slate-800 text-xs space-y-1 text-slate-300">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{operatorInfo.name}</span>
                      <Badge
                        variant="outline"
                        className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 text-[10px]"
                      >
                        {operatorInfo.role === 'gestor' ? 'Gestor' : 'Colaborador'}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center justify-between">
                      <span>{operatorInfo.email}</span>
                      <span className="flex items-center gap-1 text-indigo-300 font-medium">
                        <Building2 className="w-3 h-3" />
                        {operatorInfo.sector}
                      </span>
                    </div>
                  </div>
                )}
              </CardHeader>

              <CardContent className="p-6">
                {submitError && (
                  <Alert
                    variant="destructive"
                    className="mb-4 bg-rose-950/50 border-rose-800 text-rose-200 text-xs"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-400" />
                    <AlertDescription>{submitError}</AlertDescription>
                  </Alert>
                )}

                <form onSubmit={handleActivate} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="new-pass" className="text-xs font-semibold text-slate-300">
                      Crie sua Senha (mínimo 8 caracteres)
                    </Label>
                    <div className="relative">
                      <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                      <Input
                        id="new-pass"
                        type="password"
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        minLength={8}
                        className="pl-9 bg-slate-950/80 border-slate-800 text-white text-xs h-10 focus:border-indigo-500 placeholder:text-slate-600"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="new-pass-confirm"
                      className="text-xs font-semibold text-slate-300"
                    >
                      Confirme a Nova Senha
                    </Label>
                    <div className="relative">
                      <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                      <Input
                        id="new-pass-confirm"
                        type="password"
                        placeholder="••••••••"
                        value={passwordConfirm}
                        onChange={(e) => setPasswordConfirm(e.target.value)}
                        required
                        minLength={8}
                        className="pl-9 bg-slate-950/80 border-slate-800 text-white text-xs h-10 focus:border-indigo-500 placeholder:text-slate-600"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-10 bg-[#E2C06B] hover:bg-[#D4B055] text-[#0B0C11] font-bold text-xs gap-2 rounded-lg mt-2 inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {isSubmitting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    Ativar Acesso & Conectar
                  </button>{' '}
                </form>
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </div>
  )
}
