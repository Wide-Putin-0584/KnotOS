import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CheckSquare, Search } from 'lucide-react'
import {
  AlertBanner,
  Badge,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingSkeleton,
  Select,
  StatCard,
} from '../../components/ui'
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

  if (loading) return <LoadingSkeleton rows={6} label="Loading planning checklist" />
  if (loadError) {
    return (
      <ErrorState
        message={loadError}
        onRetry={() => {
          setLoading(true)
          void loadAll()
        }}
      />
    )
  }

  const pct = counts.total > 0 ? Math.round((counts.done / counts.total) * 100) : 0

  return (
    <section className="space-y-6">
      {tasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare size={20} />}
          title="Checklist not generated yet"
          description="Confirming the wedding with the signed agreement and 30% booking deposit automatically creates all 30 planning tasks."
          action={
            <div className="flex flex-wrap gap-3 text-sm">
              <Link to={`/weddings/${weddingId}/agreement`} className="font-semibold text-[#6F4E37] no-underline hover:underline">
                Review agreement →
              </Link>
              <Link to={`/weddings/${weddingId}`} className="font-semibold text-[#6F4E37] no-underline hover:underline">
                Go to overview →
              </Link>
            </div>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Done" value={`${counts.done} / ${counts.total}`} pill={`${pct}%`} />
            <StatCard label="In Progress" value={counts.inProgress} />
            <StatCard label="Blocked" value={counts.blocked} tone={counts.blocked > 0 ? 'alert' : 'default'} />
            <StatCard label="Overdue" value={counts.overdue} tone={counts.overdue > 0 ? 'alert' : 'default'} />
          </div>

          <Card className="space-y-3 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#615349]">
              <span>Checklist completion</span>
              <span className="tabular-nums">{counts.done} of {counts.total} tasks completed</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E6E0F0]">
              <div
                className="h-full rounded-full bg-[#6F4E37] transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </Card>

          <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Search task">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-3 top-3 text-[#615349]" />
                <Input
                  type="search"
                  className="pl-8"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Key (T01) or title"
                />
              </div>
            </Field>

            <Field label="Status">
              <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}>
                <option value="all">All statuses</option>
                {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((s) => (
                  <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                ))}
              </Select>
            </Field>

            <Field label="Category">
              <Select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as (typeof CATEGORIES)[number])}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c === 'all' ? 'All categories' : c.charAt(0).toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Owner">
              <Select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)}>
                <option value="all">All staff</option>
                {staffList.map((member) => (
                  <option key={member.id} value={member.id}>{member.display_name}</option>
                ))}
              </Select>
            </Field>
          </Card>

          {actionError && <AlertBanner tone="danger">{actionError}</AlertBanner>}

          {filtered.length === 0 ? (
            <EmptyState
              title="No tasks match the current filters"
              description="Reset status, category, or owner filters to inspect the checklist."
            />
          ) : (
            <DataTable headers={['Key', 'Task', 'Category', 'Owner', 'Due Date (IST)', 'Status']}>
              {filtered.map((task) => {
                const isOverdue = task.due_on < today && task.status !== 'done'
                const busy = savingId === task.id
                return (
                  <tr key={task.id} className="hover:bg-[#FAF9F7]">
                    <td className="px-4 py-3 font-mono text-xs text-[#615349]">{task.template_key}</td>
                    <td className="px-4 py-3">
                      <div className={task.status === 'done' ? 'line-through text-[#615349]' : 'font-medium text-[#29211C]'}>
                        {task.title}
                      </div>
                      {isOverdue && (
                        <div className="mt-1">
                          <Badge tone="danger">Overdue ({formatDateIST(task.due_on)})</Badge>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="neutral">{task.category}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Select
                        aria-label={`Owner for ${task.title}`}
                        disabled={busy}
                        value={task.owner_id}
                        className="min-w-[140px]"
                        onChange={(e) => void handlePatch(task.id, { owner_id: e.target.value })}
                      >
                        {staffList.map((member) => (
                          <option key={member.id} value={member.id}>{member.display_name}</option>
                        ))}
                      </Select>
                    </td>
                    <td className="px-4 py-3">
                      <Input
                        aria-label={`Due date for ${task.title}`}
                        type="date"
                        disabled={busy}
                        value={task.due_on}
                        className="min-w-[145px]"
                        onChange={(e) => {
                          if (e.target.value) {
                            void handlePatch(task.id, { due_on: e.target.value })
                          }
                        }}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Select
                        aria-label={`Status for ${task.title}`}
                        disabled={busy}
                        value={task.status}
                        className="min-w-[130px]"
                        onChange={(e) => void handlePatch(task.id, { status: e.target.value as TaskStatus })}
                      >
                        {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((s) => (
                          <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                        ))}
                      </Select>
                    </td>
                  </tr>
                )
              })}
            </DataTable>
          )}
        </>
      )}
    </section>
  )
}
