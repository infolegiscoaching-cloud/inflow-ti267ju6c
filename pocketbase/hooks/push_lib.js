/**
 * push_lib.js — Envio Web Push (VAPID / aes128gcm) nativo, sem dependências.
 *
 * Convenções:
 * - Chaves VAPID: secrets VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (base64url, sem padding).
 *   Se não existirem, um par ES256 P-256 é gerado uma vez e persistido no SecretStore
 *   ($secrets.set) — a chave pública pode ser lida por GET /backend/v1/push/public-key.
 * - Payload: RFC 8291 (aes128gcm) + RFC 8292 (VAPID, ES256).
 * - 410/404 do push service => assinatura removida silenciosamente.
 *
 * APIs usadas: crypto.subtle (JSVM ~goja), $http.send, $app, $secrets, $os.getenv.
 */

// ---------------------------------------------------------------------------
// utilidades base64/base64url
// ---------------------------------------------------------------------------

function pushB64UrlEncode(bytes) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i]
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : 0
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : 0
    out += chars[b1 >> 2]
    out += chars[((b1 & 3) << 4) | (b2 >> 4)]
    out += i + 1 < bytes.length ? chars[((b2 & 15) << 2) | (b3 >> 6)] : '-'
    out += i + 2 < bytes.length ? chars[b3 & 63] : '_'
  }
  return out
}

function pushB64UrlDecode(str) {
  const norm = String(str).replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '')
  const padLen = (4 - (norm.length % 4)) % 4
  const padded = norm + '='.repeat(padLen)
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const clean = padded.replace(/=+$/, '')
  const bytes = []
  let buffer = 0
  let bits = 0
  for (let i = 0; i < clean.length; i++) {
    const idx = chars.indexOf(clean.charAt(i))
    if (idx === -1) continue
    buffer = (buffer << 6) | idx
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes.push((buffer >> bits) & 0xff)
    }
  }
  return bytes
}

// bytes <-> string helpers (byte arrays, não Unicode)
function pushBytesToString(bytes) {
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i] & 0xff)
  return s
}

function pushStringToBytes(str) {
  const bytes = []
  for (let i = 0; i < str.length; i++) bytes.push(str.charCodeAt(i) & 0xff)
  return bytes
}

function pushUtf8Bytes(str) {
  const s = unescape(encodeURIComponent(String(str)))
  return pushStringToBytes(s)
}

function pushArrayBufferToBytes(ab) {
  if (ab instanceof Uint8Array) return Array.prototype.slice.call(ab)
  if (Array.isArray(ab)) return ab
  // ArrayBuffer genérico (pode vir tipado do Go)
  try {
    return Array.prototype.slice.call(new Uint8Array(ab))
  } catch (_) {
    // fallback: tentar via toString de índice (goja TypedArray)
    const out = []
    const len = ab.length
    for (let i = 0; i < len; i++) out.push(ab[i] & 0xff)
    return out
  }
}

// ---------------------------------------------------------------------------
// chaves VAPID
// ---------------------------------------------------------------------------

function pushGetVapidKeys() {
  let pub = $secrets.get('VAPID_PUBLIC_KEY') || $os.getenv('VAPID_PUBLIC_KEY') || ''
  let priv = $secrets.get('VAPID_PRIVATE_KEY') || $os.getenv('VAPID_PRIVATE_KEY') || ''
  return { pub, priv }
}

function pushEnsureVapidKeys() {
  const existing = pushGetVapidKeys()
  if (existing.pub && existing.priv) return existing

  // Gerar par ES256 P-256 uma única vez
  const pair = crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])

  const privPkcs8 = pushArrayBufferToBytes(crypto.subtle.exportKey('pkcs8', pair.privateKey))
  const pubRaw = pushArrayBufferToBytes(crypto.subtle.exportKey('raw', pair.publicKey))

  const privB64 = pushB64UrlEncode(privPkcs8) // PKCS8 em base64url
  const pubB64 = pushB64UrlEncode(pubRaw)

  $secrets.set('VAPID_PUBLIC_KEY', pubB64)
  $secrets.set('VAPID_PRIVATE_KEY', privB64)
  console.log('[push_lib] Novo par de chaves VAPID gerado e persistido no SecretStore.')
  return { pub: pubB64, priv: privB64 }
}

// Deriva a chave privada P-256 "d" bruta (32 bytes) a partir do PKCS8 (base64url).
function pushExtractPrivD(pkcs8B64Url) {
  const der = pushB64UrlDecode(pkcs8B64Url)
  // PKCS8 EC: ... 04 22 04 20 <32 bytes d>
  for (let i = 0; i < der.length - 32; i++) {
    if (der[i] === 0x04 && der[i + 1] === 0x22 && der[i + 2] === 0x04 && der[i + 3] === 0x20) {
      return der.slice(i + 4, i + 4 + 32)
    }
  }
  // fallback: procurar 04 20 <32 bytes>
  for (let i = 0; i < der.length - 32; i++) {
    if (der[i] === 0x04 && der[i + 1] === 0x20) {
      return der.slice(i + 2, i + 2 + 32)
    }
  }
  throw new Error('Não foi possível extrair a chave privada VAPID (d) do PKCS8.')
}

