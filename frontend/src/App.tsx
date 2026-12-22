import { Route, Routes } from 'react-router'
import FrameRate from './components/FrameRate'
import Header from './components/Header'
import Demo from './pages/Demo'
import Home from './pages/Home'
import { text } from './text'
import StageProvider from './world/Stage'

/** Add `?stats` to the address to see the frame rate, on every page until you reload. */
const showsStats = new URLSearchParams(location.search).has('stats')

export default function App() {
  return (
    <StageProvider>
      <a
        href="#content"
        className="fixed top-3 left-3 z-30 -translate-y-20 bg-white px-4 py-3 text-ink focus:translate-y-0"
      >
        {text.skipToContent}
      </a>
      <Header />
      {showsStats && <FrameRate />}
      <main id="content">
        <Routes>
          <Route path="/demo/:raceId?" element={<Demo />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
    </StageProvider>
  )
}
