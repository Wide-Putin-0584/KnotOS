import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './AuthProvider'
import RequireStaff from './RequireStaff'
import AppShell from '../layouts/AppShell'
import WeddingLayout from '../layouts/WeddingLayout'
import LoginPage from '../features/auth/LoginPage'
import SetupPage from '../features/auth/SetupPage'
import WeddingsPage from '../features/crm/WeddingsPage'
import WeddingOverviewPage from '../features/crm/WeddingOverviewPage'
import AgreementPage from '../features/crm/AgreementPage'
import SignPage from '../features/crm/SignPage'
import TasksPage from '../features/crm/TasksPage'
import VendorsPage from '../features/vendors/VendorsPage'
import QuoteComparePage from '../features/vendors/QuoteComparePage'
import LivePage from '../features/vendors/LivePage'
import FinancePage from '../features/finance/FinancePage'
import FounderPage from '../features/finance/FounderPage'
import GuestsPage from '../features/guests/GuestsPage'
import RsvpPage from '../features/guests/RsvpPage'

export default function AppRouter() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/setup" element={<SetupPage />} />
        <Route path="/sign/:token" element={<SignPage />} />
        <Route path="/rsvp/:token" element={<RsvpPage />} />
        <Route element={<RequireStaff />}>
          <Route element={<AppShell />}>
            <Route index element={<Navigate to="/weddings" replace />} />
            <Route path="/weddings" element={<WeddingsPage />} />
            <Route path="/weddings/:weddingId" element={<WeddingLayout />}>
              <Route index element={<WeddingOverviewPage />} />
              <Route path="agreement" element={<AgreementPage />} />
              <Route path="tasks" element={<TasksPage />} />
              <Route path="vendors" element={<VendorsPage />} />
              <Route path="vendors/:slotId" element={<QuoteComparePage />} />
              <Route path="live" element={<LivePage />} />
              <Route path="finance" element={<FinancePage />} />
              <Route path="guests" element={<GuestsPage />} />
            </Route>
            <Route path="/founder" element={<FounderPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  )
}