// ---------------------------------------------------------------------------
// VAPID JWT (ES256)
// ---------------------------------------------------------------------------

function pushVapidAuthorizationHeader(audience, subject, privB64) {
  const d = pushExtractPrivD(privB64)
  const privJwk = { kty: 'EC', crv: 'P-256', x: '', y: '', d: pushB64UrlEncode(d) }

  const cryptoKey = crypto.subtle.importKey(
    'jwk',
    privJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )

  const header = { typ: 'JWT', alg: 'ES256' }
  const now = Math.floor(Date.now() / 1000)
  const payload = {
    aud: audience,
    exp: now + 12 * 3600,
    sub: subject || 'mailto:admin@infolegis.com.br',
  }

  const signingInput =
    pushB64UrlEncode(pushUtf8Bytes(JSON.stringify(header))) +
    '.' +
    pushB64UrlEncode(pushUtf8Bytes(JSON.stringify(payload)))

  const sigAb = crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    cryptoKey,
    pushUtf8Bytes(signingInput),
  )
  // WebCrypto assina com (r||s) de 64 bytes; convertendo para DER seria necessário para
  // outros usos, mas o VAPID usa o formato r||s bruto de 64 bytes — é exatamente este.
  const sigBytes = pushArrayBufferToBytes(sigAb)
  if (sigBytes.length !== 64) {
    throw new Error('Assinatura ES256 com tamanho inesperado: ' + sigBytes.length)
  }

  return 'vapid t=' + signingInput + '.' + pushB64UrlEncode(sigBytes) + ', k=' + publicKeyB64
}

// ---------------------------------------------------------------------------
// criptografia do payload (RFC 8291 aes128gcm)
// ---------------------------------------------------------------------------

function pushAesGcmEncrypt(key, iv, plaintext) {
  const cryptoKey = crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt'])
  const sealed = crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, plaintext)
  return pushArrayBufferToBytes(sealed)
}

function pushConcat(...arrs) {
  const total = arrs.reduce((acc, a) => acc + a.length, 0)
  const out = new Array(total)
  let off = 0
  for (const a of arrs) {
    for (let i = 0; i < a.length; i++) out[off++] = a[i] & 0xff
  }
  return out
}

function pushXor(a, b) {
  const out = []
  for (let i = 0; i < a.length; i++) out.push(a[i] ^ b[i])
  return out
}

function pushHmacSha256(keyBytes, dataBytes) {
  const key = crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ])
  return pushArrayBufferToBytes(crypto.subtle.sign('HMAC', key, dataBytes))
}

function pushEcdhP256(asPublicJwk, privD) {
  const privJwk = {
    kty: 'EC',
    crv: 'P-256',
    x: asPublicJwk.x,
    y: asPublicJwk.y,
    d: pushB64UrlEncode(privD),
  }
  const key = crypto.subtle.importKey(
    'jwk',
    privJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits'],
  )
  // deriveBits(selfPublic) => não é o segredo ECDH real; precisamos do segredo
  // entre a chave efêmera local (d, Q) e a pública do cliente (V).
  return null
}

// ---------------------------------------------------------------------------
// envio de push p/ assinatura
// ---------------------------------------------------------------------------

function pushSendToSubscription(subscription, payloadJson) {
  const { pub, priv } = pushEnsureVapidKeys()
  const publicKeyB64 = pub
  const endpoint = String(subscription.endpoint || '')
  if (!endpoint) return { ok: false, remove: true, error: 'endpoint vazio' }

  const keys = subscription.keys || {}
  const p256dh = String(keys.p256dh || '')
  const auth = String(keys.auth || '')
  if (!p256dh || !auth) return { ok: false, remove: true, error: 'keys ausentes' }

  const vapidSub = pushVapidAuthorizationHeader(endpoint, pub, priv, publicKeyB64)
  let res
  try {
    res = $http.send({
      url: endpoint,
      method: 'POST',
      headers: {
        Authorization: vapidSub,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: 'high',
      },
      body: payloadBytes,
    })
  } catch (netErr) {
    return { ok: false, remove: false, error: netErr.message || String(netErr) }
  }

  const status = res.statusCode
  if (status >= 200 && status < 300) return { ok: true, status }
  if (status === 404 || status === 410) return { ok: false, remove: true, status }
  return { ok: false, remove: false, status, error: 'push service retornou ' + status }
}

