import { useState } from "react";
import { useAuth } from "./features/auth/context/AuthContext";
import { useFinance } from "./features/finance/context/FinanceContext";
import ClientPayments from "./features/finance/pages/ClientPayments";
import VendorInvoices from "./features/finance/pages/VendorInvoices";
import Expenses from "./features/finance/pages/Expenses";
import ProfitLoss from "./features/finance/pages/ProfitLoss";
import {
  LayoutDashboard, Wallet, ReceiptText, TrendingUp,
  Users, Bell, Search, Plus, ArrowUpRight,
  ArrowDownRight, CalendarDays, ChevronDown,
  CircleDollarSign, CreditCard, LogOut
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis,
  YAxis, Tooltip, CartesianGrid
} from "recharts";

const formatCurrency = (value: number) =>
  "\u20B9" + value.toLocaleString("en-IN");

function App() {
  const [activePage, setActivePage] = useState("Overview");
  const { payments, transactions, invoices, expenses } = useFinance();
  const { signOut } = useAuth();

  const totalRevenue = payments.reduce((s, p) => s + p.contract, 0);
  const totalReceived = payments.reduce((s, p) => s + p.received, 0);
  const outstanding = totalRevenue - totalReceived;

  const vendorCosts = invoices.reduce((s, i) => s + i.invoice, 0);
  const otherExpenses = expenses
    .filter(e => e.status === "Approved" && !e.includedInVendorInvoice)
    .reduce((s, e) => s + e.amount, 0);

  const totalExpenses = vendorCosts + otherExpenses;
  const netProfit = totalRevenue - totalExpenses;

  const collectionPercent = totalRevenue > 0
    ? Math.round(totalReceived / totalRevenue * 100)
    : 0;

  const weddings = [...new Set(payments.map(p => p.wedding))];

  const chartData = weddings.map(wedding => ({
    wedding: wedding.replace(" Wedding", ""),
    revenue: payments.filter(p => p.wedding === wedding)
      .reduce((s, p) => s + p.contract, 0),
    expenses:
      invoices.filter(i => i.wedding === wedding)
        .reduce((s, i) => s + i.invoice, 0) +
      expenses.filter(e =>
        e.wedding === wedding &&
        e.status === "Approved" &&
        !e.includedInVendorInvoice
      ).reduce((s, e) => s + e.amount, 0)
  }));

  const recentTransactions = [
    ...transactions.map(t => ({
      id: `payment-${t.id}`,
      name: t.client,
      type: "Client payment",
      date: t.date,
      amount: t.amount,
      status: "Received"
    })),
    ...invoices.map(i => ({
      id: `invoice-${i.id}`,
      name: i.vendor,
      type: "Vendor invoice",
      date: i.dueDate,
      amount: -i.invoice,
      status: i.advance >= i.invoice ? "Paid" : "Pending"
    })),
    ...expenses.map(e => ({
      id: `expense-${e.id}`,
      name: e.title,
      type: "Expense",
      date: e.date,
      amount: -e.amount,
      status: e.status
    }))
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
   .slice(0, 6);
  return (
    <div className="min-h-screen bg-[#f7f8fc] text-slate-800">
      <aside className="fixed left-0 top-0 hidden h-screen w-64 border-r border-slate-200 bg-white px-5 py-7 lg:block">
        <div className="mb-12 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-xl font-bold text-white">K</div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">KnotOS</h1>
            <p className="text-xs text-slate-400">Wedding Management</p>
          </div>
        </div>

        <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-400">Workspace</p>
        <nav className="space-y-2">
          {[
            { name: "Overview", icon: LayoutDashboard },
            { name: "Client Payments", icon: Wallet },
            { name: "Vendor Invoices", icon: ReceiptText },
            { name: "Expenses", icon: CreditCard },
            { name: "Profit & Loss", icon: TrendingUp },
          ].map(({ name, icon: Icon }) => (
            <button
              key={name}
              onClick={() => setActivePage(name)}
              className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left ${
                activePage === name
                  ? "bg-indigo-50 font-semibold text-indigo-700"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Icon size={19} /> {name}
            </button>
          ))}
        </nav>

        <div className="absolute bottom-7 left-5 right-5 rounded-2xl bg-indigo-50 p-4">
          <p className="font-semibold text-indigo-900">Finance Module</p>
          <p className="mt-1 text-xs text-indigo-600">Member 3 Â· KnotOS Team</p>
        </div>
      </aside>

      <main className="lg:ml-64">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-5 md:px-9">
          <div>
            <p className="text-sm text-slate-400">Workspace / Finance</p>
            <h2 className="mt-1 text-xl font-bold">Finance Overview</h2>
          </div>
          <div className="flex items-center gap-3">
            <button className="rounded-xl border border-slate-200 p-2.5 text-slate-500"><Search size={19}/></button>
            <button className="relative rounded-xl border border-slate-200 p-2.5 text-slate-500">
              <Bell size={19}/>
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500"/>
            </button>
            <div className="flex items-center gap-2 border-l border-slate-200 pl-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700">A</div>
              <div className="hidden sm:block">
                <p className="text-sm font-semibold">Finance Admin</p>
                <p className="text-xs text-slate-400">Administrator</p>
              </div>
              <button
                onClick={() => void signOut()}
                className="ml-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-600"
                title="Sign out"
              >
                <LogOut size={16} />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>

        {activePage === "Profit & Loss" ? (
          <ProfitLoss />
        ) : activePage === "Expenses" ? (
          <Expenses />
        ) : activePage === "Vendor Invoices" ? (
          <VendorInvoices />
        ) : activePage === "Client Payments" ? (
          <ClientPayments />
        ) : activePage === "Overview" ? (
        <div className="p-5 md:p-9">
          <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-2xl font-bold tracking-tight">Good morning!</h3>
              <p className="mt-1 text-sm text-slate-500">Here's what's happening with your finances.</p>
            </div>
            <button className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-200 hover:bg-indigo-700">
              <Plus size={18}/> Add Transaction
            </button>
          </div>

          <div className="mb-6 flex items-center gap-2 text-sm text-slate-500">
            <CalendarDays size={16}/>
            <span>November 2026</span>
            <ChevronDown size={15}/>
            <span className="ml-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-600">Live Finance Data</span>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Total Revenue", value: formatCurrency(totalRevenue), change: "+12.8%", icon: CircleDollarSign, positive: true },
              { label: "Total Expenses", value: formatCurrency(totalExpenses), change: "+8.2%", icon: Wallet, positive: false },
              { label: "Net Profit", value: formatCurrency(netProfit), change: "+18.4%", icon: TrendingUp, positive: true },
              { label: "Outstanding", value: formatCurrency(outstanding), change: "12 pending", icon: Users, positive: false },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-500">{item.label}</p>
                  <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600"><item.icon size={20}/></div>
                </div>
                <h3 className="mt-5 text-2xl font-bold tracking-tight">{item.value}</h3>
                <p className="mt-2 flex items-center gap-1 text-xs text-slate-400">
                  {item.positive ? <ArrowUpRight size={15} className="text-emerald-500"/> : <ArrowDownRight size={15} className="text-amber-500"/>}
                  <span className={item.positive ? "font-semibold text-emerald-600" : "font-semibold text-amber-600"}>{item.change}</span>
                  {item.positive ? "vs last month" : ""}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-7 grid gap-6 xl:grid-cols-3">
            <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm xl:col-span-2">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold">Revenue & Expenses</h3>
                  <p className="mt-1 text-xs text-slate-400">Wedding-wise financial performance</p>
                </div>
                <div className="flex gap-4 text-xs">
                  <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-indigo-500"/> Revenue</span>
                  <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-orange-400"/> Expenses</span>
                </div>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#6366f1" stopOpacity={0.2}/>
                        <stop offset="100%" stopColor="#6366f1" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#fb923c" stopOpacity={0.15}/>
                        <stop offset="100%" stopColor="#fb923c" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f5"/>
                    <XAxis dataKey="wedding" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: "#94a3b8"}}/>
                    <YAxis axisLine={false} tickLine={false} tick={{fontSize: 11, fill: "#94a3b8"}} tickFormatter={(v) => `â‚¹${v/1000}k`}/>
                    <Tooltip formatter={(value) => formatCurrency(Number(value))}/>
                    <Area type="monotone" dataKey="revenue" stroke="#6366f1" strokeWidth={3} fill="url(#revenueFill)"/>
                    <Area type="monotone" dataKey="expenses" stroke="#fb923c" strokeWidth={3} fill="url(#expenseFill)"/>
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <h3 className="font-bold">Payment Summary</h3>
              <p className="mt-1 text-xs text-slate-400">Current collection status</p>
              <div className="my-7 text-center">
                <div className="mx-auto flex h-36 w-36 flex-col items-center justify-center rounded-full border-[12px] border-indigo-100">
                  <span className="text-2xl font-bold">{collectionPercent}%</span>
                  <span className="text-xs text-slate-400">Collected</span>
                </div>
              </div>
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-500">Received</span>
                  <span className="font-semibold">{formatCurrency(totalReceived)}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100"><div className="h-2 w-[{collectionPercent}%] rounded-full bg-indigo-500"/></div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-500">Outstanding</span>
                  <span className="font-semibold">{formatCurrency(outstanding)}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100"><div className="h-2 w-[24%] rounded-full bg-orange-400"/></div>
              </div>
            </section>
          </div>

          <section className="mt-7 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div>
                <h3 className="font-bold">Recent Transactions</h3>
                <p className="mt-1 text-xs text-slate-400">Latest financial activity</p>
              </div>
              <button className="text-sm font-semibold text-indigo-600">View all</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-4 font-medium">Description</th>
                    <th className="px-5 py-4 font-medium">Type</th>
                    <th className="px-5 py-4 font-medium">Date</th>
                    <th className="px-5 py-4 font-medium">Amount</th>
                    <th className="px-5 py-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentTransactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4 font-semibold">{t.name}</td>
                      <td className="px-5 py-4 text-slate-500">{t.type}</td>
                      <td className="px-5 py-4 text-slate-500">{t.date}</td>
                      <td className={`px-5 py-4 font-semibold ${t.amount > 0 ? "text-emerald-600" : "text-slate-700"}`}>
                        {t.amount > 0 ? "+" : "-"}{formatCurrency(Math.abs(t.amount))}
                      </td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-3 py-1 text-xs font-medium ${t.status === "Received" || t.status === "Paid" ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"}`}>{t.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <p className="mt-8 text-center text-xs text-slate-400">KnotOS Finance Â· Demo interface Â· Data shown is illustrative</p>
        </div>
        ) : (
          <div className="p-5 md:p-9">
            <h2 className="text-2xl font-bold">{activePage}</h2>
            <p className="mt-2 text-slate-500">This section is coming soon.</p>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;













