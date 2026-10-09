// ============================================================
// Ciclo comercial: quando uma oportunidade (comercial_deals) entra na etapa "Ganha",
// cria ou vincula automaticamente o Cliente na carteira (coleção clients).
// - Se o deal já tem client vinculado, não faz nada (evita recursão).
// - Procura cliente existente pelo telefone (últimos 8 dígitos) ou nome; se não achar, cria.
// - Atualiza o lead de origem (se houver) para "Convertido em Venda".
// - Reabrir a venda NÃO remove o cliente da carteira (histórico preservado).
// REGRA DA PLATAFORMA: toda a lógica fica DENTRO do callback.
// ============================================================

onRecordAfterUpdateSuccess((e) => {
  try {
    const deal = e.record
    const stage = deal.getString('stage')
    if (stage !== 'Ganha') {
      e.next()
      return
    }

    const existingClientId = deal.getString('client') || ''
    const customerName = deal.getString('customer_name') || 'Cliente'
    const customerContact = deal.getString('customer_contact') || ''
    const dealId = deal.id
    const leadId = deal.getString('lead') || ''
    const sector = deal.getString('sector') || 'Geral'
    const dealValue = deal.getInt('value') || 0
    const assignee = deal.getString('assignee') || ''

    let clientId = existingClientId

    if (!clientId) {
      const clientsCol = $app.findCollectionByNameOrId('clients')

      // 1. Procura cliente existente por telefone ou nome exato (não duplica carteira)
      let found = null
      const digits = customerContact.replace(/\D/g, '')
      const phoneFragment = digits.length >= 8 ? digits.slice(-8) : digits
      if (phoneFragment) {
        const byPhone = $app.findRecordsByFilter(
          'clients',
          `phone ~ "${phoneFragment}"`,
          '-created',
          1,
          0,
        )
        if (byPhone && byPhone.length > 0) found = byPhone[0]
      }
      if (!found) {
        const safeName = customerName.replace(/"/g, '\\"')
        const byName = $app.findRecordsByFilter('clients', `name = "${safeName}"`, '-created', 1, 0)
        if (byName && byName.length > 0) found = byName[0]
      }

      if (found) {
        clientId = found.id
      } else {
        // 2. Cria o cliente na carteira
        const rec = new Record(clientsCol)
        rec.set('name', customerName)
        rec.set('phone', customerContact)
        rec.set('sector', sector)
        rec.set('status', 'ativo')
        rec.set('monthly_value', dealValue)
        rec.set('origin_deal', dealId)
        if (leadId) rec.set('origin_lead', leadId)
        if (assignee) rec.set('created_by', assignee)
        rec.set(
          'notes',
          'Cliente criado automaticamente pela venda "' + deal.getString('title') + '".',
        )
        $app.save(rec)
        clientId = rec.id
        console.log(
          '[clients_cycle] Cliente criado automaticamente a partir da venda: ' + customerName,
        )
      }

      // 3. Vincula o cliente à venda (o save aninhado re-dispara este hook,
      //    que na 2ª passada encontra client preenchido e não faz nada)
      deal.set('client', clientId)
      $app.save(deal)
    }

    // 4. Marca o lead de origem como convertido
    if (leadId) {
      try {
        const lead = $app.findRecordById('leads', leadId)
        if (lead.getString('status') !== 'Convertido em Venda') {
          lead.set('status', 'Convertido em Venda')
          $app.save(lead)
        }
      } catch (leadErr) {
        console.log('[clients_cycle] Erro ao atualizar lead:', leadErr)
      }
    }

    e.next()
  } catch (err) {
    console.log('[clients_cycle] Erro no ciclo cliente:', err && err.message ? err.message : err)
    e.next()
  }
}, 'comercial_deals')