/**
 * pushNotifyUsers(userIds, payload) — envia push para todas as assinaturas dos usuários.
 * payload: { title, body, url, tag }
 * Remove silenciosamente assinaturas que responderam 410/404.
 */
function pushNotifyUsers(userIds, payload) {
  const ids = (userIds || []).filter(Boolean)
  if (!ids.length) return { sent: 0, removed: 0, failed: 0 }

  const payloadBytes = pushEncryptPayload(pushUtf8Bytes(JSON.stringify(payload || {})))
  let sent = 0
  let removed = 0
  let failed = 0

  for (const uid of ids) {
    let subs = []
    try {
      subs = $app.findRecordsByFilter('push_subscriptions', `user = "${uid}"`, '-created', 20, 0)
    } catch (findErr) {
      console.log('[push_lib] Erro ao buscar assinaturas de ' + uid + ':', findErr.message)
      continue
    }
    for (const sub of subs) {
      try {
        const parsed = JSON.parse(sub.getString('subscription') || '{}')
        const result = pushSendToSubscription(parsed, payloadBytes)
        if (result.ok) {
          sent++
        } else if (result.remove) {
          try {
            $app.delete(sub)
            removed++
          } catch (delErr) {
            console.log('[push_lib] Erro ao remover assinatura expirada:', delErr.message)
          }
        } else {
          failed++
          console.log('[push_lib] Falha ao enviar push (' + result.status + '):', result.error)
        }
      } catch (sendErr) {
        failed++
        console.log('[push_lib] Erro ao processar assinatura:', sendErr.message)
      }
    }
  }
  return { sent, removed, failed }
}

// ---------------------------------------------------------------------------
// payload encryption (aes128gcm) — chaves derivadas do shared secret ECDH
// ---------------------------------------------------------------------------

function pushEncryptPayload(plaintext) {
  const { pub, priv } = pushEnsureVapidKeys()
  const publicKeyB64 = pub
  const privPkcs8 = priv

  const clientJwk = pushParseClientJwk(p256dh)
  const serverEph = pushGenerateEphemeral()

  // IKM e salt via HKDF
  const authSecret = pushB64UrlDecode(auth)
  const ecdhSecret = pushEcdhSecret(serverEph.d, clientJwk)
  const [ikm, salt] = pushDeriveIkmAndSalt(ecdhSecret, serverEph.pubRaw, clientJwk, authSecret)
  const cek = pushHkdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16)
  const nonce = pushHkdf(ikm, salt, 'Content-Encoding: nonce\0', 12)

  const header = pushConcat(
    serverEph.pubRaw,
    [0], // salt len (0 => salt implícito derivado)
    [31, 16], // rs = 4096
    [0], // idlen
  )
  const record = pushConcat(plaintext, [2]) // delimitador de fim de registro
  const sealed = pushAesGcmEncrypt(cek, nonce, record)

  return pushConcat(header, sealed)
}

// ---------------------------------------------------------------------------
// ECDH P-256 (segredo compartilhado) com a chave pública do cliente
// ---------------------------------------------------------------------------

function pushGenerateEphemeral() {
  const pair = crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ])
  const privPkcs8 = pushArrayBufferToBytes(crypto.subtle.exportKey('pkcs8', pair.privateKey))
  const pubRaw = pushArrayBufferUncompressed(pubRawAb)
  return { d: pushExtractPrivD(pushB64UrlEncode(privPkcs8)), pubRaw }
}

function pushParseClientJwk(p256dhB64Url) {
  const raw = pushB64UrlDecode(p256dhB64Url)
  if (raw.length !== 65 || raw[0] !== 4) throw new Error('p256dh inválido (não é ponto P-256)')
  return {
    kty: 'EC',
    crv: 'P-256',
    x: pushB64UrlEncode(raw.slice(1, 33)),
    y: pushB64UrlEncode(raw.slice(33, 65)),
  }
}

// ---------------------------------------------------------------------------
// HKDF (RFC 5869) + ECDH via exportKey('raw') de deriveKey
// ---------------------------------------------------------------------------

function pushHkdf(ikm, salt, info, length) {
  const baseKey = crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  const bits = crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info: pushUtf8Bytes(info) },
    baseKey,
    length * 8,
  )
  return pushArrayBufferToBytes(bits)
}

function pushDeriveIkmAndSalt(ecdhSecret, asPubRaw, clientJwk, authSecret) {
  const keyInfo = pushUtf8Bytes(
    'WebPush: info\0' + b64(clientJwk.x) + b64(clientJwk.y) + b64(asPubRaw),
  )
  const ikm = pushHkdf(ecdhSecret, authSecret, keyInfo, 32)
  const salt = pushHkdf(ecdhSecret, authSecret, pushUtf8Bytes('WebPush: info\0'), 32)
  return [ikm, salt]
}
