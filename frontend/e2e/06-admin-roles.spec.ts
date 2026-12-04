import { expect, test, type Page } from '@playwright/test'
import {
  API_BASE,
  fechaColombiaMasDias,
  generarPlacaUnica,
  generarTag,
  obtenerTokenAdmin,
  vigilarSaludNavegador,
} from './helpers/qa'

async function ingresarComoAdmin(page: Page) {
  await page.goto('/ingresar')
  await page.locator('#correo').fill('admin@kamino.test')
  await page.locator('#contrasena').fill('Admin1234')
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(page).toHaveURL('/admin/rutas')
}

test.describe('Fase 2.6: Administración, control de roles (403) y validaciones de negocio (409)', () => {
  test('usuario cliente que intenta acceder a /admin, /admin/rutas, /admin/viajes o /admin/flota ve pantalla 403', async ({
    page,
  }) => {
    const salud = vigilarSaludNavegador(page)

    await page.goto('/ingresar')
    await page.locator('#correo').fill('cliente@kamino.test')
    await page.locator('#contrasena').fill('Cliente123')
    await page.getByRole('button', { name: 'Ingresar' }).click()
    await expect(page).toHaveURL('/')

    for (const rutaProtegida of ['/admin', '/admin/rutas', '/admin/viajes', '/admin/flota']) {
      await page.goto(rutaProtegida)
      await expect(page.getByText('ERROR 403')).toBeVisible()
      await expect(
        page.getByRole('heading', { name: 'Esta parada es solo para administradores' }),
      ).toBeVisible()
    }
    salud.verificarSinErrores()
  })

  test('admin en /admin/rutas: listar, crear ruta, provocar 409 RUTA_DUPLICADA, editar y activar/desactivar', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const tag = generarTag()
    const origen = `VillaQA${tag.slice(-4)}`
    const destino = `PuertoQA${tag.slice(-4)}`
    let rutaCreadaId: string | null = null

    try {
      await ingresarComoAdmin(page)
      await expect(page.getByRole('table')).toBeVisible()

      // 1. Crear ruta nueva
      const promCrear = page.waitForResponse(
        (res) => res.url().endsWith('/api/admin/rutas') && res.request().method() === 'POST',
      )
      await page.locator('#ruta-origen').fill(origen)
      await page.locator('#ruta-destino').fill(destino)
      await page.locator('#ruta-duracion').fill('2:30')
      await page.locator('#ruta-precio').fill('42000')
      await page.getByRole('button', { name: 'Guardar ruta' }).click()

      const resCrear = await promCrear
      expect(resCrear.status()).toBe(201)
      rutaCreadaId = ((await resCrear.json()) as { id: string }).id
      await expect(page.getByText(`Ruta ${origen} → ${destino} creada.`)).toBeVisible()

      // 2. Provocar 409 RUTA_DUPLICADA con el mismo origen y destino
      const prom409 = page.waitForResponse(
        (res) => res.url().endsWith('/api/admin/rutas') && res.status() === 409,
      )
      await page.locator('#ruta-origen').fill(origen)
      await page.locator('#ruta-destino').fill(destino)
      await page.locator('#ruta-duracion').fill('2:30')
      await page.locator('#ruta-precio').fill('42000')
      await page.getByRole('button', { name: 'Guardar ruta' }).click()
      const res409 = await prom409
      expect(((await res409.json()) as { codigo: string }).codigo).toBe('RUTA_DUPLICADA')
      await expect(page.getByText('Ya existe una ruta con ese origen y destino.')).toBeVisible()

      // 3. Filtrar, editar precio/duración y desactivar/activar/desactivar
      await page.getByPlaceholder('Buscar por origen o destino').fill(origen)
      const fila = page.locator('tbody tr').filter({ hasText: `${origen} → ${destino}` })
      await expect(fila).toBeVisible()

      await fila.getByRole('button', { name: 'Editar' }).click()
      await page.locator('#ruta-precio').fill('48000')
      await page.getByRole('button', { name: 'Guardar cambios' }).click()
      await expect(page.getByText(`Ruta ${origen} → ${destino} actualizada.`)).toBeVisible()
      await expect(fila).toContainText('48.000')

      await fila.getByRole('button', { name: 'Desactivar' }).click()
      await expect(page.getByText(`Ruta ${origen} → ${destino} desactivada.`)).toBeVisible()
      await expect(fila).toContainText('Inactiva')

      await fila.getByRole('button', { name: 'Activar' }).click()
      await expect(page.getByText(`Ruta ${origen} → ${destino} activada.`)).toBeVisible()
      await expect(fila).toContainText('Activa')

      await fila.getByRole('button', { name: 'Desactivar' }).click()
      await expect(fila).toContainText('Inactiva')
      salud.verificarSinErrores()
    } finally {
      // Garantiza vía API que ninguna ruta temporal (VillaQA/PuertoQA u Orig/Dest) quede activa en GET /api/ciudades
      const tokenAdmin = await obtenerTokenAdmin(request)
      const headers = { Authorization: `Bearer ${tokenAdmin}` }
      const rutasRes = await request.get(`${API_BASE}/admin/rutas`, { headers })
      if (rutasRes.ok()) {
        const rutas = (await rutasRes.json()) as Array<{
          id: string
          origen: string
          destino: string
          duracionMin: number
          precio: number
          activa: boolean
        }>
        const temporalesActivas = rutas.filter(
          (r) =>
            r.activa &&
            (r.id === rutaCreadaId ||
              /^(Orig|Dest|VillaQA|PuertoQA)/i.test(r.origen) ||
              /^(Orig|Dest|VillaQA|PuertoQA)/i.test(r.destino)),
        )
        for (const ruta of temporalesActivas) {
          await request.put(`${API_BASE}/admin/rutas/${ruta.id}`, {
            headers,
            data: {
              origen: ruta.origen,
              destino: ruta.destino,
              duracionMin: ruta.duracionMin,
              precio: ruta.precio,
              activa: false,
            },
          })
        }
      }
    }

    // Confirmar que las ciudades temporales no contaminan GET /api/ciudades
    const ciudadesRes = await request.get(`${API_BASE}/ciudades`)
    expect(ciudadesRes.status()).toBe(200)
    const ciudades = (await ciudadesRes.json()) as string[]
    expect(ciudades).not.toContain(origen)
    expect(ciudades).not.toContain(destino)
  })

  test('admin en /admin/flota: listar y crear bus, provocar 409 BUS_DUPLICADO y crear conductor mostrando estado y viajesHoy', async ({
    page,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const tag = generarTag()
    const numeroBus = `F${tag.slice(0, 6)}`
    const placaBus = generarPlacaUnica('K')
    const apellidoCond = `Flota${tag.slice(-4)}`

    await ingresarComoAdmin(page)
    await page.getByRole('link', { name: 'Buses y conductores' }).click()
    await expect(page).toHaveURL('/admin/flota')

    // 1. Crear bus nuevo
    await page.getByRole('button', { name: 'Agregar bus' }).click()
    await page.locator('#bus-numero').fill(numeroBus)
    await page.locator('#bus-placa').fill(placaBus)
    await page.locator('#bus-capacidad').fill('36')
    await page.getByRole('button', { name: 'Guardar bus' }).click()

    await expect(page.getByText(`N.º ${numeroBus}`)).toBeVisible()
    await expect(page.getByText(placaBus)).toBeVisible()

    // 2. Provocar 409 BUS_DUPLICADO intentando registrar el mismo número/placa
    await page.getByRole('button', { name: 'Agregar bus' }).click()
    const prom409 = page.waitForResponse(
      (res) => res.url().endsWith('/api/admin/buses') && res.status() === 409,
    )
    await page.locator('#bus-numero').fill(numeroBus)
    await page.locator('#bus-placa').fill(placaBus)
    await page.locator('#bus-capacidad').fill('36')
    await page.getByRole('button', { name: 'Guardar bus' }).click()

    const res409 = await prom409
    expect(((await res409.json()) as { codigo: string }).codigo).toBe('BUS_DUPLICADO')
    await expect(page.getByText('Ya existe un bus con ese número o placa.')).toBeVisible()
    await page.getByRole('button', { name: 'Cancelar' }).click()

    // 3. Crear conductor y verificar estado "Disponible" y "Sin viajes hoy" (viajesHoy = 0)
    await page.getByRole('button', { name: 'Agregar conductor' }).click()
    await page.locator('#cond-nombres').fill('Esteban')
    await page.locator('#cond-apellidos').fill(apellidoCond)
    await page.locator('#cond-licencia').fill('C3')
    await page.getByRole('button', { name: 'Guardar conductor' }).click()

    const tarjetaConductor = page
      .locator('div')
      .filter({ hasText: `Esteban ${apellidoCond}` })
      .filter({ hasText: 'Licencia C3 · Sin viajes hoy' })
      .first()
    await expect(tarjetaConductor).toBeVisible()
    await expect(tarjetaConductor).toContainText('Disponible')
    salud.verificarSinErrores()
  })

  test('admin en /admin/viajes: agenda del día, programar viaje y resolver conflictos 409 CRUCE_BUS y 409 CRUCE_CONDUCTOR con sugerencias libres', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const tag = generarTag()
    const tokenAdmin = await obtenerTokenAdmin(request)
    const headers = { Authorization: `Bearer ${tokenAdmin}` }

    // Preparamos 2 buses y 2 conductores dedicados para provocar y resolver cruces de forma determinista
    const resBus1 = await request.post(`${API_BASE}/admin/buses`, {
      headers,
      data: { numero: `C1${tag.slice(0, 5)}`, placa: generarPlacaUnica('X'), capacidad: 40 },
    })
    const bus1 = (await resBus1.json()) as { id: string; numero: string }

    const resBus2 = await request.post(`${API_BASE}/admin/buses`, {
      headers,
      data: { numero: `C2${tag.slice(0, 5)}`, placa: generarPlacaUnica('Y'), capacidad: 40 },
    })
    const bus2 = (await resBus2.json()) as { id: string; numero: string }

    const resCond1 = await request.post(`${API_BASE}/admin/conductores`, {
      headers,
      data: { nombres: 'Álvaro', apellidos: `CruceUno${tag.slice(-4)}`, licencia: 'C2' },
    })
    const cond1 = (await resCond1.json()) as { id: string; nombres: string; apellidos: string }

    const resCond2 = await request.post(`${API_BASE}/admin/conductores`, {
      headers,
      data: { nombres: 'Beatriz', apellidos: `CruceDos${tag.slice(-4)}`, licencia: 'C2' },
    })
    const cond2 = (await resCond2.json()) as { id: string; nombres: string; apellidos: string }

    const fecha = fechaColombiaMasDias(42)

    await ingresarComoAdmin(page)
    await page.getByRole('link', { name: 'Programar viajes' }).click()
    await expect(page).toHaveURL('/admin/viajes')
    await expect(page.getByRole('heading', { name: 'Viajes del día' })).toBeVisible()

    // 1. Programar primer viaje a las 10:00 con Bus 1 + Conductor 1
    await page.locator('#viaje-fecha').fill(fecha)
    await page.locator('#viaje-hora').fill('10:00')
    await page.locator('#viaje-bus').selectOption(bus1.id)
    await page.locator('#viaje-conductor').selectOption(cond1.id)
    await page.getByRole('button', { name: 'Programar viaje' }).click()

    await expect(page.getByText(/Viaje programado:/)).toBeVisible()
    await expect(page.getByText(`Bus N.º ${bus1.numero} · ${cond1.nombres} ${cond1.apellidos}`)).toBeVisible()

    // 2. Provocar 409 CRUCE_BUS a las 10:30 usando el mismo Bus 1 con Conductor 2
    const promCruceBus = page.waitForResponse(
      (res) => res.url().endsWith('/api/admin/viajes') && res.status() === 409,
    )
    await page.locator('#viaje-hora').fill('10:30')
    await page.locator('#viaje-bus').selectOption(bus1.id)
    await page.locator('#viaje-conductor').selectOption(cond2.id)
    await page.getByRole('button', { name: 'Programar viaje' }).click()

    const resCruceBus = await promCruceBus
    expect(((await resCruceBus.json()) as { codigo: string }).codigo).toBe('CRUCE_BUS')

    await expect(page.getByText('Cruce de horario en el bus')).toBeVisible()
    await expect(page.getByText('En conflicto')).toBeVisible()

    // Resolver el bus pulsando la sugerencia libre de Bus 2
    const botonBusLibre = page.getByRole('button', { name: `N.º ${bus2.numero}` })
    await expect(botonBusLibre).toBeVisible()
    await botonBusLibre.click()
    await expect(page.locator('#viaje-bus')).toHaveValue(bus2.id)

    // 3. Provocar ahora 409 CRUCE_CONDUCTOR seleccionando Conductor 1 (con el Bus 2 ya libre)
    const promCruceCond = page.waitForResponse(
      (res) => res.url().endsWith('/api/admin/viajes') && res.status() === 409,
    )
    await page.locator('#viaje-conductor').selectOption(cond1.id)
    await page.getByRole('button', { name: 'Programar viaje' }).click()

    const resCruceCond = await promCruceCond
    expect(((await resCruceCond.json()) as { codigo: string }).codigo).toBe('CRUCE_CONDUCTOR')

    await expect(page.getByText('Cruce de horario en el conductor')).toBeVisible()
    await expect(page.getByText('En conflicto')).toBeVisible()

    // Resolver seleccionando el Conductor 2 sugerido como libre y programar exitosamente
    const botonConductorLibre = page.getByRole('button', {
      name: `${cond2.nombres} ${cond2.apellidos}`,
    })
    await expect(botonConductorLibre).toBeVisible()
    await botonConductorLibre.click()
    await expect(page.locator('#viaje-conductor')).toHaveValue(cond2.id)

    await page.getByRole('button', { name: 'Programar viaje' }).click()
    await expect(page.getByText(/Viaje programado:/)).toBeVisible()
    await expect(page.getByText(`Bus N.º ${bus2.numero} · ${cond2.nombres} ${cond2.apellidos}`)).toBeVisible()
    salud.verificarSinErrores()
  })
})
