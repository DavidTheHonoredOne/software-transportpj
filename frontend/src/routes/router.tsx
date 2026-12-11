import { createBrowserRouter, Navigate } from 'react-router'
import { DisenoPrincipal } from '@/components/layout/DisenoPrincipal'
import { RaizSesion } from './IrAIngresar'
import { RequiereSesion } from './RequiereSesion'
import { RequiereAdmin } from './RequiereAdmin'
import { SoloInvitados } from './SoloInvitados'
import { NoEncontrado } from './NoEncontrado'
import { AdminConductores } from '@/features/admin/paginas/AdminConductores'
import { AdminBuses } from '@/features/admin/paginas/AdminBuses'
import { AdminRutas } from '@/features/admin/paginas/AdminRutas'
import { AdminViajes } from '@/features/admin/paginas/AdminViajes'
import { AdminProgramarViaje } from '@/features/admin/paginas/AdminProgramarViaje'
import { Ingresar } from '@/features/auth/paginas/Ingresar'
import { Registro } from '@/features/auth/paginas/Registro'
import { RecuperarContrasena } from '@/features/auth/paginas/RecuperarContrasena'
import { Inicio } from '@/features/viajes/paginas/Inicio'
import { Resultados } from '@/features/viajes/paginas/Resultados'
import { SillasPasajeros } from '@/features/compra/paginas/SillasPasajeros'
import { Pago } from '@/features/compra/paginas/Pago'
import { PagoAprobado } from '@/features/compra/paginas/PagoAprobado'
import { MisTiquetes } from '@/features/tiquetes/paginas/MisTiquetes'
import { DetalleCompra } from '@/features/tiquetes/paginas/DetalleCompra'
import { PagoRespuesta } from '@/pages/PagoRespuesta'
import { VerificarTiquete } from '@/pages/VerificarTiquete'

export const router = createBrowserRouter([
  {
    element: <RaizSesion />,
    children: [
      // Ingresar y Crear cuenta: pantalla dividida, sin encabezado.
      {
        element: <SoloInvitados />,
        children: [
          { path: '/ingresar', element: <Ingresar /> },
          { path: '/registro', element: <Registro /> },
        ],
      },
      {
        element: <DisenoPrincipal />,
        children: [
          { index: true, element: <Inicio /> },
          { path: '/viajes', element: <Resultados /> },
          { path: '/recuperar', element: <RecuperarContrasena /> },
          { path: '/verificar-tiquete', element: <VerificarTiquete /> },
          {
            element: <RequiereSesion />,
            children: [
              { path: '/compra/:viajeId', element: <SillasPasajeros /> },
              { path: '/compra/:viajeId/pago', element: <Pago /> },
              { path: '/compra/confirmacion/:compraId', element: <PagoAprobado /> },
              { path: '/pago/respuesta', element: <PagoRespuesta /> },
              { path: '/mis-tiquetes', element: <MisTiquetes /> },
              { path: '/mis-tiquetes/:compraId', element: <DetalleCompra /> },
            ],
          },
          { path: '*', element: <NoEncontrado /> },
        ],
      },
      {
        path: '/admin',
        element: <RequiereAdmin />,
        children: [
          { index: true, element: <Navigate to="/admin/rutas" replace /> },
          { path: 'rutas', element: <AdminRutas /> },
          { path: 'viajes', element: <AdminViajes /> },
          { path: 'viajes/programar', element: <AdminProgramarViaje /> },
          { path: 'buses', element: <AdminBuses /> },
          { path: 'conductores', element: <AdminConductores /> },
          // Ruta vieja: los enlaces guardados siguen funcionando.
          { path: 'flota', element: <Navigate to="/admin/buses" replace /> },
        ],
      },
    ],
  },
])
