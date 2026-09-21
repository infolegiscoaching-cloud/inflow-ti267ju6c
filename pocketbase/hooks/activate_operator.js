routerAdd('POST', '/backend/v1/activate-operator', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const token = (body.token || '').trim()
    const password = (body.password || '').trim()

    if (!token) {
      return e.badRequestError('Token de ativação ausente ou inválido.')
    }

    if (!password || password.length < 8) {
      return e.badRequestError('A senha deve conter no mínimo 8 caracteres.')
    }

    // Localizar operador pelo invite_token
    const matchingUsers = $app.findRecordsByFilter(
      '_pb_users_auth_',
      'invite_token = {:token}',
      '',
      1,
      0,
      { token: token },
    )

    if (!matchingUsers || matchingUsers.length === 0) {
      return e.badRequestError('Link de ativação inválido ou já utilizado.')
    }

    const userRecord = matchingUsers[0]

    // Atualizar senha, marcar como validado e remover o token temporário
    userRecord.setPassword(password)
    userRecord.setVerified(true)
    userRecord.set('invite_token', '')

    $app.save(userRecord)

    return e.json(200, {
      success: true,
      message: 'Cadastro ativado com sucesso! Você já pode realizar o login.',
      email: userRecord.getString('email'),
    })
  } catch (err) {
    return e.json(500, { error: err.message || 'Erro ao ativar cadastro do operador.' })
  }
})

routerAdd('GET', '/backend/v1/validate-invite-token', (e) => {
  try {
    const token = (e.requestInfo().query?.token || '').trim()
    if (!token) {
      return e.badRequestError('Token não informado.')
    }

    const matchingUsers = $app.findRecordsByFilter(
      '_pb_users_auth_',
      'invite_token = {:token}',
      '',
      1,
      0,
      { token: token },
    )

    if (!matchingUsers || matchingUsers.length === 0) {
      return e.json(404, { valid: false, error: 'Token inválido ou expirado.' })
    }

    const user = matchingUsers[0]
    return e.json(200, {
      valid: true,
      name: user.getString('name'),
      email: user.getString('email'),
      sector: user.getString('sector'),
      role: user.getString('role'),
    })
  } catch (err) {
    return e.json(500, { valid: false, error: err.message || 'Erro ao validar token.' })
  }
})

routerAdd('GET', '/backend/v1/system-setup-status', (e) => {
  try {
    const totalUsers = $app.countRecords('_pb_users_auth_')
    return e.json(200, {
      has_users: totalUsers > 0,
      total_users: totalUsers,
    })
  } catch (err) {
    return e.json(500, { error: err.message || 'Erro ao verificar status do sistema.' })
  }
})

// Endpoint especial para criar o primeiro gestor (setup inicial quando a base está 100% vazia)
routerAdd('POST', '/backend/v1/setup-initial-admin', (e) => {
  try {
    const totalUsers = $app.countRecords('_pb_users_auth_')
    if (totalUsers > 0) {
      return e.forbiddenError('O sistema já possui usuários cadastrados.')
    }

    const body = e.requestInfo().body || {}
    const name = (body.name || '').trim()
    const email = (body.email || '').trim().toLowerCase()
    const password = (body.password || '').trim()

    if (!name || !email || !password) {
      return e.badRequestError('Nome, e-mail e senha são obrigatórios.')
    }

    if (password.length < 8) {
      return e.badRequestError('A senha deve ter no mínimo 8 caracteres.')
    }

    const usersCol = $app.findCollectionByNameOrId('_pb_users_auth_')
    const adminRecord = new Record(usersCol)
    adminRecord.setEmail(email)
    adminRecord.setPassword(password)
    adminRecord.setVerified(true) // O primeiro gestor de setup já nasce verificado
    adminRecord.set('name', name)
    adminRecord.set('emailVisibility', true)
    adminRecord.set('role', 'gestor')
    adminRecord.set('sector', 'Gestão')

    $app.save(adminRecord)

    return e.json(200, {
      success: true,
      message: 'Gestor principal configurado com sucesso!',
      email: email,
    })
  } catch (err) {
    return e.json(500, { error: err.message || 'Erro ao configurar gestor inicial.' })
  }
})
