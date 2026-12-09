import { expect, test, type Page } from '@playwright/test'
import {
  API_BASE,
  fechaColombiaMasDias,
  generarTag,
  obtenerTokenAdmin,
  programarViajeAisladoApi,
  vigilarSaludNavegador,
} from './helpers/qa'

async function ingresarComoAdmin(page: Page) {
  await page.goto('/ingresar')
  await page.locator('#correo').fill('admin@kamino.test')
  await page.locator('#contrasena').fill('Admin1234')
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(page).toHaveURL('/admin/rutas')
}

/** Placa con el formato que acepta el formulario (3 letras + 3 números, ej. KQX-482). */
function generarPlacaFormulario(prefijo = 'K'): string {
  const letra = () => String.fromCharCode(65 + Math.floor(Math.random() * 26))
  const numeros = String(Math.floor(Math.random() * 1000)).padStart(3, '0')
  return `${prefijo}${letra()}${letra()}-${numeros}`
}

/** Elige "HH:mm" (24 h) en el selector de hora propio: a. m./p. m., hora y minutos, y cierra con "Listo". */
async function elegirHora(page: Page, hora: string) {
  const [h24, minutos] = hora.split(':').map(Number)
  await page.locator('#viaje-hora').click()
  const panel = page.getByRole('dialog', { name: 'Elegir hora de salida' })
  await expect(panel).toBeVisible()
  await panel.getByRole('listbox', { name: 'a. m./p. m.' }).getByRole('option', { name: h24 < 12 ? 'a. m.' : 'p. m.', exact: true }).click()
  await panel.getByRole('listbox', { name: 'Hora' }).getByRole('option', { name: String(h24 % 12 || 12), exact: true }).click()
  await panel.getByRole('listbox', { name: 'Minutos' }).getByRole('option', { name: String(minutos).padStart(2, '0'), exact: true }).click()
  await panel.getByRole('button', { name: 'Listo' }).click()
  await expect(panel).toBeHidden()
}

