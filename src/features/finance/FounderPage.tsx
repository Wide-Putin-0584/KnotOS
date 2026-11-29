import { Link } from 'react-router-dom'
import { useDemo } from '../../lib/demo'
import { balances, money } from './ledger'

export default function FounderPage() {
  const { weddings } = useDemo()
  const rows = weddings.map(w => ({w,...balances(w)}))
  const sum = (key: 'revenue'|'cost'|'profit'|'outstanding') => rows.reduce((a,r) => a+r[key],0)
  return <section className="space-y-6"><header><h1>Agency profitability</h1><p>Signed contract values and selected vendor costs across {rows.length} weddings.</p></header>
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{([['Signed revenue','revenue'],['Committed vendor costs','cost'],['Projected gross profit','profit'],['Client receivables','outstanding']] as const).map(([label,key]) => <div className="card" key={key}><small>{label}</small><h2>{money(sum(key))}</h2></div>)}</div>
  <div className="card overflow-x-auto"><h2>Wedding performance</h2><table><thead><tr><th>Wedding</th><th>Revenue</th><th>Vendor costs</th><th>Gross profit</th><th>Margin</th></tr></thead><tbody>{rows.map(({w,revenue,cost,profit}) => <tr key={w.id}><td><Link to={'/weddings/'+w.id+'/finance'}>{w.couple}</Link><p>{w.city} · {w.date}</p></td><td>{money(revenue)}</td><td>{money(cost)}</td><td>{money(profit)}</td><td>{revenue ? Math.round(profit/revenue*100)+'%' : '—'}</td></tr>)}</tbody></table></div></section>
}
