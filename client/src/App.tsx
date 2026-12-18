import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { SessionProvider } from './context/SessionContext'
import { Layout } from './components/Layout'
import { EventsHome } from './pages/EventsHome'
import { EventCenter } from './pages/EventCenter'
import { EventRegister } from './pages/EventRegister'
import { PaddockSummary } from './pages/PaddockSummary'
import { TeamsPage } from './pages/TeamsPage'
import { RaceControl } from './pages/RaceControl'

export default function App() {
  return (
    <SessionProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<EventsHome />} />
            <Route path="/paddock" element={<PaddockSummary />} />
            <Route path="/teams" element={<TeamsPage />} />
            <Route path="/events/:id" element={<EventCenter />} />
            <Route path="/events/:id/register" element={<EventRegister />} />
            <Route path="/control" element={<RaceControl />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </SessionProvider>
  )
}
