import type { ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { AppDataProvider } from './data/AppData';
import { LangProvider, useT } from './i18n';
import { Spinner } from './components/ui';
import { LoginScreen } from './screens/LoginScreen';
import { MaalScreen } from './screens/MaalScreen';
import { EntryScreen } from './screens/EntryScreen';
import { ReportScreen } from './screens/ReportScreen';
import { MoreScreen } from './screens/MoreScreen';
import { LotDetailScreen } from './screens/LotDetailScreen';
import { LotFormScreen } from './screens/LotFormScreen';
import { HazriScreen } from './screens/HazriScreen';
import { StaffScreen } from './screens/StaffScreen';
import { DesignScreen } from './screens/DesignScreen';
import { RatesScreen } from './screens/RatesScreen';
import { KharchiScreen } from './screens/KharchiScreen';
import { HisabScreen } from './screens/HisabScreen';
import { UsersScreen } from './screens/UsersScreen';
import { BackupScreen } from './screens/BackupScreen';
import { PasswordScreen } from './screens/PasswordScreen';

/** Sirf admin ke screens. Data to rules se bhi protected hai, ye dusri deewar hai. */
function AdminRoute({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth();
  return isAdmin ? <>{children}</> : <Navigate to="/" replace />;
}

function Inner() {
  const { appUser, loading } = useAuth();
  const t = useT();

  if (loading) {
    return (
      <div className="app">
        <div className="topbar"><h1>{t('app.name')}</h1></div>
        <Spinner />
      </div>
    );
  }

  if (!appUser) return <LoginScreen />;

  return (
    <AppDataProvider>
      <Routes>
        <Route path="/" element={<MaalScreen />} />
        <Route path="/entry" element={<EntryScreen />} />
        <Route path="/report" element={<ReportScreen />} />
        <Route path="/more" element={<MoreScreen />} />
        <Route path="/lot/:id" element={<LotDetailScreen />} />
        <Route path="/lot-form" element={<LotFormScreen />} />
        <Route path="/lot-form/:id" element={<LotFormScreen />} />
        <Route path="/hazri" element={<HazriScreen />} />
        <Route path="/password" element={<PasswordScreen />} />

        <Route path="/staff" element={<AdminRoute><StaffScreen /></AdminRoute>} />
        <Route path="/design" element={<AdminRoute><DesignScreen /></AdminRoute>} />
        <Route path="/rates" element={<AdminRoute><RatesScreen /></AdminRoute>} />
        <Route path="/kharchi" element={<AdminRoute><KharchiScreen /></AdminRoute>} />
        <Route path="/hisab" element={<AdminRoute><HisabScreen /></AdminRoute>} />
        <Route path="/users" element={<AdminRoute><UsersScreen /></AdminRoute>} />
        <Route path="/backup" element={<AdminRoute><BackupScreen /></AdminRoute>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppDataProvider>
  );
}

export default function App() {
  return (
    <LangProvider>
      <AuthProvider>
        <HashRouter>
          <Inner />
        </HashRouter>
      </AuthProvider>
    </LangProvider>
  );
}
