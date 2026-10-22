import { Suspense, lazy, useEffect } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import Header from './components/Header.jsx'
import Footer from './components/Footer.jsx'
import Toast from './components/Toast.jsx'
import Home from './pages/Home.jsx'
import Brands from './pages/Brands.jsx'
import BrandStore from './pages/BrandStore.jsx'
import Shop from './pages/Shop.jsx'
import ProductDetail from './pages/ProductDetail.jsx'
import Cart from './pages/Cart.jsx'
import OrderConfirmation from './pages/OrderConfirmation.jsx'
import Account from './pages/Account.jsx'
import BecomePartner from './pages/BecomePartner.jsx'
import InfoPage from './pages/InfoPage.jsx'
import NotFound from './pages/NotFound.jsx'
import Login from './pages/Login.jsx'
import RequireAuth from './components/RequireAuth.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { PageLoader } from './components/ui.jsx'
import { t } from './i18n/core.js'

const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard.jsx'))
const BrandDashboard = lazy(() => import('./pages/brand/BrandDashboard.jsx'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[90] focus:bg-ink focus:px-4 focus:py-2 focus:text-bone">
        {t('nav.skip')}
      </a>
      <Header />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}

export default function App() {
  const { pathname } = useLocation()
  return (
    <>
      <ScrollToTop />
      <ErrorBoundary resetKey={pathname}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="brands" element={<Brands />} />
          <Route path="brands/:brandId" element={<BrandStore />} />
          <Route path="shop" element={<Shop />} />
          <Route path="product/:productId" element={<ProductDetail />} />
          <Route path="cart" element={<Cart />} />
          {/* online checkout is retired: orders are sent to each brand on WhatsApp from the bag */}
          <Route path="checkout" element={<Navigate to="/cart" replace />} />
          <Route path="order/:orderId" element={<OrderConfirmation />} />
          <Route path="account" element={<RequireAuth><Account /></RequireAuth>} />
          <Route path="login" element={<Login />} />
          <Route path="become-a-partner" element={<BecomePartner />} />
          <Route path="info/:slug" element={<InfoPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="admin/*" element={<RequireAuth role="admin"><Suspense fallback={<PageLoader />}><AdminDashboard /></Suspense></RequireAuth>} />
        <Route path="brand-dashboard/*" element={<RequireAuth role="brand"><Suspense fallback={<PageLoader />}><BrandDashboard /></Suspense></RequireAuth>} />
      </Routes>
      </ErrorBoundary>
      <Toast />
    </>
  )
}
