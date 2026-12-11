import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { DayRollover } from './components/DayRollover'
import { useLiveToday } from './hooks/useLiveToday'
import { Shell } from './components/Shell'
import { StoreProvider } from './context/store'
import { ActivityImportPage } from './pages/ActivityImportPage'
import { AddPage } from './pages/AddPage'
import { CopyPage } from './pages/CopyPage'
import { EntryPage } from './pages/EntryPage'
import { FoodFormPage } from './pages/FoodFormPage'
import { FoodPage } from './pages/FoodPage'
import { HistoryPage } from './pages/HistoryPage'
import { ScanPage } from './pages/ScanPage'
import { SettingsPage } from './pages/SettingsPage'
import { BreakdownPage } from './pages/BreakdownPage'
import { ExerciseHistoryPage } from './pages/ExerciseHistoryPage'
import { TemplatesPage } from './pages/TemplatesPage'
import { TodayPage } from './pages/TodayPage'
import { WorkoutDayPage } from './pages/WorkoutDayPage'

function PlateRoutes() {
  const today = useLiveToday()
  return (
    <>
      <DayRollover today={today} />
      <Shell>
        <Routes>
            <Route path="/" element={<TodayPage />} />
            <Route path="/day/:date" element={<TodayPage />} />
            <Route path="/breakdown/:date/:nutrient" element={<BreakdownPage />} />
            <Route path="/activity" element={<ActivityImportPage />} />
            <Route path="/add/:date/:meal" element={<AddPage />} />
            <Route path="/scan/:date/:meal" element={<ScanPage />} />
            <Route path="/copy/:date/:meal" element={<CopyPage />} />
            <Route path="/food/new/:date/:meal" element={<FoodFormPage />} />
            <Route path="/food/:id/edit/:date/:meal" element={<FoodFormPage />} />
            <Route path="/food/:id/:date/:meal" element={<FoodPage />} />
            <Route path="/entry/:id" element={<EntryPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/workout/:date" element={<WorkoutDayPage />} />
            <Route path="/workouts/templates" element={<TemplatesPage />} />
            <Route path="/workouts/templates/:id" element={<TemplatesPage />} />
            <Route path="/workouts/exercise/:name" element={<ExerciseHistoryPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Shell>
    </>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <HashRouter>
        <PlateRoutes />
      </HashRouter>
    </StoreProvider>
  )
}
