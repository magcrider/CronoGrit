import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom'
import { SessionProvider } from './context/SessionContext'
import { PlatformLayout } from './components/PlatformLayout'
import { ChampionshipLayout } from './components/ChampionshipLayout'
import { PlatformHome } from './pages/PlatformHome'
import { AuthPage } from './pages/AuthPage'
import { SuperAdminConsole } from './pages/SuperAdminConsole'
import { ChampionshipHome } from './pages/ChampionshipHome'
import { PaddockSummary } from './pages/PaddockSummary'
import { TeamsPage } from './pages/TeamsPage'
import { EventCenter } from './pages/EventCenter'
import { EventRegister } from './pages/EventRegister'
import { RaceControl } from './pages/RaceControl'

function PlatformShell() {
  return (
    <PlatformLayout>
      <Outlet />
    </PlatformLayout>
  )
}

function ChampionshipShell() {
  return (
    <ChampionshipLayout>
      <Outlet />
    </ChampionshipLayout>
  )
}

export default function App() {
  return (
    <SessionProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<PlatformShell />}>
            <Route path="/" element={<PlatformHome />} />
            <Route path="/login" element={<AuthPage />} />
            <Route path="/register" element={<AuthPage />} />
            <Route path="/admin" element={<SuperAdminConsole />} />
          </Route>

          <Route path="/:slug" element={<ChampionshipShell />}>
            <Route index element={<ChampionshipHome />} />
            <Route path="standings" element={<PaddockSummary />} />
            <Route path="teams" element={<TeamsPage />} />
            <Route path="events/:eventId" element={<EventCenter />} />
            <Route path="events/:eventId/register" element={<EventRegister />} />
            <Route path="control" element={<RaceControl />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </SessionProvider>
  )
}
