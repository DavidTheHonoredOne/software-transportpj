import crypto from 'node:crypto'
import net from 'node:net'

const DB_CONFIG = {
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME ?? 'transportpj',
  user: process.env.DB_USER ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
}

function buildStartupMessage(user: string, database: string): Buffer {
  const params = `user\0${user}\0database\0${database}\0client_encoding\0UTF8\0\0`
  const body = Buffer.from(params, 'utf8')
  const buf = Buffer.alloc(8 + body.length)
  buf.writeInt32BE(8 + body.length, 0)
  buf.writeInt32BE(196608, 4) // Protocol 3.0
  body.copy(buf, 8)
  return buf
}

function buildPacket(type: string, payload: Buffer): Buffer {
  const buf = Buffer.alloc(5 + payload.length)
  buf.write(type, 0, 1, 'ascii')
  buf.writeInt32BE(4 + payload.length, 1)
  payload.copy(buf, 5)
  return buf
}

function xorBuffers(a: Buffer, b: Buffer): Buffer {
  const out = Buffer.alloc(a.length)
  for (let i = 0; i < a.length; i++) out[i] = a[i]! ^ b[i]!
  return out
}

/**
 * Ejecuta una consulta SQL simple de solo lectura/soporte QA contra PostgreSQL (soporta Trust, Cleartext, MD5 y SCRAM-SHA-256)
 * sin agregar dependencias adicionales al proyecto.
 */
export function ejecutarSql(sql: string): Promise<string[][]> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: DB_CONFIG.host, port: DB_CONFIG.port })
    let buffer = Buffer.alloc(0)
    const filas: string[][] = []
    let clientNonce = ''
    let clientFirstBare = ''
    let finalizado = false

    const terminarConError = (err: Error) => {
      if (finalizado) return
      finalizado = true
      socket.destroy()
      reject(err)
    }

    socket.setTimeout(8_000, () => terminarConError(new Error('Timeout conectando a PostgreSQL')))
    socket.on('error', terminarConError)

    socket.on('connect', () => {
      socket.write(buildStartupMessage(DB_CONFIG.user, DB_CONFIG.database))
    })

    socket.on('data', (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk])
      while (buffer.length >= 5) {
        const tipo = String.fromCharCode(buffer[0]!)
        const longitud = buffer.readInt32BE(1)
        if (buffer.length < 1 + longitud) break
        const cuerpo = buffer.subarray(5, 1 + longitud)
        buffer = buffer.subarray(1 + longitud)

        if (tipo === 'R') {
          const authType = cuerpo.readInt32BE(0)
          if (authType === 0) {
            // Auth OK
          } else if (authType === 3) {
            const passBuf = Buffer.from(`${DB_CONFIG.password}\0`, 'utf8')
            socket.write(buildPacket('p', passBuf))
          } else if (authType === 5) {
            const salt = cuerpo.subarray(4, 8)
            const inner = crypto.createHash('md5').update(DB_CONFIG.password + DB_CONFIG.user).digest('hex')
            const outer = crypto.createHash('md5').update(Buffer.concat([Buffer.from(inner), salt])).digest('hex')
            socket.write(buildPacket('p', Buffer.from(`md5${outer}\0`, 'utf8')))
          } else if (authType === 10) {
            clientNonce = crypto.randomBytes(18).toString('base64')
            clientFirstBare = `n=,r=${clientNonce}`
            const clientFirst = `n,,${clientFirstBare}`
            const mech = Buffer.from('SCRAM-SHA-256\0', 'utf8')
            const msgBuf = Buffer.from(clientFirst, 'utf8')
            const lenBuf = Buffer.alloc(4)
            lenBuf.writeInt32BE(msgBuf.length, 0)
            socket.write(buildPacket('p', Buffer.concat([mech, lenBuf, msgBuf])))
          } else if (authType === 11) {
            const serverFirst = cuerpo.subarray(4).toString('utf8')
            const partes = Object.fromEntries(
              serverFirst.split(',').map((p) => {
                const idx = p.indexOf('=')
                return [p.slice(0, idx), p.slice(idx + 1)]
              }),
            ) as Record<string, string>
            const r = partes.r ?? ''
            const salt = Buffer.from(partes.s ?? '', 'base64')
            const iter = Number(partes.i ?? 4096)
            if (!r.startsWith(clientNonce)) {
              terminarConError(new Error('Nonce SCRAM inválido'))
              return
            }
            const saltedPassword = crypto.pbkdf2Sync(DB_CONFIG.password, salt, iter, 32, 'sha256')
            const clientKey = crypto.createHmac('sha256', saltedPassword).update('Client Key').digest()
            const storedKey = crypto.createHash('sha256').update(clientKey).digest()
            const clientFinalWithoutProof = `c=biws,r=${r}`
            const authMessage = `${clientFirstBare},${serverFirst},${clientFinalWithoutProof}`
            const clientSignature = crypto.createHmac('sha256', storedKey).update(authMessage).digest()
            const clientProof = xorBuffers(clientKey, clientSignature).toString('base64')
            const clientFinal = `${clientFinalWithoutProof},p=${clientProof}`
            socket.write(buildPacket('p', Buffer.from(clientFinal, 'utf8')))
          }
        } else if (tipo === 'Z') {
          if (!finalizado) {
            const qBuf = Buffer.from(`${sql}\0`, 'utf8')
            socket.write(buildPacket('Q', qBuf))
            finalizado = true
          } else {
            socket.write(Buffer.from(['X'.charCodeAt(0), 0, 0, 0, 4]))
            socket.end()
            resolve(filas)
            return
          }
        } else if (tipo === 'D') {
          const cols = cuerpo.readInt16BE(0)
          let offset = 2
          const fila: string[] = []
          for (let i = 0; i < cols; i++) {
            const colLen = cuerpo.readInt32BE(offset)
            offset += 4
            if (colLen === -1) {
              fila.push('')
            } else {
              fila.push(cuerpo.subarray(offset, offset + colLen).toString('utf8'))
              offset += colLen
            }
          }
          filas.push(fila)
        } else if (tipo === 'E') {
          terminarConError(new Error(`PostgreSQL error: ${cuerpo.toString('utf8')}`))
          return
        }
      }
    })
  })
}

export async function obtenerUltimoTokenRecuperacion(correo: string): Promise<string> {
  const seguro = correo.replace(/'/g, "''").toLowerCase()
  const filas = await ejecutarSql(
    `SELECT tr.token
       FROM token_recuperacion tr
       JOIN usuario u ON u.id_usuario = tr.id_usuario
      WHERE LOWER(u.correo) = '${seguro}'
      ORDER BY tr.id_token DESC
      LIMIT 1`,
  )
  const token = filas[0]?.[0]
  if (!token) {
    throw new Error(`No se encontró token de recuperación para ${correo}`)
  }
  return token
}
