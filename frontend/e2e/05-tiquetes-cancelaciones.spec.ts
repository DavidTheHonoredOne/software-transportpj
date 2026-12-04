import { expect, test, type APIRequestContext } from '@playwright/test'
import {
  API_BASE,
  crearUsuarioClienteApi,
  fechaColombiaMasDias,
  instanteColombiaMasMinutos,
  programarViajeAisladoApi,
  vigilarSaludNavegador,
  type UsuarioPrueba,
} from './helpers/qa'

async function comprarTiquetePorApi(
  request: APIRequestContext,
  usuario: UsuarioPrueba,
  viajeId: string,
  silla = 1,
): Promise<string> {
  const resReserva = await request.post(`${API_BASE}/reservas`, {
    headers: { Authorization: `Bearer ${usuario.token}` },
    data: { viajeId, sillas: [silla] },
  })
  expect(resReserva.status()).toBe(201)
  const reserva = (await resReserva.json()) as { id: string }

  const resPago = await request.post(`${API_BASE}/pagos`, {
    headers: { Authorization: `Bearer ${usuario.token}` },
    data: {
      reservaId: reserva.id,
      pasajeros: [{ silla, nombre: `${usuario.nombres} ${usuario.apellidos}`, documento: usuario.documento }],
      metodo: 'tarjeta',
      tarjeta: {
        numero: '4532015112839876',
        nombre: 'USUARIO QA',
        vence: '12/29',
        cvv: '456',
        cuotas: 1,
      },
    },
  })
  expect(resPago.status()).toBe(201)
  const pago = (await resPago.json()) as { compraId: string }
  return pago.compraId
}

