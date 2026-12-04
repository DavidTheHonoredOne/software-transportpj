import { expect, test } from '@playwright/test'
import {
  fechaColombiaMasDias,
  generarTag,
  programarViajeAisladoApi,
  vigilarSaludNavegador,
} from './helpers/qa'

test.describe('Fase 1: Redirección al elegir sillas y rutas protegidas sin sesión', () => {
  test('invitado busca viaje, pulsa Elegir sillas, ingresa con correo y vuelve al viaje elegido', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const fecha = fechaColombiaMasDias(21)
    const viaje = await programarViajeAisladoApi(request, { fecha, hora: '08:00' })

    await page.goto(`/viajes?origen=${encodeURIComponent(viaje.origen)}&destino=${encodeURIComponent(viaje.destino)}&fecha=${fecha}`)
    await expect(page.getByRole('heading', { name: new RegExp(`${viaje.origen}.*${viaje.destino}`) })).toBeVisible()

    const tarjeta = page.locator('article').filter({ hasText: `Bus N.º ${viaje.busNumero}` })
    await tarjeta.getByRole('link', { name: 'Elegir sillas' }).click()

    await expect(page).toHaveURL(new RegExp(`/ingresar\\?desde=.*%2Fcompra%2F${viaje.viajeId}`))
    await expect(page.getByText('Ingresa para continuar')).toBeVisible()
    await expect(page.getByText('Solo los usuarios registrados pueden comprar o cancelar tiquetes.')).toBeVisible()

    await page.locator('#correo').fill('cliente@kamino.test')
    await page.locator('#contrasena').fill('Cliente123')
    await page.getByRole('button', { name: 'Ingresar' }).click()

    await expect(page).toHaveURL(`/compra/${viaje.viajeId}`)
    await expect(page.getByRole('heading', { name: '1. Sillas' })).toBeVisible()
    await expect(page.getByText(`Bus N.º ${viaje.busNumero}`)).toBeVisible()
    salud.verificarSinErrores()
  })

  test('regresión post-Salir: tras cerrar sesión desde ruta protegida o pública, Elegir sillas lleva a /ingresar y no rebota a /', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const fecha = fechaColombiaMasDias(22)
    const viaje = await programarViajeAisladoApi(request, { fecha, hora: '09:30' })

    // 1. Iniciar sesión e ir a una ruta protegida (/mis-tiquetes)
    await page.goto('/ingresar')
    await page.locator('#correo').fill('cliente@kamino.test')
    await page.locator('#contrasena').fill('Cliente123')
    await page.getByRole('button', { name: 'Ingresar' }).click()
    await expect(page).toHaveURL('/')

    await page.getByRole('link', { name: 'Mis tiquetes' }).click()
    await expect(page).toHaveURL('/mis-tiquetes')

    // 2. Cerrar sesión con "Salir" -> debe ir al inicio ("¿Para dónde vamos hoy?")
    await page.getByRole('button', { name: 'Salir' }).click()
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('heading', { name: /Para dónde vamos hoy/i })).toBeVisible()

    // 3. Sin sesión, buscar el viaje y pulsar "Elegir sillas" -> DEBE ir a /ingresar (nunca rebotar a /)
    await page.goto(`/viajes?origen=${encodeURIComponent(viaje.origen)}&destino=${encodeURIComponent(viaje.destino)}&fecha=${fecha}`)
    const tarjeta = page.locator('article').filter({ hasText: `Bus N.º ${viaje.busNumero}` })
    await tarjeta.getByRole('link', { name: 'Elegir sillas' }).click()

    await expect(page).toHaveURL(new RegExp(`/ingresar\\?desde=.*%2Fcompra%2F${viaje.viajeId}`))
    await expect(page.getByText('Ingresa para continuar')).toBeVisible()

    // 4. Ingresar con Google simulado y verificar retorno al viaje elegido
    await page.getByRole('button', { name: 'Continuar con Google' }).click()
    await expect(page).toHaveURL(`/compra/${viaje.viajeId}`)
    await expect(page.getByRole('heading', { name: '1. Sillas' })).toBeVisible()

    // 5. Salir ahora desde una página pública (/) y verificar de nuevo
    await page.getByRole('link', { name: 'Buscar viajes' }).click()
    await expect(page).toHaveURL('/')
    await page.getByRole('button', { name: 'Salir' }).click()
    await expect(page).toHaveURL('/')

    await page.goto(`/mis-tiquetes`)
    await expect(page).toHaveURL(/\/ingresar\?desde=%2Fmis-tiquetes/)
    salud.verificarSinErrores()
  })

  test('invitado pulsa Elegir sillas, se registra como usuario nuevo y regresa automáticamente a /compra/:viajeId', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const fecha = fechaColombiaMasDias(23)
    const viaje = await programarViajeAisladoApi(request, { fecha, hora: '10:15' })
    const tag = generarTag()

    await page.goto(`/compra/${viaje.viajeId}`)
    await expect(page).toHaveURL(new RegExp(`/ingresar\\?desde=%2Fcompra%2F${viaje.viajeId}`))

    await page.getByRole('link', { name: 'Regístrate gratis' }).click()
    await expect(page).toHaveURL(new RegExp(`/registro\\?desde=%2Fcompra%2F${viaje.viajeId}`))

    await page.locator('#nombres').fill('Camila')
    await page.locator('#apellidos').fill('Redireccion')
    await page.locator('#tipoDocumento').selectOption('CC')
    await page.locator('#numeroDocumento').fill(`10${tag}`)
    await page.locator('#correo').fill(`camila.${tag}@kamino.test`)
    await page.locator('#celular').fill(`315${tag.slice(-7).padStart(7, '2')}`)
    await page.locator('#contrasena').fill(`Clave${tag}A`)
    await page.locator('#confirmar').fill(`Clave${tag}A`)
    await page.getByLabel(/Acepto los términos/i).check()
    await page.getByRole('button', { name: 'Crear cuenta' }).click()

    await expect(page).toHaveURL(`/compra/${viaje.viajeId}`)
    await expect(page.getByRole('heading', { name: '1. Sillas' })).toBeVisible()
    salud.verificarSinErrores()
  })

  test('token inválido o expirado en localStorage recibe 401, limpia la sesión y redirige a /ingresar conservando destino sin bucles', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const fecha = fechaColombiaMasDias(24)
    const viaje = await programarViajeAisladoApi(request, { fecha, hora: '11:00' })

    // Sembrar token inválido/expirado antes de abrir la ruta protegida
    await page.addInitScript(() => {
      // Solo en la primera carga de la prueba: si aún no se ha limpiado
      if (!sessionStorage.getItem('qa_token_sembrado')) {
        sessionStorage.setItem('qa_token_sembrado', '1')
        localStorage.setItem(
          'kamino.sesion',
          JSON.stringify({
            token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.token_vencido_invalido.firma_invalida',
            usuario: {
              id: '1',
              nombres: 'Sowil',
              apellidos: 'Vargas',
              correo: 'cliente@kamino.test',
              tipoDocumento: 'CC',
              numeroDocumento: '1090000001',
              celular: '3000000001',
              rol: 'cliente',
            },
          }),
        )
      }
    })

    await page.goto(`/compra/${viaje.viajeId}`)

    // Debe haber limpiado localStorage y redirigido a /ingresar conservando /compra/:viajeId
    await expect(page).toHaveURL(new RegExp(`/ingresar\\?desde=%2Fcompra%2F${viaje.viajeId}`))
    await expect(page.getByText('Ingresa para continuar')).toBeVisible()

    const sesionLimpia = await page.evaluate(() => localStorage.getItem('kamino.sesion'))
    expect(sesionLimpia).toBeNull()

    // Al autenticarse regresa al viaje originalmente solicitado
    await page.locator('#correo').fill('cliente@kamino.test')
    await page.locator('#contrasena').fill('Cliente123')
    await page.getByRole('button', { name: 'Ingresar' }).click()

    await expect(page).toHaveURL(`/compra/${viaje.viajeId}`)
    await expect(page.getByRole('heading', { name: '1. Sillas' })).toBeVisible()
    salud.verificarSinErrores()
  })
})
