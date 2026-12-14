import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';

import Header from './components/Header';
import Footer from './components/Footer';
import PrototypeBanner from './components/PrototypeBanner';
import TilteeChat from './components/tiltee/TilteeChat';
import { RequireAuth } from './app/RequireAuth';

import LandingPage from './pages/LandingPage';
import LoginPage from './pages/auth/LoginPage';
import VerifyPage from './pages/auth/VerifyPage';
import RegisterPage from './pages/auth/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import PricesPage from './pages/prices/PricesPage';
import StrategiesPage from './pages/StrategiesPage';
import NewsListPage from './pages/NewsListPage';
import NewsArticlePage from './pages/NewsArticlePage';
import SettingsPage from './pages/SettingsPage';
import AboutPage from './pages/AboutPage';
import ContactPage from './pages/ContactPage';

function LegacyArticleRedirect() {
  const { articleId } = useParams();
  return <Navigate to={`/news/${articleId}`} replace />;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  return (
    <div className="flex flex-col min-h-screen bg-canvas">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:p-2 focus:bg-surface focus:rounded">
        Skip to content
      </a>
      <ScrollToTop />
      <PrototypeBanner />
      <Header />
      <main id="main" className="flex-grow">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login/verify" element={<VerifyPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
          <Route path="/news" element={<NewsListPage />} />
          <Route path="/news/:articleId" element={<NewsArticlePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/prices" element={<RequireAuth><PricesPage /></RequireAuth>} />
          <Route path="/strategies" element={<RequireAuth><StrategiesPage /></RequireAuth>} />
          <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
          {/* old addresses */}
          <Route path="/dashboard/news" element={<Navigate to="/news" replace />} />
          <Route path="/dashboard/news/:articleId" element={<LegacyArticleRedirect />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Footer />
      <TilteeChat />
    </div>
  );
}