/** "HH:mm" a partir de minutos del día, redondeado hacia arriba al cuarto de hora (como el selector de hora). */
function horaEnCuartos(minutos: number): string {
  const m = Math.ceil(minutos / 15) * 15
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

test.describe('Fase 2.6: Administración, control de roles (403) y validaciones de negocio (409)', () => {
  test('usuario cliente que intenta acceder a /admin, /admin/rutas, /admin/viajes, /admin/viajes/programar, /admin/buses, /admin/conductores o /admin/flota ve pantalla 403', async ({
    page,
  }) => {
    const salud = vigilarSaludNavegador(page)

    await page.goto('/ingresar')
    await page.locator('#correo').fill('cliente@kamino.test')
    await page.locator('#contrasena').fill('Cliente123')
    await page.getByRole('button', { name: 'Ingresar' }).click()
    await expect(page).toHaveURL('/')

    for (const rutaProtegida of [
      '/admin',
      '/admin/rutas',
      '/admin/viajes',
      '/admin/viajes/programar',
      '/admin/buses',
      '/admin/conductores',
      '/admin/flota',
    ]) {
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

  test('admin en /admin/buses y /admin/conductores: listar y crear bus, provocar 409 BUS_DUPLICADO y crear conductor mostrando estado y viajesHoy', async ({
    page,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const tag = generarTag()
    const numeroBus = `F${tag.slice(0, 6)}`
    const placaBus = generarPlacaFormulario('K')
    const apellidoCond = `Flota${tag.slice(-4)}`

    await ingresarComoAdmin(page)
    await page.getByRole('link', { name: 'Buses', exact: true }).click()
    await expect(page).toHaveURL('/admin/buses')
    await expect(page.getByRole('table')).toBeVisible()

    // 1. Crear bus nuevo desde el panel lateral
    await page.getByRole('button', { name: 'Nuevo bus' }).click()
    await page.locator('#bus-placa').fill(placaBus)
    await page.locator('#bus-numero').fill(numeroBus)
    await page.locator('#bus-capacidad').fill('36')
    await page.getByRole('button', { name: 'Guardar bus' }).click()

    const filaBus = page.locator('tbody tr').filter({ hasText: `N.º ${numeroBus}` })
    await expect(filaBus).toBeVisible()
    await expect(filaBus).toContainText(placaBus)

    // 2. Provocar 409 BUS_DUPLICADO intentando registrar el mismo número/placa
    await page.getByRole('button', { name: 'Nuevo bus' }).click()
    const prom409 = page.waitForResponse(
      (res) => res.url().endsWith('/api/admin/buses') && res.status() === 409,
    )
    await page.locator('#bus-placa').fill(placaBus)
    await page.locator('#bus-numero').fill(numeroBus)
    await page.locator('#bus-capacidad').fill('36')
    await page.getByRole('button', { name: 'Guardar bus' }).click()

    const res409 = await prom409
    expect(((await res409.json()) as { codigo: string }).codigo).toBe('BUS_DUPLICADO')
    await expect(page.getByText('Ya existe un bus con ese número o placa.')).toBeVisible()
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await expect(page.locator('#bus-placa')).toBeHidden()

    // 3. Crear conductor y verificar estado "Disponible" y "Sin viajes hoy" (viajesHoy = 0)
    await page.getByRole('link', { name: 'Conductores', exact: true }).click()
    await expect(page).toHaveURL('/admin/conductores')
    await page.getByRole('button', { name: 'Nuevo conductor' }).click()
    await page.locator('#cond-nombres').fill('Esteban')
    await page.locator('#cond-apellidos').fill(apellidoCond)
    await page.locator('#cond-cedula').fill(`9${tag}`.slice(0, 10))
    await page.locator('#cond-licencia').selectOption('C3')
    await page.locator('#cond-celular').fill(`310${tag.slice(0, 7)}`)
    await page.getByRole('button', { name: 'Guardar conductor' }).click()

    const filaConductor = page.locator('tbody tr').filter({ hasText: `Esteban ${apellidoCond}` })
    await expect(filaConductor).toBeVisible()
    await expect(filaConductor).toContainText('C3')
    await expect(filaConductor).toContainText('Sin viajes hoy')
    await expect(filaConductor).toContainText('Disponible')
    salud.verificarSinErrores()
  })

  test('admin en /admin/viajes/programar: agenda del día, programar viaje, bloqueo previo de cruces y resolver conflictos 409 CRUCE_BUS y 409 CRUCE_CONDUCTOR con sugerencias libres', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const tag = generarTag()
    const tokenAdmin = await obtenerTokenAdmin(request)
    const headers = { Authorization: `Bearer ${tokenAdmin}` }

    // Preparamos 2 buses y 3 conductores dedicados para provocar y resolver cruces de forma determinista
    const resBus1 = await request.post(`${API_BASE}/admin/buses`, {
      headers,
      data: { numero: `C1${tag.slice(0, 5)}`, placa: generarPlacaFormulario('X'), capacidad: 40 },
    })
    const bus1 = (await resBus1.json()) as { id: string; numero: string }

    const resBus2 = await request.post(`${API_BASE}/admin/buses`, {
      headers,
      data: { numero: `C2${tag.slice(0, 5)}`, placa: generarPlacaFormulario('Y'), capacidad: 40 },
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

    const resCond3 = await request.post(`${API_BASE}/admin/conductores`, {
      headers,
      data: { nombres: 'Camilo', apellidos: `CruceTres${tag.slice(-4)}`, licencia: 'C2' },
    })
    const cond3 = (await resCond3.json()) as { id: string; nombres: string; apellidos: string }

    // Ruta activa más corta: así las horas de prueba caben en el mismo día
    const rutasRes = await request.get(`${API_BASE}/admin/rutas`, { headers })
    const ruta = ((await rutasRes.json()) as Array<{ id: string; duracionMin: number; activa: boolean }>)
      .filter((r) => r.activa)
      .sort((a, b) => a.duracionMin - b.duracionMin)[0]
    expect(ruta).toBeTruthy()

    const fecha = fechaColombiaMasDias(42)
    const horaPrimera = '06:00'
    const horaSolapada = '06:15'
    // Hora libre para la UI: una hora después de que termina el primer viaje
    const horaCruce = horaEnCuartos(6 * 60 + ruta.duracionMin + 60)
    expect(horaCruce < '23:00').toBe(true)

    const esAgendaDelDia = (res: { url(): string; request(): { method(): string }; ok(): boolean }) =>
      res.url().includes('/api/admin/viajes?') && res.url().includes(fecha) && res.request().method() === 'GET' && res.ok()

    await ingresarComoAdmin(page)
    await page.getByRole('link', { name: 'Programar viaje', exact: true }).click()
    await expect(page).toHaveURL('/admin/viajes/programar')
    await expect(page.getByRole('heading', { name: 'Programar viaje' })).toBeVisible()
    await expect(page.getByText('Disponibilidad del día')).toBeVisible()

    // 1. Programar primer viaje a las 06:00 con Bus 1 + Conductor 1
    const promAgenda = page.waitForResponse(esAgendaDelDia)
    await page.locator('#viaje-ruta').selectOption(ruta.id)
    await page.locator('#viaje-fecha').fill(fecha)
    await promAgenda
    await elegirHora(page, horaPrimera)
    await page.locator('#viaje-bus').selectOption(bus1.id)
    await page.locator('#viaje-conductor').selectOption(cond1.id)

    const promAgendaRecargada = page.waitForResponse(esAgendaDelDia)
    await page.getByRole('button', { name: 'Programar viaje' }).click()

    await expect(page.getByText(/Viaje programado:/)).toBeVisible()
    await expect(page.getByText(`Bus N.º ${bus1.numero} · ${cond1.nombres} ${cond1.apellidos}`)).toBeVisible()
    await promAgendaRecargada

    // 2. Bloqueo previo: a las 06:15 el Bus 1 ya está ocupado y la pantalla no deja enviar el viaje
    //    Tras programar, el formulario limpia bus y conductor: se elige el Bus 1 explícitamente.
    //    A las 06:15 su opción ya sale deshabilitada ("Ocupado"), así que se elige en una hora en
    //    que está libre (horaCruce, aún sin viajes) y luego se pasa a horaSolapada.
    await elegirHora(page, horaCruce)
    await page.locator('#viaje-bus').selectOption(bus1.id)
    await elegirHora(page, horaSolapada)
    await page.locator('#viaje-conductor').selectOption(cond2.id)
    await expect(page.locator('#viaje-bus')).toHaveValue(bus1.id)
    await expect(page.locator('#viaje-bus option:checked')).toContainText('Ocupado de')
    await expect(page.getByText(`El bus N.º ${bus1.numero} ya tiene un viaje`)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Programar viaje' })).toBeDisabled()

    // 3. Provocar 409 CRUCE_BUS: otro administrador ocupa el Bus 1 y el Conductor 3 a horaCruce
    //    (vía API, sin que la pantalla recargue la agenda que ya tiene en memoria)
    const resBloqueo = await request.post(`${API_BASE}/admin/viajes`, {
      headers,
      data: { rutaId: ruta.id, fecha, hora: horaCruce, busId: bus1.id, conductorId: cond3.id },
    })
    expect(resBloqueo.status()).toBe(201)

    await elegirHora(page, horaCruce)
    await expect(page.locator('#viaje-bus option:checked')).toContainText('Disponible')
    const promCruceBus = page.waitForResponse(
      (res) => res.url().endsWith('/api/admin/viajes') && res.status() === 409,
    )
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

    // 4. Provocar ahora 409 CRUCE_CONDUCTOR seleccionando el Conductor 3 (con el Bus 2 ya libre)
    const promCruceCond = page.waitForResponse(
      (res) => res.url().endsWith('/api/admin/viajes') && res.status() === 409,
    )
    await page.locator('#viaje-conductor').selectOption(cond3.id)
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

  test('admin cambia estado de buses y conductores: botón bloqueado mientras carga, 409 con mensaje sin cambiar estado y los fuera de servicio salen de Programar viaje', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const tag = generarTag()
    const tokenAdmin = await obtenerTokenAdmin(request)
    const headers = { Authorization: `Bearer ${tokenAdmin}` }

    // Bus y conductor libres (sin viajes) y otro par con un viaje programado (para el 409).
    const busLibreRes = await request.post(`${API_BASE}/admin/buses`, {
      headers,
      data: { numero: `E${tag.slice(0, 6)}`, placa: generarPlacaFormulario('E'), capacidad: 40 },
    })
    expect(busLibreRes.status()).toBe(201)
    const busLibre = (await busLibreRes.json()) as { id: string; numero: string }
    const condLibreRes = await request.post(`${API_BASE}/admin/conductores`, {
      headers,
      data: { nombres: 'Lucía', apellidos: `Estado${tag.slice(-4)}`, licencia: 'C2' },
    })
    expect(condLibreRes.status()).toBe(201)
    const condLibre = (await condLibreRes.json()) as { id: string; nombres: string; apellidos: string }
    const conViaje = await programarViajeAisladoApi(request, { fecha: fechaColombiaMasDias(3), hora: '09:45' })

    await ingresarComoAdmin(page)

    // ── Buses ──
    await page.getByRole('link', { name: 'Buses', exact: true }).click()
    await expect(page).toHaveURL('/admin/buses')

    // 1. Mantenimiento con 200: el botón queda deshabilitado mientras responde y el estado
    //    solo cambia después del 200.
    await page.locator('#buscar-bus').fill(busLibre.numero)
    const filaBus = page.locator('tbody tr').filter({ hasText: `N.º ${busLibre.numero}` })
    await expect(filaBus).toContainText('Disponible')
    let liberarPatch: () => void = () => {}
    const patchRetenido = new Promise<void>((r) => (liberarPatch = r))
    await page.route(`**/api/admin/buses/${busLibre.id}/estado`, async (route) => {
      await patchRetenido
      await route.continue()
    })
    const botonBus = filaBus.getByRole('button', { name: `Acciones del bus N.º ${busLibre.numero}` })
    await botonBus.click()
    await page.getByRole('menuitem', { name: 'Enviar a mantenimiento' }).click()
    await expect(botonBus).toBeDisabled()
    await expect(filaBus).toContainText('Disponible')
    const resMant = page.waitForResponse((res) => res.url().endsWith(`/admin/buses/${busLibre.id}/estado`))
    liberarPatch()
    expect((await resMant).status()).toBe(200)
    await expect(filaBus).toContainText('Mantenimiento')
    await expect(botonBus).toBeEnabled()
    await page.unroute(`**/api/admin/buses/${busLibre.id}/estado`)

    // 2. 409 BUS_CON_VIAJES_PROGRAMADOS (backend real): modal según la acción y el estado no cambia.
    const modal = page.getByRole('dialog')
    await page.locator('#buscar-bus').fill(conViaje.busNumero)
    const filaBusViaje = page.locator('tbody tr').filter({ hasText: `N.º ${conViaje.busNumero}` })
    await expect(filaBusViaje).toBeVisible()
    const estadoAntes = (await filaBusViaje.innerText()).match(/Disponible|Con viaje asignado|En viaje/)?.[0]
    expect(estadoAntes).toBeTruthy()
    const botonBusViaje = filaBusViaje.getByRole('button', { name: `Acciones del bus N.º ${conViaje.busNumero}` })
    const urlEstadoBusViaje = `**/api/admin/buses/${conViaje.busId}/estado`

    for (const [accion, verbo] of [
      ['Enviar a mantenimiento', 'poner en mantenimiento'],
      ['Desactivar', 'inactivar'],
    ] as const) {
      await botonBusViaje.click()
      const res409 = page.waitForResponse((res) => res.url().endsWith(`/admin/buses/${conViaje.busId}/estado`))
      await page.getByRole('menuitem', { name: accion }).click()
      const r409 = await res409
      expect(r409.status()).toBe(409)
      expect(((await r409.json()) as { codigo: string }).codigo).toBe('BUS_CON_VIAJES_PROGRAMADOS')
      await expect(modal).toBeVisible()
      await expect(modal.getByRole('heading')).toHaveText(`No se puede ${verbo} el bus N.º ${conViaje.busNumero}`)
      await expect(modal).toContainText(
        'Tiene viajes programados. Podrás cambiar su estado cuando esos viajes terminen o los reasignes a otro bus.',
      )
      await expect(modal.getByRole('link', { name: 'Ver sus viajes' })).toHaveAttribute('href', '/admin/viajes')
      await modal.getByRole('button', { name: 'Entendido' }).click()
      await expect(modal).toBeHidden()
      await expect(filaBusViaje).toContainText(estadoAntes!)
    }

    // 3. BUS_EN_RUTA y un código desconocido (simulados: no se puede crear un viaje que ya esté rodando).
    await page.route(
      urlEstadoBusViaje,
      (route) =>
        route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ codigo: 'BUS_EN_RUTA', mensaje: 'El bus está en ruta.', detalles: {} }),
        }),
      { times: 1 },
    )
    await botonBusViaje.click()
    await page.getByRole('menuitem', { name: 'Desactivar' }).click()
    await expect(modal.getByRole('heading')).toHaveText(`El bus N.º ${conViaje.busNumero} está en ruta ahora`)
    await expect(modal).toContainText('Espera a que termine el viaje para cambiar su estado.')
    await expect(modal.getByRole('link', { name: 'Ver sus viajes' })).toHaveCount(0)
    await modal.getByRole('button', { name: 'Entendido' }).click()
    await expect(filaBusViaje).toContainText(estadoAntes!)

    const mensajeOtro = 'El bus tiene una revisión técnica pendiente.'
    await page.route(
      urlEstadoBusViaje,
      (route) =>
        route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ codigo: 'OTRO_CODIGO', mensaje: mensajeOtro, detalles: {} }),
        }),
      { times: 1 },
    )
    await botonBusViaje.click()
    await page.getByRole('menuitem', { name: 'Desactivar' }).click()
    await expect(modal.getByRole('heading')).toHaveText('No se pudo cambiar el estado')
    await expect(modal).toContainText(mensajeOtro)
    await modal.getByRole('button', { name: 'Entendido' }).click()
    await expect(filaBusViaje).toContainText(estadoAntes!)
    await expect(filaBusViaje).not.toContainText('Inactivo')

    // ── Conductores ──
    await page.getByRole('link', { name: 'Conductores', exact: true }).click()
    await expect(page).toHaveURL('/admin/conductores')
    const nombreLibre = `${condLibre.nombres} ${condLibre.apellidos}`
    await page.locator('#buscar-conductor').fill(condLibre.apellidos)
    const filaCond = page.locator('tbody tr').filter({ hasText: nombreLibre })
    await expect(filaCond).toContainText('Disponible')
    await filaCond.getByRole('button', { name: `Acciones de ${nombreLibre}` }).click()
    const resInactivo = page.waitForResponse((res) => res.url().endsWith(`/admin/conductores/${condLibre.id}/estado`))
    await page.getByRole('menuitem', { name: 'Desactivar' }).click()
    expect((await resInactivo).status()).toBe(200)
    await expect(filaCond).toContainText('Inactivo')

    // CONDUCTOR_EN_RUTA (simulado) y CONDUCTOR_CON_VIAJES_PROGRAMADOS (backend real).
    const condViajeRes = await request.get(`${API_BASE}/admin/conductores`, { headers })
    const condViaje = ((await condViajeRes.json()) as Array<{ id: string; nombres: string; apellidos: string }>).find(
      (c) => c.id === conViaje.conductorId,
    )!
    const nombreViaje = `${condViaje.nombres} ${condViaje.apellidos}`
    await page.locator('#buscar-conductor').fill(condViaje.apellidos)
    const filaCondViaje = page.locator('tbody tr').filter({ hasText: nombreViaje })
    const botonCondViaje = filaCondViaje.getByRole('button', { name: `Acciones de ${nombreViaje}` })

    await page.route(
      `**/api/admin/conductores/${conViaje.conductorId}/estado`,
      (route) =>
        route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ codigo: 'CONDUCTOR_EN_RUTA', mensaje: 'El conductor está en ruta.', detalles: {} }),
        }),
      { times: 1 },
    )
    await botonCondViaje.click()
    await page.getByRole('menuitem', { name: 'Desactivar' }).click()
    await expect(modal.getByRole('heading')).toHaveText(`${nombreViaje} está en ruta ahora`)
    await expect(modal).toContainText('Espera a que termine el viaje para cambiar su estado.')
    await expect(modal.getByRole('link', { name: 'Ver sus viajes' })).toHaveCount(0)
    await modal.getByRole('button', { name: 'Entendido' }).click()
    await expect(filaCondViaje).not.toContainText('Inactivo')

    await botonCondViaje.click()
    const res409Cond = page.waitForResponse((res) => res.url().endsWith(`/admin/conductores/${conViaje.conductorId}/estado`))
    await page.getByRole('menuitem', { name: 'Desactivar' }).click()
    const r409Cond = await res409Cond
    expect(r409Cond.status()).toBe(409)
    expect(((await r409Cond.json()) as { codigo: string }).codigo).toBe('CONDUCTOR_CON_VIAJES_PROGRAMADOS')
    await expect(modal.getByRole('heading')).toHaveText(`No se puede inactivar a ${nombreViaje}`)
    await expect(modal).toContainText(
      'Tiene viajes programados. Podrás cambiar su estado cuando esos viajes terminen o los reasignes a otro conductor.',
    )
    await expect(filaCondViaje).not.toContainText('Inactivo')
    await modal.getByRole('link', { name: 'Ver sus viajes' }).click()
    await expect(page).toHaveURL('/admin/viajes')
    await expect(modal).toBeHidden()

    // ── Programar viaje: el bus en mantenimiento y el conductor inactivo ya no aparecen ──
    await page.getByRole('link', { name: 'Programar viaje', exact: true }).click()
    await expect(page).toHaveURL('/admin/viajes/programar')
    await expect(page.locator('#viaje-bus option').first()).toBeAttached()
    await expect(page.locator('#viaje-bus option', { hasText: `N.º ${busLibre.numero} ·` })).toHaveCount(0)
    await expect(page.locator('#viaje-conductor option', { hasText: nombreLibre })).toHaveCount(0)
    await expect(page.locator('#viaje-bus option', { hasText: `N.º ${conViaje.busNumero} ·` })).toHaveCount(1)

    // Reactivar los dos para no dejar datos fuera de servicio en el backend.
    const reactivarBus = await request.patch(`${API_BASE}/admin/buses/${busLibre.id}/estado`, {
      headers,
      data: { estado: 'disponible' },
    })
    expect(reactivarBus.status()).toBe(200)
    const reactivarCond = await request.patch(`${API_BASE}/admin/conductores/${condLibre.id}/estado`, {
      headers,
      data: { estado: 'disponible' },
    })
    expect(reactivarCond.status()).toBe(200)
    salud.verificarSinErrores()
  })
})
