import { Cloud } from 'lucide-react'
import { NavLink, Route, Routes } from 'react-router-dom'
import Compare from './pages/Compare.jsx'
import Home from './pages/Home.jsx'
import HowWeDecide from './pages/HowWeDecide.jsx'
import Scenario from './pages/Scenario.jsx'

function NotFound() {
  return (
    <div className="card">
      <h1>Page not found</h1>
      <p>That page does not exist. Go back to the <NavLink to="/">calculator</NavLink>.</p>
    </div>
  )
}

export default function App() {
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand"><Cloud size={22} aria-hidden="true" /> CloudWise</NavLink>
          <nav>
            <NavLink to="/" end>Calculator</NavLink>
            <NavLink to="/compare">Compare</NavLink>
            <NavLink to="/how-we-decide">How we decide</NavLink>
          </nav>
        </div>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/scenario/:id" element={<Scenario />} />
          <Route path="/compare" element={<Compare />} />
          <Route path="/how-we-decide" element={<HowWeDecide />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </>
  )
}