test.describe('Fase 2.5: Mis tiquetes y cancelaciones con tramos de reembolso (90 %, 50 % y 0 %)', () => {
  test('pestañas Próximos/Pasados/Cancelados y cancelación >24h (90 %) devuelve monto exacto, pasa a Cancelados y libera silla', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const usuario = await crearUsuarioClienteApi(request, 'canc90')
    const fecha = fechaColombiaMasDias(5) // > 24 h (120 h aprox.) -> 90 % de $35.000 = $31.500
    const viaje = await programarViajeAisladoApi(request, { fecha, hora: '14:00', capacidad: 12 })
    const compraId = await comprarTiquetePorApi(request, usuario, viaje.viajeId, 2)

    // Verificar que sillasLibres bajó a 11 tras la compra
    const antesRes = await request.get(`${API_BASE}/viajes/${viaje.viajeId}`)
    expect(((await antesRes.json()) as { sillasLibres: number }).sillasLibres).toBe(11)

    await page.goto('/ingresar')
    await page.locator('#correo').fill(usuario.correo)
    await page.locator('#contrasena').fill(usuario.contrasena)
    await page.getByRole('button', { name: 'Ingresar' }).click()
    await expect(page).toHaveURL('/')

    await page.getByRole('link', { name: 'Mis tiquetes' }).click()
    await expect(page).toHaveURL('/mis-tiquetes')

    // Pestañas Próximos, Pasados y Cancelados operativas
    await expect(page.getByRole('tab', { name: 'Próximos' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('link', { name: `Ver detalle de la compra ${compraId}` })).toBeVisible()

    await page.getByRole('tab', { name: 'Pasados' }).click()
    await expect(page).toHaveURL('/mis-tiquetes?filtro=pasados')
    await expect(page.getByRole('heading', { name: 'Aún no has viajado con nosotros' })).toBeVisible()

    await page.getByRole('tab', { name: 'Cancelados' }).click()
    await expect(page).toHaveURL('/mis-tiquetes?filtro=cancelados')
    await expect(page.getByRole('heading', { name: 'No tienes compras canceladas' })).toBeVisible()

    await page.getByRole('tab', { name: 'Próximos' }).click()
    await page.getByRole('link', { name: `Ver detalle de la compra ${compraId}` }).click()
    await expect(page).toHaveURL(`/mis-tiquetes/${compraId}`)

    // Abrir modal de cotización y confirmar cancelación con 90 % ($ 31.500)
    await page.getByRole('button', { name: 'Cancelar tiquete' }).click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toBeVisible()
    await expect(dialogo).toContainText('90 %')
    await expect(dialogo).toContainText('31.500')

    await dialogo.getByRole('button', { name: 'Sí, cancelar' }).click()
    await expect(page.getByText('Cancelamos tu compra')).toBeVisible()
    await expect(page.getByText(/Te devolvemos.*31\.500/)).toBeVisible()
    await expect(page.getByText('Cancelado', { exact: true })).toBeVisible()

    // Verificar en Mis tiquetes -> pestaña Cancelados
    await page.getByRole('link', { name: 'Mis tiquetes' }).first().click()
    await page.getByRole('tab', { name: 'Cancelados' }).click()
    const tarjetaCancelada = page.locator('article').filter({ has: page.getByRole('link', { name: `Ver detalle de la compra ${compraId}` }) })
    await expect(tarjetaCancelada).toBeVisible()
    await expect(tarjetaCancelada).toContainText('90 %')
    await expect(tarjetaCancelada).toContainText('31.500')

    // Verificar que la silla 2 quedó libre y sillasLibres subió nuevamente a 12
    const despuesRes = await request.get(`${API_BASE}/viajes/${viaje.viajeId}`)
    expect(((await despuesRes.json()) as { sillasLibres: number }).sillasLibres).toBe(12)
    const mapaRes = await request.get(`${API_BASE}/viajes/${viaje.viajeId}/sillas`)
    expect(((await mapaRes.json()) as { ocupadas: number[] }).ocupadas).toEqual([])
    salud.verificarSinErrores()
  })

  test('cotización y cancelación en tramos 2h-24h (50 %) y <2h (0 %) aplican porcentajes exactos y liberan sillas', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const usuario = await crearUsuarioClienteApi(request, 'cancTramos')

    // 1. Viaje a +6 horas (360 min -> entre 2h y 24h -> 50 % de $35.000 = $17.500)
    const en6Horas = instanteColombiaMasMinutos(360)
    const viaje50 = await programarViajeAisladoApi(request, {
      fecha: en6Horas.fecha,
      hora: en6Horas.hora,
      capacidad: 8,
    })
    const compra50Id = await comprarTiquetePorApi(request, usuario, viaje50.viajeId, 1)

    // 2. Viaje a +55 minutos (< 2h -> 0 % de $35.000 = $0)
    const en55Min = instanteColombiaMasMinutos(55)
    const viaje0 = await programarViajeAisladoApi(request, {
      fecha: en55Min.fecha,
      hora: en55Min.hora,
      capacidad: 8,
    })
    const compra0Id = await comprarTiquetePorApi(request, usuario, viaje0.viajeId, 1)

    await page.goto('/ingresar')
    await page.locator('#correo').fill(usuario.correo)
    await page.locator('#contrasena').fill(usuario.contrasena)
    await page.getByRole('button', { name: 'Ingresar' }).click()
    await expect(page).toHaveURL('/')

    // Cancelar compra de 50 %
    await page.goto(`/mis-tiquetes/${compra50Id}`)
    await page.getByRole('button', { name: 'Cancelar tiquete' }).click()
    const modal50 = page.getByRole('dialog')
    await expect(modal50).toContainText('50 %')
    await expect(modal50).toContainText('17.500')
    await modal50.getByRole('button', { name: 'Sí, cancelar' }).click()
    await expect(page.getByText('Cancelamos tu compra')).toBeVisible()
    await expect(page.getByText(/Te devolvemos.*17\.500/)).toBeVisible()

    // Cancelar compra de 0 % (<2h)
    await page.goto(`/mis-tiquetes/${compra0Id}`)
    await page.getByRole('button', { name: 'Cancelar tiquete' }).click()
    const modal0 = page.getByRole('dialog')
    await expect(modal0).toContainText('Faltan menos de 2 horas: la cancelación no tiene reembolso.')
    await modal0.getByRole('button', { name: 'Sí, cancelar' }).click()
    await expect(page.getByText('La cancelación no tuvo reembolso.')).toBeVisible()

    // Verificar en pestaña Cancelados ambos estados y sillas liberadas (8 libres en cada viaje)
    await page.goto('/mis-tiquetes?filtro=cancelados')
    await expect(page.getByText(/Reembolso:.*17\.500 \(50 %\)/)).toBeVisible()
    await expect(page.getByText('Sin reembolso')).toBeVisible()

    const v50After = await request.get(`${API_BASE}/viajes/${viaje50.viajeId}`)
    const v0After = await request.get(`${API_BASE}/viajes/${viaje0.viajeId}`)
    expect(((await v50After.json()) as { sillasLibres: number }).sillasLibres).toBe(8)
    expect(((await v0After.json()) as { sillasLibres: number }).sillasLibres).toBe(8)
    salud.verificarSinErrores()
  })
})
