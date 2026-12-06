import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";

import Navbar from "./components/Navbar";
import { MotoRentEntradaOverlay } from "./components/MotoRentEntradaOverlay";
import { TransitionProvider, useAppTransition } from "./components/SessionTransitionOverlay";
import { ToastProvider } from "./components/UiFeedback";
import ProtectedRoute from "./components/ProtectedRoute";
import RoleRoute from "./components/RoleRoute";
import Home from "./pages/Home/Home";

// Code-splitting por ruta (reduce drásticamente el bundle inicial)
const Login = lazy(() => import("./pages/Login/Login"));
const Register = lazy(() => import("./pages/Register/Register"));
const Dashboard = lazy(() => import("./pages/Dashboard/dashboard"));
const Motos = lazy(() => import("./pages/Motos/Motos"));
const Perfil = lazy(() => import("./pages/perfil/perfil"));
const PerfilPublico = lazy(() => import("./pages/PerfilPublico/PerfilPublico"));
const Configuracion = lazy(() => import("./pages/Configuracion/Configuracion"));
const Rentas = lazy(() => import("./pages/Rentas/rentas"));
const PublicarMoto = lazy(() => import("./pages/Publicarmoto/publicarmoto"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword/ResetPassword"));
const VerificarCorreo = lazy(() => import("./pages/VerificarCorreo/VerificarCorreo"));
const VerificarRenter = lazy(() => import("./pages/Renter/VerificarRenter"));
const VerificarOwner = lazy(() => import("./pages/Owner/VerificarOwner"));

function RouteFallback() {
  return (
    <div
      style={{
        minHeight: "55vh",
        display: "grid",
        placeItems: "center",
        color: "var(--text-muted)",
        fontSize: "14px",
        fontWeight: 600,
      }}
      role="status"
      aria-live="polite"
    >
      Cargando vista...
    </div>
  );
}

function EntradaDiariaBridge() {
  const { headerLogoRef } = useAppTransition();
  return <MotoRentEntradaOverlay targetRef={headerLogoRef} />;
}

function App() {
  return (
    <ToastProvider>
      <TransitionProvider>
        <BrowserRouter>
          <a href="#contenido-principal" className="skip-link">
            Saltar al contenido principal
          </a>

          <Navbar />
          <EntradaDiariaBridge />

          <div id="contenido-principal" tabIndex={-1}>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/motos" element={<Motos />} />
                <Route path="/usuario/:id" element={<PerfilPublico />} />
                <Route path="/recuperar-password" element={<ForgotPassword />} />
                <Route path="/reset-password/:token" element={<ResetPassword />} />
                <Route path="/verificar-correo/:token" element={<VerificarCorreo />} />

                {/* Rutas protegidas: requieren sesión iniciada (token JWT válido) */}
                <Route element={<ProtectedRoute />}>
                  <Route path="/perfil" element={<Perfil />} />
                  <Route path="/configuracion" element={<Configuracion />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/contrato" element={<Navigate to="/rentas" replace />} />
                  <Route path="/verificar-renter" element={<VerificarRenter />} />
                  <Route path="/verificar-owner" element={<VerificarOwner />} />

                  {/* Rutas restringidas por rol verificado */}
                  <Route
                    element={
                      <RoleRoute
                        rolesPermitidos={["RENTER", "OWNER", "ADMIN"]}
                        tipoRequerido="renter"
                      />
                    }
                  >
                    <Route path="/rentas" element={<Rentas />} />
                  </Route>

                  <Route
                    element={
                      <RoleRoute
                        rolesPermitidos={["OWNER", "ADMIN"]}
                        tipoRequerido="owner"
                      />
                    }
                  >
                    <Route path="/publicarmoto" element={<PublicarMoto />} />
                  </Route>
                </Route>
              </Routes>
            </Suspense>
          </div>
        </BrowserRouter>
      </TransitionProvider>
    </ToastProvider>
  );
}

export default App;
