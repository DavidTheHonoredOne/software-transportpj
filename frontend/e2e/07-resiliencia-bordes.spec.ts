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

test.describe('Fase 4: Resiliencia UI, valores frontera, doble clic y recuperación ante fallos', () => {
  test('entradas extremas en UI (35 dígitos en documento/tarjeta, textos largos y espacios) muestran validación clara sin 500 ni pageerror', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const usuario = await crearUsuarioClienteApi(request, 'bordes')
    const fecha = fechaColombiaMasDias(31)
    const viaje = await programarViajeAisladoApi(request, { fecha, hora: '08:00', capacidad: 16 })

    await iniciarSesionEnUi(page, usuario)
    await page.goto(`/compra/${viaje.viajeId}`)

    await page.getByRole('button', { name: 'Silla 1, libre' }).click()
    await expect(page.getByRole('button', { name: 'Silla 1, elegida por ti' })).toBeVisible()

    // 1. Solo espacios y 35 dígitos en documento -> validación clara, no navega a /pago
    await page.locator('#pasajero-1-nombre').fill('     ')
    await page.locator('#pasajero-1-documento').fill('9'.repeat(35))
    await page.getByRole('button', { name: 'Ir a pagar' }).click()

    await expect(page).toHaveURL(`/compra/${viaje.viajeId}`)
    await expect(page.getByText('Escribe el nombre completo.')).toBeVisible()
    await expect(page.getByText('Entre 5 y 15 letras o números, sin puntos.')).toBeVisible()

    // 2. Nombre excesivamente largo (220 chars) -> validación de longitud máxima
    await page.locator('#pasajero-1-nombre').fill('N'.repeat(220))
    await page.locator('#pasajero-1-documento').fill('1098112233')
    await page.getByRole('button', { name: 'Ir a pagar' }).click()
    await expect(page.getByText('Máximo 150 caracteres.')).toBeVisible()

    // 3. Corregir pasajero y probar 35 dígitos en tarjeta (se recorta a máximo 19 dígitos sin romper)
    await page.locator('#pasajero-1-nombre').fill('Lucia Resiliencia')
    await page.getByRole('button', { name: 'Ir a pagar' }).click()
    await expect(page).toHaveURL(`/compra/${viaje.viajeId}/pago`)

    await page.locator('#tarjeta-numero').fill('4'.repeat(35))
    const numeroNormalizado = (await page.locator('#tarjeta-numero').inputValue()).replace(/\D/g, '')
    expect(numeroNormalizado.length).toBe(19)

    await page.locator('#tarjeta-nombre').fill('   ')
    await page.locator('#tarjeta-vence').fill('1229')
    await page.locator('#tarjeta-cvv').fill('123')
    await page.getByRole('button', { name: /^Pagar / }).click()
    await expect(page.getByText('Escribe el nombre como aparece en la tarjeta.')).toBeVisible()

    // Liberar reserva limpiamente volviendo a sillas y abandonando
    await page.getByRole('link', { name: /Volver a pasajeros/i }).click()
    await expect(page).toHaveURL(`/compra/${viaje.viajeId}`)
    await page.getByRole('button', { name: /Volver a resultados/i }).click()
    await expect(page).toHaveURL(/\/viajes\?/)
    salud.verificarSinErrores()
  })

  test('doble clic rápido en botón de pago y cancelación ejecuta exactamente un envío por acción sin estados rotos', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const usuario = await crearUsuarioClienteApi(request, 'doble')
    const fecha = fechaColombiaMasDias(32)
    const viaje = await programarViajeAisladoApi(request, { fecha, hora: '10:30', capacidad: 16 })

    await iniciarSesionEnUi(page, usuario)
    await page.goto(`/compra/${viaje.viajeId}`)
    await page.getByRole('button', { name: 'Silla 2, libre' }).click()
    await expect(page.getByRole('button', { name: 'Silla 2, elegida por ti' })).toBeVisible()
    await page.locator('#pasajero-2-nombre').fill('Pedro Dobleclic')
    await page.locator('#pasajero-2-documento').fill('1097001122')
    await page.getByRole('button', { name: 'Ir a pagar' }).click()
    await expect(page).toHaveURL(`/compra/${viaje.viajeId}/pago`)

    await page.locator('#tarjeta-numero').fill('4532 0151 1283 1234')
    await page.locator('#tarjeta-nombre').fill('PEDRO DOBLECLIC')
    await page.locator('#tarjeta-vence').fill('1229')
    await page.locator('#tarjeta-cvv').fill('321')

    let conteoPagos = 0
    await page.route('**/api/pagos', async (route) => {
      if (route.request().method() === 'POST') {
        conteoPagos++
        await new Promise((r) => setTimeout(r, 400))
      }
      await route.continue()
    })

    const botonPagar = page.getByRole('button', { name: /^Pagar / })
    await botonPagar.dblclick()
    await expect(page).toHaveURL(/\/compra\/confirmacion\/TR-\d{6}$/)
    expect(conteoPagos).toBe(1)

    const compraId = page.url().split('/').pop()!
    await page.unroute('**/api/pagos')

    // Probar doble clic rápido en "Sí, cancelar"
    await page.goto(`/mis-tiquetes/${compraId}`)
    await page.getByRole('button', { name: 'Cancelar tiquete' }).click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toContainText('90 %')

    let conteoCancelaciones = 0
    await page.route(`**/api/compras/${compraId}/cancelar`, async (route) => {
      conteoCancelaciones++
      await new Promise((r) => setTimeout(r, 400))
      await route.continue()
    })

    await dialogo.getByRole('button', { name: 'Sí, cancelar' }).dblclick()
    await expect(page.getByText('Cancelamos tu compra')).toBeVisible()
    expect(conteoCancelaciones).toBe(1)

    await page.unroute(`**/api/compras/${compraId}/cancelar`)
    salud.verificarSinErrores()
  })

  test('caída simulada del backend (HTTP 500 y corte de red) muestra aviso entendible sin pantalla en blanco y se recupera al restaurar', async ({
    page,
    request,
  }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    const usuario = await crearUsuarioClienteApi(request, 'caida')
    await iniciarSesionEnUi(page, usuario)

    // 1. Simular HTTP 500 en GET /api/compras -> aviso entendible con botón "Intentar de nuevo"
    await page.route('**/api/compras?*', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          codigo: 'ERROR_INTERNO',
          mensaje: 'Ocurrió un error inesperado en el servidor.',
          detalles: {},
        }),
      }),
    )

    await page.goto('/mis-tiquetes')
    await expect(page.getByText('No pudimos cargar tus compras')).toBeVisible()
    await expect(page.getByText('Ocurrió un error inesperado en el servidor.')).toBeVisible()

    // Restaurar red y pulsar "Intentar de nuevo" -> recuperación limpia
    await page.unroute('**/api/compras?*')
    await page.getByRole('button', { name: 'Intentar de nuevo' }).click()
    await expect(page.getByRole('heading', { name: 'No tienes viajes próximos' })).toBeVisible()

    // 2. Simular corte total de red (route.abort) en búsqueda de viajes -> aviso claro de conexión
    const fecha = fechaColombiaMasDias(33)
    await page.route('**/api/viajes?*', (route) => route.abort('failed'))
    await page.goto(`/viajes?origen=Pamplona&destino=C%C3%BAcuta&fecha=${fecha}`)
    await expect(page.getByText('No pudimos cargar los viajes')).toBeVisible()
    await expect(page.getByText(/No pudimos conectar con el servidor/i)).toBeVisible()

    // Restaurar red y recargar -> muestra contenido normalmente
    await page.unroute('**/api/viajes?*')
    await page.reload()
    await expect(page.getByText('No pudimos cargar los viajes')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /Pamplona.*Cúcuta/ })).toBeVisible()

    expect(pageErrors).toEqual([])
  })

  test('recarga (F5) y navegación Atrás en mitad del flujo de sillas y pago recuperan el estado sin bucles ni pageerror', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const usuario = await crearUsuarioClienteApi(request, 'recarga')
    const fecha = fechaColombiaMasDias(34)
    const viaje = await programarViajeAisladoApi(request, { fecha, hora: '13:15', capacidad: 16 })

    await iniciarSesionEnUi(page, usuario)
    await page.goto(`/compra/${viaje.viajeId}`)

    await page.getByRole('button', { name: 'Silla 5, libre' }).click()
    await expect(page.getByRole('button', { name: 'Silla 5, elegida por ti' })).toBeVisible()
    await page.locator('#pasajero-5-nombre').fill('Sofia Recarga')
    await page.locator('#pasajero-5-documento').fill('1095551234')

    // Avanzar a /pago y hacer F5 -> la reserva y los pasajeros sobreviven en sessionStorage
    await page.getByRole('button', { name: 'Ir a pagar' }).click()
    await expect(page).toHaveURL(`/compra/${viaje.viajeId}/pago`)
    await expect(page.getByRole('heading', { name: '3. ¿Cómo quieres pagar?' })).toBeVisible()

    await page.reload()
    await expect(page).toHaveURL(`/compra/${viaje.viajeId}/pago`)
    await expect(page.getByRole('heading', { name: '3. ¿Cómo quieres pagar?' })).toBeVisible()
    await expect(page.getByText('Sofia Recarga')).toBeVisible()

    // Presionar Atrás del navegador -> vuelve a sillas con silla 5 aún elegida y datos conservados
    await page.goBack()
    await expect(page).toHaveURL(`/compra/${viaje.viajeId}`)
    await expect(page.getByRole('button', { name: 'Silla 5, elegida por ti' })).toBeVisible()
    await expect(page.locator('#pasajero-5-nombre')).toHaveValue('Sofia Recarga')

    // F5 sobre selección de sillas -> confirma reserva activa en backend sin marcarla vencida
    await page.reload()
    await expect(page).toHaveURL(`/compra/${viaje.viajeId}`)
    await expect(page.getByRole('button', { name: 'Silla 5, elegida por ti' })).toBeVisible()

    // Abandonar limpiamente y verificar que la silla 5 quedó libre
    await page.getByRole('button', { name: /Volver a resultados/i }).click()
    await expect(page).toHaveURL(/\/viajes\?/)
    const resMapa = await request.get(`${API_BASE}/viajes/${viaje.viajeId}/sillas`)
    expect(((await resMapa.json()) as { ocupadas: number[] }).ocupadas).toEqual([])
    salud.verificarSinErrores()
  })
})
