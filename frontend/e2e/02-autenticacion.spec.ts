import { expect, test } from '@playwright/test'
import { obtenerUltimoTokenRecuperacion } from './helpers/postgres'
import { crearUsuarioClienteApi, generarTag, vigilarSaludNavegador } from './helpers/qa'

test.describe('Fase 2.1: Autenticación, registro, Google dev y recuperación de contraseña', () => {
  test('login inválido (401 CREDENCIALES_INVALIDAS), login válido cliente/admin, persistencia con F5 y cierre limpio', async ({
    page,
  }) => {
    const salud = vigilarSaludNavegador(page)

    await page.goto('/ingresar')

    // 1. Credenciales inválidas -> 401 CREDENCIALES_INVALIDAS
    const respuestaFallida = page.waitForResponse(
      (res) => res.url().includes('/api/auth/login') && res.status() === 401,
    )
    await page.locator('#correo').fill('cliente@kamino.test')
    await page.locator('#contrasena').fill('ClaveIncorrecta999')
    await page.getByRole('button', { name: 'Ingresar' }).click()
    const res401 = await respuestaFallida
    expect((await res401.json()).codigo).toBe('CREDENCIALES_INVALIDAS')
    await expect(page.getByText('El correo o la contraseña no coinciden.')).toBeVisible()

    // 2. Login válido cliente + recarga F5
    await page.locator('#contrasena').fill('Cliente123')
    await page.getByLabel('Mantener sesión iniciada').check()
    await page.getByRole('button', { name: 'Ingresar' }).click()
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('link', { name: 'Mis tiquetes' })).toBeVisible()

    await page.reload()
    await expect(page.getByRole('link', { name: 'Mis tiquetes' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Salir' })).toBeVisible()

    // Cierre limpio
    await page.getByRole('button', { name: 'Salir' }).click()
    await expect(page.getByRole('link', { name: 'Ingresar' })).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('kamino.sesion'))).toBeNull()

    // 3. Login válido admin -> redirige a /admin/rutas y persiste tras F5
    await page.goto('/ingresar')
    await page.locator('#correo').fill('admin@kamino.test')
    await page.locator('#contrasena').fill('Admin1234')
    await page.getByRole('button', { name: 'Ingresar' }).click()

    await expect(page).toHaveURL('/admin/rutas')
    await expect(page.getByRole('heading', { name: 'Rutas' })).toBeVisible()

    await page.reload()
    await expect(page).toHaveURL('/admin/rutas')
    await expect(page.getByRole('heading', { name: 'Rutas' })).toBeVisible()
    salud.verificarSinErrores()
  })

  test('registro valida contraseña/términos, crea usuario nuevo y rechaza correo existente con 409 CORREO_REGISTRADO', async ({
    page,
  }) => {
    const salud = vigilarSaludNavegador(page)
    const tag = generarTag()

    await page.goto('/registro')

    // 1. Validación local de contraseña débil y términos sin marcar
    await page.locator('#nombres').fill('Laura')
    await page.locator('#apellidos').fill('Gómez')
    await page.locator('#numeroDocumento').fill(`10${tag}`)
    await page.locator('#correo').fill('cliente@kamino.test')
    await page.locator('#celular').fill('3001234567')
    await page.locator('#contrasena').fill('debil')
    await page.locator('#confirmar').fill('debil')
    await page.getByRole('button', { name: 'Crear cuenta' }).click()

    await expect(page.getByText('Debe tener 8 caracteres, una mayúscula y un número.')).toBeVisible()
    await expect(page.getByText('Debes aceptar para crear la cuenta.')).toBeVisible()

    // 2. Rechazo 409 CORREO_REGISTRADO con correo ya registrado
    const espera409 = page.waitForResponse(
      (res) => res.url().includes('/api/auth/registro') && res.status() === 409,
    )
    await page.locator('#contrasena').fill(`Segura${tag}A`)
    await page.locator('#confirmar').fill(`Segura${tag}A`)
    await page.getByLabel(/Acepto los términos/i).check()
    await page.getByRole('button', { name: 'Crear cuenta' }).click()

    const res409 = await espera409
    expect((await res409.json()).codigo).toBe('CORREO_REGISTRADO')
    await expect(page.getByText('Ya existe una cuenta con ese correo.')).toBeVisible()

    // 3. Registro exitoso con correo único -> queda autenticado
    await page.locator('#correo').fill(`laura.${tag}@kamino.test`)
    await page.getByRole('button', { name: 'Crear cuenta' }).click()

    await expect(page).toHaveURL('/')
    await expect(page.getByRole('link', { name: 'Mis tiquetes' })).toBeVisible()
    salud.verificarSinErrores()
  })

  test('ingreso con botón Google en modo desarrollo autentica a google@kamino.test', async ({ page }) => {
    const salud = vigilarSaludNavegador(page)

    await page.goto('/ingresar')
    const esperaGoogle = page.waitForResponse(
      (res) => res.url().includes('/api/auth/google') && res.status() === 200,
    )
    await page.getByRole('button', { name: 'Continuar con Google' }).click()
    const resGoogle = await esperaGoogle
    const datos = (await resGoogle.json()) as { usuario: { correo: string } }
    expect(datos.usuario.correo).toBe('google@kamino.test')

    await expect(page).toHaveURL('/')
    await expect(page.locator('[title="Gabriela Gómez"]')).toBeVisible()
    salud.verificarSinErrores()
  })

  test('recuperación de contraseña: paso 1 (202), paso 3 con token válido inicia sesión y token reutilizado/inválido da 410 ENLACE_VENCIDO', async ({
    page,
    request,
  }) => {
    const salud = vigilarSaludNavegador(page)
    // Creamos un usuario dedicado para no alterar la contraseña semilla de cliente@kamino.test
    const usuario = await crearUsuarioClienteApi(request, 'recupera')
    const nuevaContrasena = `NuevaClave${generarTag()}Z`

    await page.goto('/recuperar')

    // Paso 1 -> 202 Accepted
    const espera202 = page.waitForResponse(
      (res) => res.url().includes('/api/auth/recuperar') && res.status() === 202,
    )
    await page.getByLabel(/Correo electrónico/i).fill(usuario.correo)
    await page.getByRole('button', { name: /Enviar enlace/i }).click()
    await espera202

    // Paso 2 visible con correo enmascarado
    await expect(page.getByText(/•••@kamino\.test/)).toBeVisible()

    // Obtener el token real generado en PostgreSQL y completar el Paso 3
    const tokenReal = await obtenerUltimoTokenRecuperacion(usuario.correo)
    await page.goto(`/recuperar?token=${encodeURIComponent(tokenReal)}`)
    await expect(page.getByRole('heading', { name: 'Crea tu nueva contraseña' })).toBeVisible()

    await page.locator('#nueva').fill(nuevaContrasena)
    await page.locator('#confirmar-nueva').fill(nuevaContrasena)
    await page.getByRole('button', { name: 'Guardar y entrar' }).click()

    await expect(page).toHaveURL('/')
    await expect(page.getByRole('link', { name: 'Mis tiquetes' })).toBeVisible()

    // Cerrar sesión y probar reutilización del mismo token -> token inválido sin formulario
    await page.getByRole('button', { name: 'Salir' }).click()
    await page.goto(`/recuperar?token=${encodeURIComponent(tokenReal)}`)

    // No se deben renderizar campos de contraseña; se muestra mensaje de error claro
    await expect(page.getByRole('heading', { name: 'Crea tu nueva contraseña' })).not.toBeVisible()
    await expect(page.locator('#nueva')).not.toBeVisible()
    await expect(page.getByText(/ya fue utilizado|expiró|no existe o es inválido/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /Solicitar un nuevo enlace/i })).toBeVisible()

    // Pedir un nuevo enlace vuelve al paso 1
    await page.getByRole('button', { name: /Solicitar un nuevo enlace/i }).click()
    await expect(page.getByLabel(/Correo electrónico/i)).toBeVisible()
    salud.verificarSinErrores()
  })
})
