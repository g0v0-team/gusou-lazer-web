import { Suspense, lazy } from 'react';
import { BrowserRouter, MemoryRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import ScrollToTop from './components/ScrollToTop';
import Layout from './components/Layout/Layout';
import HomePage from './views/HomePage';

// 除首页外按需懒加载，显著降低 Worker 冷启动与常规 SSR CPU 消耗
const LoginPage = lazy(() => import('./views/LoginPage'));
const RegisterPage = lazy(() => import('./views/RegisterPage'));
const PasswordResetPage = lazy(() => import('./views/PasswordResetPage'));
const UserPage = lazy(() => import('./views/UserPage'));
const SettingsPage = lazy(() => import('./views/SettingsPage'));
const RankingsPage = lazy(() => import('./views/RankingsPage'));
const TeamsPage = lazy(() => import('./views/TeamsPage'));
const CreateTeamPage = lazy(() => import('./views/CreateTeamPage'));
const TeamDetailPage = lazy(() => import('./views/TeamDetailPage'));
const HowToJoinPage = lazy(() => import('./views/HowToJoinPage'));
const BeatmapPage = lazy(() => import('./views/BeatmapPage'));
const BeatmapsetsPage = lazy(() => import('./views/BeatmapsetsPage'));
const ScorePage = lazy(() => import('./views/ScorePage'));
const RoomEventsPage = lazy(() => import('./views/RoomEventsPage'));
const OAuthAuthorizePage = lazy(() => import('./views/OAuthAuthorizePage'));
const ClientVerificationPage = lazy(() => import('./views/ClientVerificationPage'));

interface AppProps {
  router?: 'browser' | 'static';
  basename?: string;
  location?: string;
}

function App({ router = 'browser', basename, location = '/' }: AppProps) {
  const { t } = useTranslation();
  const routes = (
    <>
      <ScrollToTop />
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
            <Route path="password-reset" element={<PasswordResetPage />} />
            <Route path="users/:userId" element={<UserPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="rankings" element={<RankingsPage />} />
            <Route path="teams" element={<TeamsPage />} />
            <Route path="teams/create" element={<CreateTeamPage />} />
            <Route path="teams/:teamId" element={<TeamDetailPage />} />
            <Route path="teams/:teamId/edit" element={<CreateTeamPage />} />
            <Route path="how-to-join" element={<HowToJoinPage />} />
            <Route path="beatmaps/:beatmapId" element={<BeatmapPage />} />
            <Route path="beatmapsets/:beatmapsetId" element={<BeatmapPage />} />
            <Route path="beatmapsets" element={<BeatmapsetsPage />} />
            <Route path="beatmaps" element={<Navigate to="/beatmapsets" replace />} />
            <Route path="scores/:scoreId" element={<ScorePage />} />
            <Route path="multiplayer/rooms/:roomId/events" element={<RoomEventsPage />} />
            <Route path="oauth/authorize" element={<OAuthAuthorizePage />} />
            <Route path="client-verifications/create" element={<ClientVerificationPage />} />
            <Route
              path="*"
              element={
                <div className="flex items-center justify-center h-screen">
                  <h1 className="text-2xl font-bold">{t('app.notFound')}</h1>
                </div>
              }
            />
          </Route>
        </Routes>
      </Suspense>
    </>
  );

  return router === 'browser' ? (
    <BrowserRouter basename={basename}>{routes}</BrowserRouter>
  ) : (
    <MemoryRouter basename={basename} initialEntries={[location]}>
      {routes}
    </MemoryRouter>
  );
}

export default App;
