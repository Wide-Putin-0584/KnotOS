import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useParams } from 'react-router-dom'
import { getWedding } from '../features/crm/service'
import { formatDateIST } from '../lib/dates'
import { AppError } from '../lib/errors'
import type { Wedding } from '../types/domain'

export interface WeddingOutletContext {
  wedding: Wedding
  reloadWedding: () => Promise<void>
}

export default function WeddingLayout() {
  const { weddingId } = useParams()
  const [wedding, setWedding] = useState<Wedding | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reloadWedding = useCallback(async () => {
    if (!weddingId) {
      setWedding(null)
      setError('Missing wedding identifier.')
      setLoading(false)
      return
    }
    try {
      setError('')
      const row = await getWedding(weddingId)
      setWedding(row)
    } catch (err) {
      setWedding(null)
      setError(err instanceof AppError ? err.message : 'Unable to load wedding.')
    } finally {
      setLoading(false)
    }
  }, [weddingId])

  useEffect(() => {
    setLoading(true)
    void reloadWedding()
  }, [reloadWedding])

  if (loading) {
    return (
      <section className="card">
        <p>Loading wedding workspace…</p>
      </section>
    )
  }

  if (error || !wedding) {
    return (
      <section className="card space-y-3">
        <h1>Wedding unavailable</h1>
        <p role="alert">{error || 'Wedding record could not be found.'}</p>
        <Link to="/weddings">← Return to Wedding studio</Link>
      </section>
    )
  }

  const tabs = [
    { path: '', label: 'Overview' },
    { path: 'agreement', label: 'Agreement' },
    { path: 'tasks', label: 'Tasks' },
    { path: 'vendors', label: 'Vendors' },
    { path: 'live', label: 'Live' },
    { path: 'finance', label: 'Finance' },
    { path: 'guests', label: 'Guests' },
  ]

  return (
    <>
      <Link to="/weddings">← Wedding studio</Link>
      <h1>{wedding.couple_name}</h1>
      <p>
        {wedding.city} · {formatDateIST(wedding.start_date)} – {formatDateIST(wedding.end_date)} ·{' '}
        {wedding.package === 'full_service' ? 'Full service' : 'Day-of'} ·{' '}
        <span className="capitalize">{wedding.status}</span>
      </p>
      <nav className="tabs" aria-label="Wedding sections">
        {tabs.map((tab) => (
          <NavLink end={tab.path === ''} key={tab.path} to={tab.path || '.'}>
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet context={{ wedding, reloadWedding } satisfies WeddingOutletContext} />
    </>
  )
}
