import { expect, test, type Page } from '@playwright/test'
import {
  API_BASE,
  crearUsuarioClienteApi,
  fechaColombiaMasDias,
  programarViajeAisladoApi,
  vigilarSaludNavegador,
  type UsuarioPrueba,
} from './helpers/qa'

async function iniciarSesionEnUi(page: Page, usuario: UsuarioPrueba) {
  await page.goto('/ingresar')
  await page.locator('#correo').fill(usuario.correo)
  await page.locator('#contrasena').fill(usuario.contrasena)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(page).toHaveURL('/')
}

test.describe('Fase 2.3 y 2.4: Reserva de sillas, concurrencia real y pasarela de pagos (Tarjeta y PSE)', () => {
  test('selección de 1 a 5 sillas, bloqueo de 6.ª silla, PUT sin reiniciar expiraEn y DELETE liberando sillasLibres', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const usuario = await crearUsuarioClienteApi(request, 'sillas')
    const fecha = fechaColombiaMasDias(26)
    const viaje = await programarViajeAisladoApi(request, { fecha, hora: '08:30', capacidad: 16 })

    await iniciarSesionEnUi(page, usuario)
    await page.goto(`/compra/${viaje.viajeId}`)
    await expect(page.getByRole('heading', { name: '1. Sillas' })).toBeVisible()

    // 1. Primera silla -> POST /reservas (capturamos expiraEn original)
    const promPost = page.waitForResponse(
      (res) => res.url().endsWith('/api/reservas') && res.request().method() === 'POST',
    )
    await page.getByRole('button', { name: 'Silla 1, libre' }).click()
    const resPost = await promPost
    expect(resPost.status()).toBe(201)
    const reservaInicial = (await resPost.json()) as { id: string; expiraEn: string; sillas: number[] }
    expect(reservaInicial.sillas).toEqual([1])

    // Esperar >1.1s para demostrar que PUT /reservas/:id NO reinicia expiraEn
    await page.waitForTimeout(1200)

    // 2. Seleccionar sillas 2, 3, 4 y 5 mediante PUT /reservas/:id
    let ultimoExpiraEn = ''
    for (const numSilla of [2, 3, 4, 5]) {
      const promPut = page.waitForResponse(
        (res) =>
          res.url().includes(`/api/reservas/${reservaInicial.id}`) && res.request().method() === 'PUT',
      )
      await page.getByRole('button', { name: `Silla ${numSilla}, libre` }).click()
      const resPut = await promPut
      expect(resPut.status()).toBe(200)
      const actualizada = (await resPut.json()) as { expiraEn: string; sillas: number[] }
      ultimoExpiraEn = actualizada.expiraEn
    }
    expect(ultimoExpiraEn).toBe(reservaInicial.expiraEn)

    // 3. Intentar elegir la 6.ª silla -> bloqueado con aviso "Máximo 5 pasajeros por compra."
    await page.getByRole('button', { name: 'Silla 6, libre' }).click()
    await expect(page.getByText('Máximo 5 pasajeros por compra.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Silla 6, libre' })).toBeVisible()

    // Verificar en API que sillasLibres bajó de 16 a 11 mientras están reservadas
    const resViajeReservado = await request.get(`${API_BASE}/viajes/${viaje.viajeId}`)
    expect(((await resViajeReservado.json()) as { sillasLibres: number }).sillasLibres).toBe(11)

    // 4. Abandonar la compra pulsando "← Volver a resultados" -> DELETE /reservas/:id y sillasLibres vuelve a 16
    const promDelete = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/reservas/${reservaInicial.id}`) && res.request().method() === 'DELETE',
    )
    await page.getByRole('button', { name: /Volver a resultados/i }).click()
    const resDelete = await promDelete
    expect(resDelete.status()).toBe(204)

    await expect(page).toHaveURL(new RegExp(`/viajes\\?.*fecha=${fecha}`))
    const tarjeta = page.locator('article').filter({ hasText: `Bus N.º ${viaje.busNumero}` })
    await expect(tarjeta).toContainText('16 sillas libres')

    const resMapaFinal = await request.get(`${API_BASE}/viajes/${viaje.viajeId}/sillas`)
    expect(((await resMapaFinal.json()) as { ocupadas: number[] }).ocupadas).toEqual([])
    salud.verificarSinErrores()
  })

  test('concurrencia real con DOS contextos independientes: Usuario A aparta silla y Usuario B recibe 409 SILLA_OCUPADA actualizando el mapa', async ({
    browser,
    request,
  }) => {
    const usuarioA = await crearUsuarioClienteApi(request, 'concA')
    const usuarioB = await crearUsuarioClienteApi(request, 'concB')
    const fecha = fechaColombiaMasDias(27)
    const viaje = await programarViajeAisladoApi(request, { fecha, hora: '09:00', capacidad: 12 })

    const contextoA = await browser.newContext()
    const contextoB = await browser.newContext()
    const pageA = await contextoA.newPage()
    const pageB = await contextoB.newPage()
    const saludA = vigilarSaludNavegador(pageA)
    const saludB = vigilarSaludNavegador(pageB)

    await iniciarSesionEnUi(pageA, usuarioA)
    await iniciarSesionEnUi(pageB, usuarioB)

    // Ambos abren el mapa del mismo viaje cuando todas las sillas aparecen libres
    await Promise.all([
      pageA.goto(`/compra/${viaje.viajeId}`),
      pageB.goto(`/compra/${viaje.viajeId}`),
    ])
    await expect(pageA.getByRole('button', { name: 'Silla 1, libre' })).toBeVisible()
    await expect(pageB.getByRole('button', { name: 'Silla 1, libre' })).toBeVisible()

    // Usuario A aparta la silla 1 primero
    const reservaAProm = pageA.waitForResponse(
      (res) => res.url().endsWith('/api/reservas') && res.status() === 201,
    )
    await pageA.getByRole('button', { name: 'Silla 1, libre' }).click()
    await reservaAProm
    await expect(pageA.getByRole('button', { name: 'Silla 1, elegida por ti' })).toBeVisible()

    // Usuario B intenta apartar la misma silla 1 -> recibe 409 SILLA_OCUPADA
    const conflictoBProm = pageB.waitForResponse(
      (res) => res.url().endsWith('/api/reservas') && res.status() === 409,
    )
    await pageB.getByRole('button', { name: 'Silla 1, libre' }).click()
    const res409 = await conflictoBProm
    const body409 = (await res409.json()) as { codigo: string; detalles: { sillas: number[] } }
    expect(body409.codigo).toBe('SILLA_OCUPADA')
    expect(body409.detalles.sillas).toEqual([1])

    // Usuario B ve el aviso de conflicto, la silla 1 queda deshabilitada/perdida y puede elegir la silla 2 sin romper la pantalla
    await expect(pageB.getByText('La silla 1 ya la tomó otra persona.')).toBeVisible()
    await expect(pageB.getByText('Actualizamos el mapa. Elige otra silla libre.')).toBeVisible()
    await expect(pageB.getByRole('button', { name: /Silla 1, (la acaba de tomar otra persona|ocupada)/ })).toBeDisabled()

    await pageB.getByRole('button', { name: 'Silla 2, libre' }).click()
    await expect(pageB.getByRole('button', { name: 'Silla 2, elegida por ti' })).toBeVisible()

    saludA.verificarSinErrores()
    saludB.verificarSinErrores()
    await contextoA.close()
    await contextoB.close()
  })

  test('pago con tarjeta terminada en 0000 es rechazado manteniendo reserva activa; reintento con tarjeta válida aprueba, emite TR-XXXXXX + QR y descuenta sillasLibres', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const usuario = await crearUsuarioClienteApi(request, 'tarjeta')
    const fecha = fechaColombiaMasDias(28)
    const viaje = await programarViajeAisladoApi(request, { fecha, hora: '11:30', capacidad: 20 })

    await iniciarSesionEnUi(page, usuario)
    await page.goto(`/compra/${viaje.viajeId}`)

    // Elegir 2 sillas y diligenciar pasajeros
    await page.getByRole('button', { name: 'Silla 3, libre' }).click()
    await expect(page.getByRole('button', { name: 'Silla 3, elegida por ti' })).toBeVisible()
    await page.getByRole('button', { name: 'Silla 4, libre' }).click()
    await expect(page.getByRole('button', { name: 'Silla 4, elegida por ti' })).toBeVisible()

    await page.locator('#pasajero-3-nombre').fill('Carlos Pasajero Uno')
    await page.locator('#pasajero-3-documento').fill('1091112233')
    await page.locator('#pasajero-4-nombre').fill('Elena Pasajera Dos')
    await page.locator('#pasajero-4-documento').fill('1094445566')

    await page.getByRole('button', { name: 'Ir a pagar' }).click()
    await expect(page).toHaveURL(`/compra/${viaje.viajeId}/pago`)

    // 1. Tarjeta terminada en 0000 -> pago rechazado
    await page.locator('#tarjeta-numero').fill('4532 0151 1283 0000')
    await page.locator('#tarjeta-nombre').fill('CARLOS PASAJERO')
    await page.locator('#tarjeta-vence').fill('1229')
    await page.locator('#tarjeta-cvv').fill('321')

    const promRechazo = page.waitForResponse(
      (res) => res.url().endsWith('/api/pagos') && res.status() === 201,
    )
    await page.getByRole('button', { name: /^Pagar / }).click()
    const resRechazo = await promRechazo
    expect(((await resRechazo.json()) as { estado: string }).estado).toBe('rechazado')

    await expect(page.getByRole('heading', { name: 'Tu banco no aprobó el pago' })).toBeVisible()
    await expect(page.getByRole('alert').getByText(/Tus sillas siguen apartadas/i)).toBeVisible()

    // 2. Reintentar con tarjeta válida -> aprobado
    await page.getByRole('button', { name: 'Intentar otra vez' }).click()
    await page.locator('#tarjeta-numero').fill('4532 0151 1283 1234')
    await page.getByRole('button', { name: /^Pagar / }).click()

    await expect(page).toHaveURL(/\/compra\/confirmacion\/TR-\d{6}$/)
    const compraCodigo = page.url().split('/').pop()!
    expect(compraCodigo).toMatch(/^TR-\d{6}$/)

    await expect(page.getByText(compraCodigo)).toBeVisible()
    await expect(page.getByText('TIQUETE 1 DE 2')).toBeVisible()
    await expect(page.getByText('TIQUETE 2 DE 2')).toBeVisible()
    await expect(page.getByRole('img', { name: new RegExp(`Código del tiquete KAMINO\\|${compraCodigo}`) })).toHaveCount(2)

    // Verificar decremento exacto de sillasLibres (20 -> 18)
    const resViaje = await request.get(`${API_BASE}/viajes/${viaje.viajeId}`)
    expect(((await resViaje.json()) as { sillasLibres: number }).sillasLibres).toBe(18)
    salud.verificarSinErrores()
  })

  test('pago por PSE muestra estado pendiente ("Esperando a tu banco") y resuelve automáticamente a aprobado emitiendo tiquetes', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const usuario = await crearUsuarioClienteApi(request, 'pse')
    const fecha = fechaColombiaMasDias(29)
    const viaje = await programarViajeAisladoApi(request, { fecha, hora: '15:00', capacidad: 16 })

    await iniciarSesionEnUi(page, usuario)
    await page.goto(`/compra/${viaje.viajeId}`)

    await page.getByRole('button', { name: 'Silla 1, libre' }).click()
    await expect(page.getByRole('button', { name: 'Silla 1, elegida por ti' })).toBeVisible()
    await page.locator('#pasajero-1-nombre').fill('Mariana Viajera PSE')
    await page.locator('#pasajero-1-documento').fill('1095556677')
    await page.getByRole('button', { name: 'Ir a pagar' }).click()

    await page.getByRole('radio', { name: /PSE/i }).click()
    const selectorBanco = page.locator('#pse-banco')
    if (await selectorBanco.isVisible()) {
      await selectorBanco.selectOption('Bancolombia')
    }
    await page.getByRole('button', { name: /^Pagar / }).click()

    // Primero pasa por estado pendiente ("Esperando a tu banco")
    await expect(page.getByRole('heading', { name: 'Esperando a tu banco' })).toBeVisible()

    // Tras ~4s el polling de GET /pagos/:id resuelve a aprobado y navega a confirmación
    await expect(page).toHaveURL(/\/compra\/confirmacion\/TR-\d{6}$/, { timeout: 15_000 })
    await expect(page.getByText('TIQUETE 1 DE 1')).toBeVisible()
    await expect(page.getByRole('img', { name: /Código del tiquete KAMINO\|TR-/ })).toBeVisible()
    salud.verificarSinErrores()
  })
})
