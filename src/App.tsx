import { ReportsPage } from './pages/ReportsPage'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Shell } from './components/Shell'
import { Skeleton } from './components/ui'

const MarketSectionPage = lazy(() => import('./pages/MarketSectionPage').then((m) => ({ default: m.MarketSectionPage })))
const BreadthPage = lazy(() => import('./pages/BreadthPage').then((m) => ({ default: m.BreadthPage })))
const GroupsPage = lazy(() => import('./pages/GroupsPage').then((m) => ({ default: m.GroupsPage })))
const SharedPortfolioPage = lazy(() => import('./pages/SharedPortfolioPage').then((m) => ({ default: m.SharedPortfolioPage })))
const PortfolioLabPage = lazy(() => import('./pages/PortfolioLabPage').then((m) => ({ default: m.PortfolioLabPage })))
const PortfoliosPage = lazy(() => import('./pages/PortfoliosPage').then((m) => ({ default: m.PortfoliosPage })))
const StrategyLabPage = lazy(() => import('./pages/StrategyLabPage').then((m) => ({ default: m.StrategyLabPage })))
const SymbolsPage = lazy(() => import('./pages/SymbolsPage').then((m) => ({ default: m.SymbolsPage })))
const SymbolsIndex = lazy(() => import('./pages/SymbolsPage').then((m) => ({ default: m.SymbolsIndex })))
const RelativeStrengthPage = lazy(() => import('./pages/RelativeStrengthPage').then((m) => ({ default: m.RelativeStrengthPage })))
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })))
const NotesPage = lazy(() => import('./pages/NotesPage').then((m) => ({ default: m.NotesPage })))
const OptionsPage = lazy(() => import('./pages/OptionsPage').then((m) => ({ default: m.OptionsPage })))

const client = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5 * 60_000, refetchOnWindowFocus: false, retry: 1 },
  },
})

export default function App() {
  return (
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <Shell>
          <Suspense fallback={<Skeleton className="h-[480px]" />}>
          <Routes>
            <Route path="/" element={<Navigate to="/mercados/indices" replace />} />
            <Route path="/mercados" element={<Navigate to="/mercados/indices" replace />} />
            <Route path="/mercados/:tab" element={<MarketSectionPage />} />
            <Route path="/indices" element={<Navigate to="/mercados/indices" replace />} />
            <Route path="/materias-primas" element={<Navigate to="/mercados/materias-primas" replace />} />
            <Route path="/divisas-bonos" element={<Navigate to="/mercados/divisas-bonos" replace />} />
            <Route path="/amplitud" element={<BreadthPage />} />
            <Route path="/grupos" element={<GroupsPage />} />
            <Route path="/opciones" element={<OptionsPage />} />
            <Route path="/simbolos" element={<SymbolsIndex />} />
            <Route path="/simbolos/:key" element={<SymbolsPage />} />
            <Route path="/fuerza-relativa" element={<RelativeStrengthPage />} />
            <Route path="/informes" element={<ReportsPage />} />
            <Route path="/notas" element={<NotesPage />} />
            <Route path="/portfolio/:runId?" element={<SharedPortfolioPage />} />
            <Route path="/carteras" element={<PortfoliosPage />} />
            <Route path="/strategy-lab/carteras/:runId?" element={<PortfolioLabPage />} />
            <Route path="/strategy-lab" element={<StrategyLabPage />} />
            <Route path="/sistema" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/mercados/indices" replace />} />
          </Routes>
          </Suspense>
        </Shell>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
