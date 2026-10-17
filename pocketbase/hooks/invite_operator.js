routerAdd('POST', '/backend/v1/invite-operator', (e) => {
  try {
    const authRecord = e.auth
    const body = e.requestInfo().body || {}
    const name = (body.name || '').trim()
    const email = (body.email || '').trim().toLowerCase()
    const role = (body.role || 'colaborador').trim()
    const rawSetores = body.setores
    let setores = []
    if (Array.isArray(rawSetores)) {
      setores = rawSetores.map((s) => String(s).trim()).filter(Boolean)
    } else if (body.sector) {
      setores = [String(body.sector).trim()].filter(Boolean)
    }
    const sector = (body.sector || (setores.length > 0 ? setores[0] : 'Geral')).trim()
    if (setores.length === 0 && sector) {
      setores = [sector]
    }

    if (!name || !email) {
      return e.badRequestError('Nome e e-mail são obrigatórios.')
    }

    // Validação de formato de email básico
    if (!email.includes('@') || !email.includes('.')) {
      return e.badRequestError('E-mail inválido.')
    }

    const usersCol = $app.findCollectionByNameOrId('_pb_users_auth_')
    const totalUsers = $app.countRecords('_pb_users_auth_')

    // Se já existem usuários, apenas gestores autenticados podem convidar operadores
    if (totalUsers > 0) {
      if (!authRecord) {
        return e.unauthorizedError('Acesso restrito a gestores autenticados.')
      }
      const callerRole = authRecord.getString('role')
      if (callerRole !== 'gestor') {
        return e.forbiddenError('Apenas gestores podem cadastrar novos operadores.')
      }
    }

    // Verificar se já existe usuário com este e-mail
    try {
      $app.findAuthRecordByEmail('_pb_users_auth_', email)
      return e.badRequestError('Já existe um operador cadastrado com este e-mail.')
    } catch (_) {
      // Usuário não existe, prosseguir
    }

    // Gerar token de ativação seguro e temporário
    const rawToken = $security.randomString(32)
    const tempPassword = $security.randomString(16) + 'A1!'

    const newRecord = new Record(usersCol)
    newRecord.setEmail(email)
    newRecord.setPassword(tempPassword)
    newRecord.setVerified(false) // Conta NÃO validada inicialmente
    newRecord.set('name', name)
    newRecord.set('emailVisibility', true) // Permite que a equipe e o gestor vejam o e-mail
    newRecord.set('role', totalUsers === 0 ? 'gestor' : role) // Primeiro usuário sempre vira gestor
    newRecord.set('sector', sector)
    newRecord.set('setores', setores)
    newRecord.set('invite_token', rawToken)

    $app.save(newRecord)

    // Determinar URL de ativação baseada em SITE_URL ou header Origin/Host
    let siteUrl = $os.getenv('SITE_URL') || ''
    if (!siteUrl) {
      const origin = e.request.header.get('Origin')
      const host = e.request.header.get('Host')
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

    // Disparar e-mail transacional de convite e ativação
    let emailSent = false
    try {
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
              Você foi cadastrado como operador no <strong>Inflow Gestão de Equipe</strong> para ${setores.length > 1 ? 'os setores <strong>' + setores.join(', ') + '</strong>' : 'o setor <strong>' + sector + '</strong>'} com a função de <strong>${totalUsers === 0 ? 'Gestor' : role}</strong>.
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
          </div>
          <div style="text-align: center; margin-top: 20px; font-size: 11px; color: #94a3b8;">
            Inflow Gestão de Equipe • Este é um e-mail automático do sistema.
          </div>
        </div>
      `

      const mailClient = $app.newMailClient()
      mailClient.send({
        from: {
          address: 'contato@usecurling.com',
          name: 'Inflow Gestão',
        },
        to: [{ address: email, name: name }],
        subject: 'Convite de Acesso — Inflow Gestão de Equipe',
        html: emailHtml,
      })
      emailSent = true
    } catch (mailErr) {
      console.warn('Erro ao disparar e-mail de ativação:', mailErr)
    }

    return e.json(200, {
      success: true,
      user_id: newRecord.id,
      email: email,
      email_sent: emailSent,
      activation_url: activationUrl,
      activation_token: rawToken,
    })
  } catch (err) {
    return e.json(500, { error: err.message || 'Erro ao processar convite do operador.' })
  }
})
