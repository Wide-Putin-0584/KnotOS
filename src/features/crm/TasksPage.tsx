import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatDateIST, todayIST } from '../../lib/dates'
import { AppError } from '../../lib/errors'
import type { Staff, Task, TaskStatus } from '../../types/domain'
import { listStaff, listTasks, updateTask } from './service'

const STATUS_LABELS: Record<TaskStatus, string> = {
  to_plan: 'To plan',
  in_progress: 'In progress',
  blocked: 'Blocked',
  done: 'Done',
}

const CATEGORIES = ['all', 'planning', 'venue', 'design', 'vendors', 'guests', 'event', 'closure'] as const

export default function TasksPage() {
  const { weddingId } = useParams()

  const [tasks, setTasks] = useState<Task[]>([])
  const [staffList, setStaffList] = useState<Staff[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all')
  const [categoryFilter, setCategoryFilter] = useState<(typeof CATEGORIES)[number]>('all')
  const [ownerFilter, setOwnerFilter] = useState<string>('all')

  const [savingId, setSavingId] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')

  const loadAll = useCallback(async () => {
    if (!weddingId) return
    try {
      setLoadError('')
      const [taskRows, staffRows] = await Promise.all([listTasks(weddingId), listStaff()])
      setTasks(taskRows)
      setStaffList(staffRows)
    } catch (err) {
      setLoadError(err instanceof AppError ? err.message : 'Unable to load planning tasks.')
    } finally {
      setLoading(false)
    }
  }, [weddingId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const today = todayIST()

  const counts = useMemo(() => {
    let done = 0
    let inProgress = 0
    let blocked = 0
    let overdue = 0
    for (const t of tasks) {
      if (t.status === 'done') done += 1
      else {
        if (t.status === 'in_progress') inProgress += 1
        if (t.status === 'blocked') blocked += 1
        if (t.due_on < today) overdue += 1
      }
    }
    return { done, inProgress, blocked, overdue, total: tasks.length }
  }, [tasks, today])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return tasks.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false
      if (ownerFilter !== 'all' && t.owner_id !== ownerFilter) return false
      if (q && !t.title.toLowerCase().includes(q) && !t.template_key.toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [tasks, statusFilter, categoryFilter, ownerFilter, search])

  async function handlePatch(
    taskId: string,
    patch: Partial<Pick<Task, 'status' | 'owner_id' | 'due_on'>>,
  ) {
    if (!weddingId) return
    setActionError('')
    try {
      setSavingId(taskId)
      await updateTask(weddingId, taskId, patch)
      const fresh = await listTasks(weddingId)
      setTasks(fresh)
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to update task.')
    } finally {
      setSavingId(null)
    }
  }

  if (loading) {
    return (
      <section className="card">
        <p>Loading planning checklist…</p>
      </section>
    )
  }

  if (loadError) {
    return (
      <section className="card space-y-3">
        <p role="alert" className="text-red-700">{loadError}</p>
        <button type="button" onClick={() => { setLoading(true); void loadAll() }}>
          Retry
        </button>
      </section>
    )
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1>Planning checklist</h1>
        {tasks.length > 0 && (
          <span className="text-sm">
            <strong>{counts.done}</strong> of {counts.total} completed
          </span>
        )}
      </header>

      {tasks.length === 0 ? (
        <div className="card space-y-2">
          <h2>Checklist not generated yet</h2>
          <p className="text-sm">
            Confirming the wedding with the signed agreement and 30% booking deposit automatically creates all 30
            planning tasks.
          </p>
          <p className="text-sm">
            <Link to={`/weddings/${weddingId}/agreement`}>Review agreement →</Link> ·{' '}
            <Link to={`/weddings/${weddingId}`}>Go to overview →</Link>
          </p>
        </div>
      ) : (
        <>
          <div className="card space-y-3">
            <div className="grid gap-3 sm:grid-cols-4 text-sm">
              <div><span className="opacity-70">Done</span><div className="text-lg font-semibold">{counts.done} / {counts.total}</div></div>
              <div><span className="opacity-70">In progress</span><div className="text-lg font-semibold">{counts.inProgress}</div></div>
              <div><span className="opacity-70">Blocked</span><div className="text-lg font-semibold">{counts.blocked}</div></div>
              <div><span className="opacity-70">Overdue</span><div className="text-lg font-semibold">{counts.overdue}</div></div>
            </div>
            <progress className="w-full" value={counts.done} max={counts.total} />
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex-1 min-w-[200px]">
              Search task
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Key (T01) or title"
              />
            </label>

            <label>
              Status
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}
              >
                <option value="all">All statuses</option>
                {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((s) => (
                  <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                ))}
              </select>
            </label>

            <label>
              Category
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as (typeof CATEGORIES)[number])}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c === 'all' ? 'All categories' : c.charAt(0).toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Owner
              <select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)}>
                <option value="all">All staff</option>
                {staffList.map((member) => (
                  <option key={member.id} value={member.id}>{member.display_name}</option>
                ))}
              </select>
            </label>
          </div>

          {actionError && <p role="alert" className="text-sm text-red-700">{actionError}</p>}

          <div className="card overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Task</th>
                  <th>Category</th>
                  <th>Owner</th>
                  <th>Due date (IST)</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((task) => {
                  const isOverdue = task.due_on < today && task.status !== 'done'
                  const busy = savingId === task.id
                  return (
                    <tr key={task.id}>
                      <td className="font-mono text-xs">{task.template_key}</td>
                      <td>
                        <div className={task.status === 'done' ? 'line-through opacity-60' : ''}>
                          {task.title}
                        </div>
                        {isOverdue && (
                          <span className="text-xs font-medium text-amber-800">
                            Overdue ({formatDateIST(task.due_on)})
                          </span>
                        )}
                      </td>
                      <td className="capitalize text-sm">{task.category}</td>
                      <td>
                        <select
                          aria-label={`Owner for ${task.title}`}
                          disabled={busy}
                          value={task.owner_id}
                          onChange={(e) => void handlePatch(task.id, { owner_id: e.target.value })}
                        >
                          {staffList.map((member) => (
                            <option key={member.id} value={member.id}>{member.display_name}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          aria-label={`Due date for ${task.title}`}
                          type="date"
                          disabled={busy}
                          value={task.due_on}
                          onChange={(e) => {
                            if (e.target.value) {
                              void handlePatch(task.id, { due_on: e.target.value })
                            }
                          }}
                        />
                      </td>
                      <td>
                        <select
                          aria-label={`Status for ${task.title}`}
                          disabled={busy}
                          value={task.status}
                          onChange={(e) => void handlePatch(task.id, { status: e.target.value as TaskStatus })}
                        >
                          {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((s) => (
                            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {filtered.length === 0 && (
              <p className="py-4 text-sm opacity-75">No tasks match the current filters.</p>
            )}
          </div>
        </>
      )}
    </section>
  )
}
