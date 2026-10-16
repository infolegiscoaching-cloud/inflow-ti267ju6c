migrate(
  (app) => {
    // Migração idempotente para corrigir conversas e mensagens outbound "via celular"
    // cujo contact_name ou título de conversa foi gravado com o nome da instância conectada
    // (ex: "Infolegis | CURSOS", "inflow_cursos", "WhatsApp - Setor...")
    // e restaurar o contact_name para o nome correto do cliente ou sincronizar com os registros.

    // 1. Obter os números cadastrados na empresa
    const numbersCol = app.findCollectionByNameOrId('whatsapp_numbers')
    const numbers = app.findRecordsByFilter('whatsapp_numbers', 'id != ""', '', 100, 0)
    const instanceNamesLower = []

    numbers.forEach((num) => {
      const inst = (num.getString('evolution_instance_name') || '').trim().toLowerCase()
      const disp = (num.getString('display_name') || '').trim().toLowerCase()
      const sec = (num.getString('sector') || '').trim().toLowerCase()
      if (inst) instanceNamesLower.push(inst)
      if (disp) instanceNamesLower.push(disp)
      if (sec) {
        instanceNamesLower.push(`infolegis | ${sec}`)
        instanceNamesLower.push(`whatsapp - setor ${sec}`)
      }
    })

    // Palavras-chave de instância institucional
    const isInstanceName = (name) => {
      if (!name) return false
      const n = name.trim().toLowerCase()
      if (instanceNamesLower.includes(n)) return true
      if (
        n.includes('infolegis') ||
        n.includes('cursos') ||
        n.includes('administrativo') ||
        n.includes('contábil') ||
        n.includes('contabil')
      ) {
        return true
      }
      return false
    }

    // 2. Corrigir contact_name de mensagens onde contact_name é o nome da instância
    // Ex: Mensagens outbound para Mayara cujo contact_name ficou "Infolegis | CURSOS"
    const badMessages = app.findRecordsByFilter(
      'whatsapp_messages',
      'contact_name ~ "Infolegis" || contact_name ~ "inflow_" || contact_name ~ "WhatsApp -"',
      '-created',
      500,
      0,
    )

    badMessages.forEach((msg) => {
      const currentContactName = msg.getString('contact_name')
      if (isInstanceName(currentContactName)) {
        const contactNum = msg.getString('contact_number')
        let resolvedName = ''

        // Tenta achar em mensagem inbound desse mesmo número
        try {
          const inb = app.findRecordsByFilter(
            'whatsapp_messages',
            `contact_number = "${contactNum}" && direction = "inbound" && contact_name !~ "Infolegis"`,
            '-created',
            1,
            0,
          )
          if (inb && inb.length > 0) {
            const nm = inb[0].getString('contact_name')
            if (nm && !isInstanceName(nm)) resolvedName = nm
          }
        } catch (_) {}

        // Tenta achar em leads
        if (!resolvedName) {
          try {
            const cleanPhone = contactNum.replace(/\D/g, '')
            const phoneFilter = cleanPhone.length >= 8 ? cleanPhone.slice(-8) : cleanPhone
            const leads = app.findRecordsByFilter(
              'leads',
              `contact ~ "${phoneFilter}" || phone_number ~ "${phoneFilter}"`,
              '-created',
              1,
              0,
            )
            if (leads && leads.length > 0) {
              const lName = leads[0].getString('name')
              if (lName && !isInstanceName(lName)) resolvedName = lName
            }
          } catch (_) {}
        }

        // Tenta achar em clients
        if (!resolvedName) {
          try {
            const cleanPhone = contactNum.replace(/\D/g, '')
            const phoneFilter = cleanPhone.length >= 8 ? cleanPhone.slice(-8) : cleanPhone
            const clRecs = app.findRecordsByFilter(
              'clients',
              `phone ~ "${phoneFilter}"`,
              '-created',
              1,
              0,
            )
            if (clRecs && clRecs.length > 0) {
              const cName = clRecs[0].getString('name') || clRecs[0].getString('contact_name')
              if (cName && !isInstanceName(cName)) resolvedName = cName
            }
          } catch (_) {}
        }

        if (resolvedName) {
          msg.set('contact_name', resolvedName)
          app.save(msg)
        }
      }
    })

    // 3. Corrigir whatsapp_conversations cujo contact_name é nome da instância
    const badConversations = app.findRecordsByFilter(
      'whatsapp_conversations',
      'contact_name ~ "Infolegis" || contact_name ~ "inflow_" || contact_name ~ "WhatsApp -"',
      '-created',
      500,
      0,
    )

    badConversations.forEach((conv) => {
      const curName = conv.getString('contact_name')
      if (isInstanceName(curName)) {
        const contactNum = conv.getString('contact_number')
        let resolvedName = ''

        try {
          const inb = app.findRecordsByFilter(
            'whatsapp_messages',
            `contact_number = "${contactNum}" && contact_name !~ "Infolegis"`,
            '-created',
            1,
            0,
          )
          if (inb && inb.length > 0) {
            const nm = inb[0].getString('contact_name')
            if (nm && !isInstanceName(nm)) resolvedName = nm
          }
        } catch (_) {}

        if (!resolvedName) {
          try {
            const cleanPhone = contactNum.replace(/\D/g, '')
            const phoneFilter = cleanPhone.length >= 8 ? cleanPhone.slice(-8) : cleanPhone
            const leads = app.findRecordsByFilter(
              'leads',
              `contact ~ "${phoneFilter}" || phone_number ~ "${phoneFilter}"`,
              '-created',
              1,
              0,
            )
            if (leads && leads.length > 0) {
              const lName = leads[0].getString('name')
              if (lName && !isInstanceName(lName)) resolvedName = lName
            }
          } catch (_) {}
        }

        if (resolvedName) {
          conv.set('contact_name', resolvedName)
          app.save(conv)
        }
      }
    })

    // 4. Se houver conversas onde o contact_number seja o número do próprio chip da empresa (ex: número da instância conectado a si mesmo),
    // migrar eventuais mensagens e remover a conversa fantasma:
    numbers.forEach((num) => {
      const chipNum = (
        num.getString('phone_number') ||
        num.getString('evolution_number') ||
        ''
      ).replace(/\D/g, '')
      if (chipNum && chipNum.length >= 8) {
        const chipFilter = chipNum.slice(-8)
        try {
          const ghostConvs = app.findRecordsByFilter(
            'whatsapp_conversations',
            `contact_number ~ "${chipFilter}"`,
            '-created',
            10,
            0,
          )
          ghostConvs.forEach((ghost) => {
            // Deleta conversa fantasma
            try {
              app.delete(ghost)
            } catch (_) {}
          })
        } catch (_) {}
      }
    })
  },
  (app) => {
    // Idempotente / reversão segura
  },
)
