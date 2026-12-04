import { expect, test } from '@playwright/test'
import {
  API_BASE,
  crearUsuarioClienteApi,
  fechaColombiaMasDias,
  programarViajeAisladoApi,
  vigilarSaludNavegador,
} from './helpers/qa'

test.describe('Fase 2.2: Búsqueda y consulta de viajes, agotados, fechas vacías y zona horaria Colombia', () => {
  test('buscador principal, rutas frecuentes, franja de días y filtro por horario funcionan correctamente', async ({
    page,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const manana = fechaColombiaMasDias(1)

    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Rutas frecuentes' })).toBeVisible()

    // Intercambiar origen/destino y volver a intercambiar
    await page.locator('#origen').selectOption('Pamplona')
    await page.locator('#destino').selectOption('Cúcuta')
    await page.getByRole('button', { name: 'Intercambiar origen y destino' }).click()
    await expect(page.locator('#origen')).toHaveValue('Cúcuta')
    await expect(page.locator('#destino')).toHaveValue('Pamplona')
    await page.getByRole('button', { name: 'Intercambiar origen y destino' }).click()

    await page.locator('#fecha').fill(manana)
    await page.getByRole('button', { name: 'Buscar viajes' }).click()

    await expect(page).toHaveURL(new RegExp(`/viajes\\?.*fecha=${manana}`))
    await expect(page.locator('article').first()).toBeVisible()

    // Franja de días permite cambiar al día siguiente
    const pasadoManana = fechaColombiaMasDias(2)
    const diaNumero = Number(pasadoManana.slice(8, 10))
    await page
      .getByRole('group', { name: 'Elegir día' })
      .getByRole('button', { name: new RegExp(`\\b${diaNumero} de `, 'i') })
      .first()
      .click()
    await expect(page).toHaveURL(new RegExp(`fecha=${pasadoManana}`))

    // Desmarcar todas las franjas horarias muestra estado SinCoincidencias y permite restablecer filtros
    await page.getByLabel(/Madrugada/i).uncheck()
    await page.getByLabel(/Mañana/i).uncheck()
    await page.getByLabel(/Tarde/i).uncheck()
    await page.getByLabel(/Noche/i).uncheck()
    await expect(page.getByRole('button', { name: /Quitar filtros/i })).toBeVisible()
    await page.getByRole('button', { name: /Quitar filtros/i }).click()
    await expect(page.locator('article').first()).toBeVisible()
    salud.verificarSinErrores()
  })

  test('viaje agotado (sillasLibres=0) muestra botón Agotado deshabilitado y responde al filtro Ocultar agotados', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const fecha = fechaColombiaMasDias(35)
    // Bus de capacidad 1 silla para dejar el viaje agotado de forma limpia por API real
    const viaje = await programarViajeAisladoApi(request, { fecha, hora: '14:00', capacidad: 1 })
    const comprador = await crearUsuarioClienteApi(request, 'agota')

    const resReserva = await request.post(`${API_BASE}/reservas`, {
      headers: { Authorization: `Bearer ${comprador.token}` },
      data: { viajeId: viaje.viajeId, sillas: [1] },
    })
    expect(resReserva.status()).toBe(201)
    const reserva = (await resReserva.json()) as { id: string }

    const resPago = await request.post(`${API_BASE}/pagos`, {
      headers: { Authorization: `Bearer ${comprador.token}` },
      data: {
        reservaId: reserva.id,
        pasajeros: [{ silla: 1, nombre: 'Viajero Único', documento: '1098765432' }],
        metodo: 'tarjeta',
        tarjeta: {
          numero: '4532015112830366',
          nombre: 'VIAJERO UNICO',
          vence: '12/29',
          cvv: '123',
          cuotas: 1,
        },
      },
    })
    expect(resPago.status()).toBe(201)

    await page.goto(
      `/viajes?origen=${encodeURIComponent(viaje.origen)}&destino=${encodeURIComponent(viaje.destino)}&fecha=${fecha}`,
    )

    const tarjetaAgotada = page.locator('article').filter({ hasText: `Bus N.º ${viaje.busNumero}` })
    await expect(tarjetaAgotada).toBeVisible()
    await expect(tarjetaAgotada.getByRole('button', { name: 'Agotado' })).toBeDisabled()

    await page.getByLabel(/agotados/i).check()
    await expect(tarjetaAgotada).toHaveCount(0)
    salud.verificarSinErrores()
  })

  test('fecha sin viajes sugiere automáticamente el próximo día disponible y permite navegar a él', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    // Usamos un rango lejano (>45 días) fuera de los 14 días sembrados por DataSeeder
    const fechaSinViajes = fechaColombiaMasDias(50)
    const fechaConViaje = fechaColombiaMasDias(52)

    // Creamos una ruta dedicada activa temporalmente o usamos Bucaramanga -> Cúcuta en fecha lejana
    const viajeSugerido = await programarViajeAisladoApi(request, {
      origen: 'Bucaramanga',
      destino: 'Cúcuta',
      fecha: fechaConViaje,
      hora: '10:30',
    })

    await page.goto(
      `/viajes?origen=${encodeURIComponent(viajeSugerido.origen)}&destino=${encodeURIComponent(viajeSugerido.destino)}&fecha=${fechaSinViajes}`,
    )

    await expect(page.getByRole('heading', { name: 'No hay viajes ese día' })).toBeVisible()
    const botonSugerencia = page.getByRole('button', { name: /^Ver el /i })
    await expect(botonSugerencia).toBeVisible()
    await botonSugerencia.click()

    await expect(page).toHaveURL(new RegExp(`fecha=${fechaConViaje}`))
    await expect(page.locator('article').filter({ hasText: `Bus N.º ${viajeSugerido.busNumero}` })).toBeVisible()
    salud.verificarSinErrores()
  })

  test('consistencia de horarios en zona horaria Colombia (-05:00) sin desplazamiento de día aunque el navegador esté en UTC', async ({
    browser,
    request,
  }) => {
    // 21:30 en Colombia (-05:00) equivale a las 02:30 del día siguiente en UTC.
    // Verificamos que incluso con navegador en UTC se muestre 9:30 p. m. del mismo día colombiano.
    const fecha = fechaColombiaMasDias(38)
    const viajeNocturno = await programarViajeAisladoApi(request, {
      fecha,
      hora: '21:30',
    })

    const contextoUtc = await browser.newContext({
      locale: 'es-CO',
      timezoneId: 'UTC',
    })
    const page = await contextoUtc.newPage()
    const salud = vigilarSaludNavegador(page)

    await page.goto(
      `/viajes?origen=${encodeURIComponent(viajeNocturno.origen)}&destino=${encodeURIComponent(viajeNocturno.destino)}&fecha=${fecha}`,
    )

    const tarjeta = page.locator('article').filter({ hasText: `Bus N.º ${viajeNocturno.busNumero}` })
    await expect(tarjeta).toBeVisible()
    await expect(tarjeta).toContainText('9:30 p. m.')

    salud.verificarSinErrores()
    await contextoUtc.close()
  })
})
