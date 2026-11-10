// Resgate de acesso de operadores: reenvio de convite (não verificado) e redefinição
// de acesso (verificado, senha perdida). Ambos exigem gestor autenticado e operam
// sobre o registro EXISTENTE do usuário — nunca criam registro duplicado.
//
// POST /backend/v1/resend-operator-invite  { email }
//   → usuário não verificado: gera novo invite_token, envia e-mail, retorna link.
//
// POST /backend/v1/reset-operator-access   { email }
//   → usuário verificado: gera novo invite_token, invalida a senha antiga e envia
//     e-mail com link de ativação para definir nova senha (mesmo fluxo /ativar?token=).
//
// Importante: na JSVM do PocketBase, callbacks não enxergam declarações top-level —
// os helpers vivem DENTRO de cada routerAdd abaixo (duplicados de propósito).

routerAdd('POST', '/backend/v1/resend-operator-invite', (e) => {
  const requireGestor = (e2) => {
    const authRecord = e2.auth
    if (!authRecord) {
      throw new UnauthorizedError('Acesso restrito a gestores autenticados.')
    }
    if (authRecord.getString('role') !== 'gestor') {
      throw new ForbiddenError('Apenas gestores podem resgatar acesso de operadores.')
    }
  }

  const buildRecoveryResponse = (e2, userRecord, isReset) => {
    const email = userRecord.getString('email')
    const name = userRecord.getString('name') || email

    const rawToken = $security.randomString(32)
    userRecord.set('invite_token', rawToken)
    if (isReset) {
      // Invalida a senha antiga: troca por uma senha temporária aleatória que apenas
      // o fluxo de ativação posterior substitui pela nova senha escolhida.
      userRecord.setPassword($security.randomString(16) + 'A1!')
      userRecord.setVerified(false)
    }
    $app.save(userRecord)

    let siteUrl = $os.getenv('SITE_URL') || ''
    if (!siteUrl) {
      const origin = e2.request.header.get('Origin')
      const host = e2.request.header.get('Host')
      if (origin) {
        siteUrl = origin
      } else if (host) {
        siteUrl = 'https://' + host
      }
    }
    if (siteUrl.endsWith('/')) {
      siteUrl = siteUrl.slice(0, -1)
    }
    const activationUrl = siteUrl
      ? siteUrl + '/ativar?token=' + rawToken
      : '/ativar?token=' + rawToken

    const setorTexto = (() => {
      try {
        const raw = userRecord.getString('setores')
        const list = JSON.parse(raw) ?? []
        if (Array.isArray(list) && list.length > 0) return list.join(', ')
      } catch (_) {}
      const sector = userRecord.getString('sector')
      return sector || 'Geral'
    })()
    const roleLabel = userRecord.getString('role') === 'gestor' ? 'Gestor' : 'Colaborador'

    const emailHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #1e293b; background-color: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0;">
        <div style="text-align: center; margin-bottom: 24px;">
          <div style="display: inline-block; background-color: #4f46e5; color: white; padding: 12px 20px; border-radius: 8px; font-weight: 800; font-size: 20px; letter-spacing: -0.5px;">
            INFLOW
          </div>
          <p style="color: #64748b; font-size: 13px; margin-top: 8px;">Sistema Integrado de Gestão & Produtividade</p>
        </div>
        <div style="background-color: #ffffff; padding: 28px; border-radius: 10px; border: 1px solid #cbd5e1; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
          <h2 style="color: #0f172a; margin-top: 0; font-size: 18px;">Olá, ${name}!</h2>
          <p style="font-size: 14px; line-height: 1.6; color: #334155;">
            O gestor do Inflow reenviou o link de ativação do seu cadastro.
          </p>
          <p style="font-size: 14px; line-height: 1.6; color: #334155;">
            Para validar o seu cadastro e definir sua senha de acesso, clique no botão abaixo:
          </p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${activationUrl}" style="background-color: #4f46e5; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 14px; display: inline-block; box-shadow: 0 4px 6px -1px rgba(79, 70, 229, 0.2);">
              Ativar Minha Conta no Inflow
            </a>
          </div>
          <p style="font-size: 12px; color: #64748b; line-height: 1.5; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 16px;">
            Se o botão não funcionar, copie e cole este link no seu navegador:<br/>
            <a href="${activationUrl}" style="color: #4f46e5; word-break: break-all;">${activationUrl}</a>
          </p>
          <p style="font-size: 12px; color: #64748b; line-height: 1.5;">
            Setor(es): <strong>${setorTexto}</strong> • Função: <strong>${roleLabel}</strong>
          </p>
        </div>
        <div style="text-align: center; margin-top: 20px; font-size: 11px; color: #94a3b8;">
          Inflow Gestão de Equipe • Este é um e-mail automático do sistema.
        </div>
      </div>
    `

    let emailSent = false
    try {
      const mailClient = $app.newMailClient()
      mailClient.send({
        from: { address: 'contato@usecurling.com', name: 'Inflow Gestão' },
        to: [{ address: email, name: name }],
        subject: 'Reenvio de Convite de Acesso — Inflow Gestão de Equipe',
        html: emailHtml,
      })
      emailSent = true
    } catch (mailErr) {
      console.warn('Erro ao disparar e-mail de resgate de acesso:', mailErr)
    }

    return e2.json(200, {
      success: true,
      user_id: userRecord.id,
      email: email,
      name: name,
      email_sent: emailSent,
      activation_url: activationUrl,
      activation_token: rawToken,
    })
  }

  try {
    requireGestor(e)
    const body = e.requestInfo().body || {}
    const email = (body.email || '').trim().toLowerCase()
    if (!email) return e.badRequestError('E-mail é obrigatório.')

    let userRecord
    try {
      userRecord = $app.findAuthRecordByEmail('_pb_users_auth_', email)
    } catch (_) {
      return e.notFoundError('Nenhum operador encontrado com este e-mail.')
    }

    if (userRecord.getBool('verified')) {
      return e.badRequestError(
        'Este operador já está verificado. Use "Redefinir acesso" para gerar um novo link.',
      )
    }

    return buildRecoveryResponse(e, userRecord, false)
  } catch (err) {
    return e.json(500, { error: err.message || 'Erro ao reenviar convite.' })
  }
})

routerAdd('POST', '/backend/v1/reset-operator-access', (e) => {
  const requireGestor = (e2) => {
    const authRecord = e2.auth
    if (!authRecord) {
      throw new UnauthorizedError('Acesso restrito a gestores autenticados.')
    }
    if (authRecord.getString('role') !== 'gestor') {
      throw new ForbiddenError('Apenas gestores podem resgatar acesso de operadores.')
    }
  }

  const buildRecoveryResponse = (e2, userRecord, isReset) => {
    const email = userRecord.getString('email')
    const name = userRecord.getString('name') || email

    const rawToken = $security.randomString(32)
    userRecord.set('invite_token', rawToken)
    if (isReset) {
      // Invalida a senha antiga: troca por uma senha temporária aleatória que apenas
      // o fluxo de ativação posterior substitui pela nova senha escolhida.
      userRecord.setPassword($security.randomString(16) + 'A1!')
      userRecord.setVerified(false)
    }
    $app.save(userRecord)

    let siteUrl = $os.getenv('SITE_URL') || ''
    if (!siteUrl) {
      const origin = e2.request.header.get('Origin')
      const host = e2.request.header.get('Host')
      if (origin) {
        siteUrl = origin
      } else if (host) {
        siteUrl = 'https://' + host
      }
    }
    if (siteUrl.endsWith('/')) {
      siteUrl = siteUrl.slice(0, -1)
    }
    const activationUrl = siteUrl
      ? siteUrl + '/ativar?token=' + rawToken
      : '/ativar?token=' + rawToken

    const setorTexto = (() => {
      try {
        const raw = userRecord.getString('setores')
        const list = JSON.parse(raw) ?? []
        if (Array.isArray(list) && list.length > 0) return list.join(', ')
      } catch (_) {}
      const sector = userRecord.getString('sector')
      return sector || 'Geral'
    })()
    const roleLabel = userRecord.getString('role') === 'gestor' ? 'Gestor' : 'Colaborador'

    const emailHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #1e293b; background-color: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0;">
        <div style="text-align: center; margin-bottom: 24px;">
          <div style="display: inline-block; background-color: #4f46e5; color: white; padding: 12px 20px; border-radius: 8px; font-weight: 800; font-size: 20px; letter-spacing: -0.5px;">
            INFLOW
          </div>
          <p style="color: #64748b; font-size: 13px; margin-top: 8px;">Sistema Integrado de Gestão & Produtividade</p>
        </div>
        <div style="background-color: #ffffff; padding: 28px; border-radius: 10px; border: 1px solid #cbd5e1; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
          <h2 style="color: #0f172a; margin-top: 0; font-size: 18px;">Olá, ${name}!</h2>
          <p style="font-size: 14px; line-height: 1.6; color: #334155;">
            O gestor do Inflow solicitou a redefinição do seu acesso.
          </p>
          <p style="font-size: 14px; line-height: 1.6; color: #334155;">
            Para definir uma nova senha e retomar o acesso, clique no botão abaixo. Seu acesso anterior foi desativado.
          </p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${activationUrl}" style="background-color: #4f46e5; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 14px; display: inline-block; box-shadow: 0 4px 6px -1px rgba(79, 70, 229, 0.2);">
              Redefinir Meu Acesso
            </a>
          </div>
          <p style="font-size: 12px; color: #64748b; line-height: 1.5; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 16px;">
            Se o botão não funcionar, copie e cole este link no seu navegador:<br/>
            <a href="${activationUrl}" style="color: #4f46e5; word-break: break-all;">${activationUrl}</a>
          </p>
          <p style="font-size: 12px; color: #64748b; line-height: 1.5;">
            Setor(es): <strong>${setorTexto}</strong> • Função: <strong>${roleLabel}</strong>
          </p>
        </div>
        <div style="text-align: center; margin-top: 20px; font-size: 11px; color: #94a3b8;">
          Inflow Gestão de Equipe • Este é um e-mail automático do sistema.
        </div>
      </div>
    `

    let emailSent = false
    try {
      const mailClient = $app.newMailClient()
      mailClient.send({
        from: { address: 'contato@usecurling.com', name: 'Inflow Gestão' },
        to: [{ address: email, name: name }],
        subject: 'Redefinição de Acesso — Inflow Gestão de Equipe',
        html: emailHtml,
      })
      emailSent = true
    } catch (mailErr) {
      console.warn('Erro ao disparar e-mail de resgate de acesso:', mailErr)
    }

    return e2.json(200, {
      success: true,
      user_id: userRecord.id,
      email: email,
      name: name,
      email_sent: emailSent,
      activation_url: activationUrl,
      activation_token: rawToken,
    })
  }

  try {
    requireGestor(e)
    const body = e.requestInfo().body || {}
    const email = (body.email || '').trim().toLowerCase()
    if (!email) return e.badRequestError('E-mail é obrigatório.')

    let userRecord
    try {
      userRecord = $app.findAuthRecordByEmail('_pb_users_auth_', email)
    } catch (_) {
      return e.notFoundError('Nenhum operador encontrado com este e-mail.')
    }

    return buildRecoveryResponse(e, userRecord, true)
  } catch (err) {
    return e.json(500, { error: err.message || 'Erro ao redefinir acesso.' })
  }
})
