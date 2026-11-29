import { useState } from "react";
import { Plus, Search, IndianRupee, CheckCircle2, Clock } from "lucide-react";
import { useFinance, type ClientPayment } from "../context/FinanceContext";

const money = (value: number) =>
  "\u20B9" + value.toLocaleString("en-IN");

export default function ClientPayments() {
  const {
    payments,
    transactions,
    addClient: createClient,
    recordClientPayment,
  } = useFinance();

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [client, setClient] = useState("");
  const [wedding, setWedding] = useState("");
  const [contract, setContract] = useState("");
  const [received, setReceived] = useState("");
  const [dueDate, setDueDate] = useState("");

  const today = new Date().toISOString().slice(0, 10);

  const getStatus = (p: ClientPayment) => {
    if (p.received >= p.contract) return "Paid";
    if (p.dueDate < today) return "Overdue";
    if (p.received > 0) return "Partial";
    return "Unpaid";
  };

  const filtered = payments.filter((p) =>
    `${p.client} ${p.wedding}`.toLowerCase().includes(search.toLowerCase())
  );

  const totalContract = payments.reduce((sum, p) => sum + p.contract, 0);
  const totalReceived = payments.reduce((sum, p) => sum + p.received, 0);
  const outstanding = totalContract - totalReceived;

  const handleAddClient = (e: React.FormEvent) => {
    e.preventDefault();

    const contractAmount = Number(contract);
    const receivedAmount = Number(received || 0);

    if (
      !client.trim() ||
      !wedding.trim() ||
      !dueDate ||
      !Number.isFinite(contractAmount) ||
      contractAmount <= 0 ||
      !Number.isFinite(receivedAmount) ||
      receivedAmount < 0 ||
      receivedAmount > contractAmount
    ) {
      alert("Please enter valid payment details. Received amount cannot exceed the contract.");
      return;
    }

    createClient({
      client: client.trim(),
      wedding: wedding.trim(),
      contract: contractAmount,
      received: receivedAmount,
      dueDate,
    });

    setClient("");
    setWedding("");
    setContract("");
    setReceived("");
    setDueDate("");
    setShowForm(false);
  };

  const recordPayment = (p: ClientPayment) => {
    const amount = Number(prompt(`Enter payment received from ${p.client}:`));

    if (!Number.isFinite(amount) || amount <= 0) return;

    if (amount > p.contract - p.received) {
      alert("Payment exceeds the outstanding balance.");
      return;
    }

    recordClientPayment(p.id, amount);
  };

  const recentTransactions = [...transactions].reverse();

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Client Payments</h2>
          <p className="mt-1 text-sm text-slate-500">
            Manage contracts, collections and outstanding balances.
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white"
        >
          <Plus size={18} /> Add Client
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Contract Value", value: totalContract, icon: IndianRupee },
          { label: "Total Received", value: totalReceived, icon: CheckCircle2 },
          { label: "Outstanding", value: outstanding, icon: Clock },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"
          >
            <div className="flex justify-between text-slate-500">
              <span className="text-sm">{card.label}</span>
              <card.icon size={20} />
            </div>
            <p className="mt-4 text-2xl font-bold">{money(card.value)}</p>
          </div>
        ))}
      </div>

      {showForm && (
        <form
          onSubmit={handleAddClient}
          className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:grid-cols-2"
        >
          <h3 className="font-bold sm:col-span-2">New Client Contract</h3>
          <input
            required
            placeholder="Client name"
            value={client}
            onChange={(e) => setClient(e.target.value)}
            className="rounded-xl border p-3"
          />
          <input
            required
            placeholder="Wedding name"
            value={wedding}
            onChange={(e) => setWedding(e.target.value)}
            className="rounded-xl border p-3"
          />
          <input
            required
            type="number"
            min="1"
            placeholder="Contract amount (₹)"
            value={contract}
            onChange={(e) => setContract(e.target.value)}
            className="rounded-xl border p-3"
          />
          <input
            type="number"
            min="0"
            placeholder="Initial amount received (₹)"
            value={received}
            onChange={(e) => setReceived(e.target.value)}
            className="rounded-xl border p-3"
          />
          <label className="text-sm text-slate-500">
            Next payment due date
            <input
              required
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1 w-full rounded-xl border p-3"
            />
          </label>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white"
            >
              Save Client
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border px-5 py-3"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="flex items-center gap-3 rounded-xl border bg-white px-4 py-3">
        <Search size={18} className="text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search clients or weddings..."
          className="w-full outline-none"
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
        <table className="w-full min-w-[750px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-400">
            <tr>
              <th className="p-4">Client / Wedding</th>
              <th className="p-4">Contract</th>
              <th className="p-4">Received</th>
              <th className="p-4">Outstanding</th>
              <th className="p-4">Due date</th>
              <th className="p-4">Status</th>
              <th className="p-4">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {filtered.map((p) => {
              const status = getStatus(p);
              const balance = p.contract - p.received;

              return (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="p-4">
                    <p className="font-semibold">{p.client}</p>
                    <p className="mt-1 text-xs text-slate-400">{p.wedding}</p>
                  </td>
                  <td className="p-4 font-medium">{money(p.contract)}</td>
                  <td className="p-4 text-emerald-600">{money(p.received)}</td>
                  <td className="p-4 font-semibold">{money(balance)}</td>
                  <td className="p-4 text-slate-500">{p.dueDate}</td>
                  <td className="p-4">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        status === "Paid"
                          ? "bg-emerald-50 text-emerald-600"
                          : status === "Overdue"
                            ? "bg-red-50 text-red-600"
                            : status === "Partial"
                              ? "bg-amber-50 text-amber-600"
                              : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {status}
                    </span>
                  </td>
                  <td className="p-4">
                    {balance > 0 ? (
                      <button
                        onClick={() => recordPayment(p)}
                        className="font-semibold text-indigo-600 hover:underline"
                      >
                        Record payment
                      </button>
                    ) : (
                      <span className="flex items-center gap-1 text-emerald-600">
                        <CheckCircle2 size={15} /> Complete
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="p-8 text-center text-slate-400">No clients found.</p>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div className="border-b p-5">
          <h3 className="font-bold">Recent Payment Transactions</h3>
          <p className="mt-1 text-xs text-slate-500">
            Individual payments recorded against client contracts.
          </p>
        </div>
        {recentTransactions.length > 0 ? (
          <div className="divide-y">
            {recentTransactions.slice(0, 8).map((transaction) => (
              <div
                key={transaction.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div>
                  <p className="font-semibold">{transaction.client}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {transaction.wedding} · {transaction.date}
                  </p>
                </div>
                <p className="font-semibold text-emerald-600">
                  +{money(transaction.amount)}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="p-6 text-sm text-slate-400">
            No payment transactions recorded yet.
          </p>
        )}
      </div>

      <p className="text-xs text-slate-400">
        Finance data is shared across connected pages and saved in this browser.
      </p>
    </div>
  );
}
