import { useState } from "react";
import {
  Plus, Search, Wallet, ReceiptText,
  CheckCircle, Clock, AlertCircle
} from "lucide-react";
import { useFinance, type Expense } from "../context/FinanceContext";

const formatCurrency = (value: number) =>
  "\u20B9" + value.toLocaleString("en-IN");

export default function Expenses() {
  const {
    expenses,
    addExpense: createExpense,
    approveExpense,
  } = useFinance();

  const [search, setSearch] = useState("");

  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

  const approvedExpenses = expenses
    .filter(e => e.status === "Approved")
    .reduce((sum, e) => sum + e.amount, 0);

  const billableExpenses = expenses
    .filter(e => e.billable && e.status === "Approved")
    .reduce((sum, e) => sum + e.amount, 0);

  const nonBillableExpenses = expenses
    .filter(e => !e.billable && e.status === "Approved")
    .reduce((sum, e) => sum + e.amount, 0);

  const addExpense = () => {
    const title = prompt("Enter expense name:");
    if (!title?.trim()) return;

    const wedding = prompt("Enter wedding name:");
    if (!wedding?.trim()) return;

    const category = prompt(
      "Enter category (Catering, Decoration, Logistics, Transport, Other):"
    );
    if (!category?.trim()) return;

    const amountInput = prompt("Enter expense amount:");
    const amount = Number(amountInput);

    if (!amountInput || !Number.isFinite(amount) || amount <= 0) {
      alert("Please enter a valid amount.");
      return;
    }

    const billableInput = prompt("Billable to client? Enter yes or no:");

    if (
      !billableInput ||
      !["yes", "no"].includes(billableInput.toLowerCase())
    ) {
      alert("Please enter yes or no.");
      return;
    }

    const newExpense: Omit<Expense, "id"> = {
      title: title.trim(),
      wedding: wedding.trim(),
      category: category.trim(),
      amount,
      date: new Date().toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
      billable: billableInput.toLowerCase() === "yes",
      includedInVendorInvoice: false,
      status: "Pending",
    };

    createExpense(newExpense);
  };

  const filteredExpenses = expenses.filter(e =>
    `${e.title} ${e.wedding} ${e.category}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const cards = [
    { title: "Total Expenses", value: totalExpenses, icon: Wallet },
    { title: "Approved Expenses", value: approvedExpenses, icon: CheckCircle },
    { title: "Billable Expenses", value: billableExpenses, icon: ReceiptText },
    { title: "Non-Billable Expenses", value: nonBillableExpenses, icon: AlertCircle },
  ];

  return (
    <div className="p-5 md:p-9">
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Additional Expenses</h2>
          <p className="mt-1 text-slate-500">
            Track unexpected costs and additional wedding expenses.
          </p>
        </div>
        <button
          onClick={addExpense}
          className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700"
        >
          <Plus size={19} /> Add Expense
        </button>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(card => (
          <div key={card.title} className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">{card.title}</p>
              <card.icon size={23} className="text-indigo-600" />
            </div>
            <p className="mt-5 text-2xl font-bold text-slate-900">
              {formatCurrency(card.value)}
            </p>
          </div>
        ))}
      </div>

      <div className="mb-6 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800">
        <Clock size={22} />
        <div>
          <p className="font-semibold">Expense approval workflow</p>
          <p className="text-sm">
            New expenses remain pending until approved. Only approved expenses count toward approved financial totals.
          </p>
        </div>
      </div>

      <div className="mb-6 flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <Search size={20} className="text-slate-400" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search expense, category or wedding..."
          className="w-full bg-transparent outline-none"
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[850px] text-left">
          <thead className="bg-slate-50 text-sm text-slate-500">
            <tr>
              <th className="px-6 py-5">Expense / Wedding</th>
              <th className="px-6 py-5">Category</th>
              <th className="px-6 py-5">Date</th>
              <th className="px-6 py-5">Amount</th>
              <th className="px-6 py-5">Billing</th>
              <th className="px-6 py-5">Status</th>
              <th className="px-6 py-5">Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredExpenses.map(expense => (
              <tr key={expense.id} className="border-t border-slate-100">
                <td className="px-6 py-5">
                  <p className="font-semibold text-slate-900">{expense.title}</p>
                  <p className="mt-1 text-sm text-slate-400">{expense.wedding}</p>
                </td>
                <td className="px-6 py-5 text-slate-600">{expense.category}</td>
                <td className="px-6 py-5 text-slate-600">{expense.date}</td>
                <td className="px-6 py-5 font-semibold text-slate-900">
                  {formatCurrency(expense.amount)}
                </td>
                <td className="px-6 py-5">
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    expense.billable
                      ? "bg-indigo-50 text-indigo-700"
                      : "bg-slate-100 text-slate-600"
                  }`}>
                    {expense.billable ? "Billable" : "Non-billable"}
                  </span>
                </td>
                <td className="px-6 py-5">
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    expense.status === "Approved"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}>
                    {expense.status}
                  </span>
                </td>
                <td className="px-6 py-5">
                  {expense.status === "Pending" ? (
                    <button
                      onClick={() => approveExpense(expense.id)}
                      className="font-semibold text-indigo-600 hover:text-indigo-800"
                    >
                      Approve
                    </button>
                  ) : (
                    <span className="text-sm text-slate-400">Completed</span>
                  )}
                </td>
              </tr>
            ))}
            {filteredExpenses.length === 0 && (
              <tr>
                <td colSpan={7} className="px-6 py-10 text-center text-slate-400">
                  No expenses found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-8 text-sm text-slate-400">
        Expense data is shared across finance pages and saved in this browser.
      </p>
    </div>
  );
}
