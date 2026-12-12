import { Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import Navbar from './Navbar'
import Footer from './Footer'
import SupportChatWidget from './SupportChatWidget'

export default function Layout() {
  const location = useLocation()
  const isLanding = location.pathname === '/'
  const isCodeWorkspace = /^\/dashboard\/figma\/[^/]+\/codegen$/.test(location.pathname)

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main className={`flex-1 ${isLanding ? '' : 'pt-16 sm:pt-20'}`}>
        <AnimatePresence mode="wait">
          <Outlet key={location.pathname} />
        </AnimatePresence>
      </main>
      {!isLanding && !isCodeWorkspace && <Footer />}
      <SupportChatWidget />
    </div>
  )
}
