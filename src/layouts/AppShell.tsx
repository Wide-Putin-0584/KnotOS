import { Link, NavLink, Outlet } from 'react-router-dom'
import { ChartNoAxesCombined, Flower2, PanelsTopLeft } from 'lucide-react'

export default function AppShell() {
  return (
    <div className="agency">
      <aside>
        <Link className="brand" to="/">
          <Flower2 /> KnotOS
        </Link>
        <small>THE ROYAL KNOT</small>
        <nav>
          <NavLink to="/weddings">
            <PanelsTopLeft />
            Wedding studio
          </NavLink>
          <NavLink to="/founder">
            <ChartNoAxesCombined />
            Profitability
          </NavLink>
        </nav>
        <p>Jaipur · Udaipur</p>
      </aside>
      <div className="desk">
        <header>
          Agency workspace <span>Supabase connected · Staff workspace</span>
        </header>
        <main>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
