import {
  TrendingUp, TrendingDown, Wallet, IndianRupee,
  ArrowUpRight, ArrowDownRight
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis,
  Tooltip, CartesianGrid, Legend
} from "recharts";
import { useFinance } from "../context/FinanceContext";

const formatCurrency = (value: number) =>
  "\u20B9" + value.toLocaleString("en-IN");

type WeddingSummary = {
  name: string;
  revenue: number;
  received: number;
  vendorCosts: number;
  otherExpenses: number;
};

export default function ProfitLoss() {
  const { payments, invoices, expenses } = useFinance();

  // Build wedding-wise financial data from the shared finance store.
  const weddingMap = new Map<string, WeddingSummary>();

  const getWedding = (name: string): WeddingSummary => {
    if (!weddingMap.has(name)) {
      weddingMap.set(name, {
        name,
        revenue: 0,
        received: 0,
        vendorCosts: 0,
        otherExpenses: 0,
      });
    }

    return weddingMap.get(name)!;
  };

  // Client contracts contribute to revenue.
  payments.forEach(payment => {
    const wedding = getWedding(payment.wedding);
    wedding.revenue += payment.contract;
    wedding.received += payment.received;
  });

  // Vendor invoice amounts contribute to vendor costs.
  invoices.forEach(invoice => {
    const wedding = getWedding(invoice.wedding);
    wedding.vendorCosts += invoice.invoice;
  });

  // Only approved expenses count.
  // Expenses already included in vendor invoices are excluded to prevent duplication.
  expenses.forEach(expense => {
    if (
      expense.status === "Approved" &&
      !expense.includedInVendorInvoice
    ) {
      const wedding = getWedding(expense.wedding);
      wedding.otherExpenses += expense.amount;
    }
  });

  const weddings = Array.from(weddingMap.values());

  const totalRevenue = weddings.reduce(
    (sum, wedding) => sum + wedding.revenue, 0
  );

  const totalReceived = weddings.reduce(
    (sum, wedding) => sum + wedding.received, 0
  );

  const totalVendorCosts = weddings.reduce(
    (sum, wedding) => sum + wedding.vendorCosts, 0
  );

  const totalOtherExpenses = weddings.reduce(
    (sum, wedding) => sum + wedding.otherExpenses, 0
  );

  const totalExpenses = totalVendorCosts + totalOtherExpenses;
  const netProfit = totalRevenue - totalExpenses;

  const profitMargin = totalRevenue > 0
    ? (netProfit / totalRevenue) * 100
    : 0;

  const outstanding = weddings.reduce(
    (sum, wedding) => sum + Math.max(0, wedding.revenue - wedding.received),
    0
  );

  const chartData = weddings.map(wedding => ({
    name: wedding.name.replace(" Wedding", ""),
    revenue: wedding.revenue,
    expenses: wedding.vendorCosts + wedding.otherExpenses,
  }));

  const cards = [
    {
      title: "Total Revenue",
      value: totalRevenue,
      icon: TrendingUp,
      color: "text-emerald-600",
      bg: "bg-emerald-50"
    },
    {
      title: "Total Expenses",
      value: totalExpenses,
      icon: TrendingDown,
      color: "text-rose-600",
      bg: "bg-rose-50"
    },
    {
      title: "Net Profit",
      value: netProfit,
      icon: Wallet,
      color: "text-indigo-600",
      bg: "bg-indigo-50"
    },
    {
      title: "Profit Margin",
      value: profitMargin,
      icon: IndianRupee,
      color: "text-violet-600",
      bg: "bg-violet-50",
      percentage: true
    }
  ];

  return (
    <div className="p-5 md:p-9">
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-slate-900">Profit & Loss</h2>
        <p className="mt-1 text-slate-500">
          Monitor wedding profitability and overall financial performance.
        </p>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(card => (
          <div key={card.title} className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">{card.title}</p>
              <div className={`rounded-xl p-2 ${card.bg}`}>
                <card.icon size={22} className={card.color} />
              </div>
            </div>
            <p className="mt-5 text-2xl font-bold text-slate-900">
              {card.percentage
                ? `${card.value.toFixed(1)}%`
                : formatCurrency(card.value)}
            </p>
          </div>
        ))}
      </div>

      <div className="mb-8 grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-50 p-3">
              <ArrowUpRight className="text-emerald-600" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Client Payments Received</p>
              <p className="mt-1 text-xl font-bold">
                {formatCurrency(totalReceived)}
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm text-slate-500">
            Actual money collected from clients.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-amber-50 p-3">
              <ArrowDownRight className="text-amber-600" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Outstanding Client Payments</p>
              <p className="mt-1 text-xl font-bold">
                {formatCurrency(outstanding)}
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm text-slate-500">
            Contract revenue that has not yet been collected.
          </p>
        </div>
      </div>

      <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="mb-1 text-lg font-bold text-slate-900">
          Revenue vs Expenses
        </h3>
        <p className="mb-6 text-sm text-slate-500">
          Financial performance calculated from actual wedding records.
        </p>

        <div className="h-80 w-full">
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" />
                <YAxis tickFormatter={(value) => `₹${value / 100000}L`} />
                <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                <Legend />
                <Bar dataKey="revenue" name="Revenue" fill="#6366f1" radius={[5, 5, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#f59e0b" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-slate-400">
              No wedding financial data available yet.
            </div>
          )}
        </div>
      </div>

      <div className="mb-8 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <div className="p-6">
          <h3 className="text-lg font-bold text-slate-900">
            Wedding-wise Profitability
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Compare revenue, costs and profit for each wedding.
          </p>
        </div>

        <table className="w-full min-w-[850px] text-left">
          <thead className="bg-slate-50 text-sm text-slate-500">
            <tr>
              <th className="px-6 py-4">Wedding</th>
              <th className="px-6 py-4">Revenue</th>
              <th className="px-6 py-4">Vendor Costs</th>
              <th className="px-6 py-4">Other Expenses</th>
              <th className="px-6 py-4">Net Profit</th>
              <th className="px-6 py-4">Margin</th>
            </tr>
          </thead>
          <tbody>
            {weddings.map(wedding => {
              const weddingExpenses =
                wedding.vendorCosts + wedding.otherExpenses;

              const profit = wedding.revenue - weddingExpenses;

              const margin = wedding.revenue > 0
                ? (profit / wedding.revenue) * 100
                : 0;

              return (
                <tr key={wedding.name} className="border-t border-slate-100">
                  <td className="px-6 py-5 font-semibold text-slate-900">
                    {wedding.name}
                  </td>
                  <td className="px-6 py-5">
                    {formatCurrency(wedding.revenue)}
                  </td>
                  <td className="px-6 py-5">
                    {formatCurrency(wedding.vendorCosts)}
                  </td>
                  <td className="px-6 py-5">
                    {formatCurrency(wedding.otherExpenses)}
                  </td>
                  <td className={`px-6 py-5 font-bold ${
                    profit >= 0 ? "text-emerald-600" : "text-rose-600"
                  }`}>
                    {formatCurrency(profit)}
                  </td>
                  <td className="px-6 py-5 font-semibold">
                    {margin.toFixed(1)}%
                  </td>
                </tr>
              );
            })}

            {weddings.length === 0 && (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-slate-400">
                  No wedding records available yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-5">
        <h3 className="font-semibold text-indigo-900">
          Financial calculation
        </h3>
        <p className="mt-2 text-sm text-indigo-800">
          Net Profit = Total Revenue − (Vendor Costs + Other Expenses)
        </p>
        <p className="mt-2 text-sm text-indigo-800">
          Profit Margin = (Net Profit ÷ Total Revenue) × 100
        </p>
        <p className="mt-3 text-xs text-indigo-600">
          Revenue uses client contract amounts. Vendor costs use invoice amounts.
          Only approved additional expenses are included. Expenses already
          included in vendor invoices are excluded to prevent double-counting.
          Billable extras are not treated as revenue until added to a client bill.
        </p>
      </div>

      <p className="mt-6 text-sm text-slate-400">
        Financial figures are calculated from shared finance data and saved in this browser.
      </p>
    </div>
  );
}
