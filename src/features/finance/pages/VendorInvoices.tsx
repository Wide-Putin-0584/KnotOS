import { useState } from "react";
import {
  Plus, Search, ReceiptText,
  AlertTriangle, CheckCircle2, Clock
} from "lucide-react";
import { useFinance, type VendorInvoice } from "../context/FinanceContext";

const money = (amount: number) =>
  "\u20B9" + amount.toLocaleString("en-IN");

export default function VendorInvoices() {
  const { invoices, addInvoice: createInvoice } = useFinance();
  const [search, setSearch] = useState("");

  const totalInvoice = invoices.reduce((sum, item) => sum + item.invoice, 0);
  const totalAdvance = invoices.reduce((sum, item) => sum + item.advance, 0);
  const totalPending = invoices.reduce(
    (sum, item) => sum + Math.max(0, item.invoice - item.advance), 0
  );
  const extraAmount = invoices.reduce(
    (sum, item) => sum + Math.max(0, item.invoice - item.quotation), 0
  );

  const filtered = invoices.filter(item =>
    item.vendor.toLowerCase().includes(search.toLowerCase()) ||
    item.wedding.toLowerCase().includes(search.toLowerCase())
  );

  const addInvoice = () => {
    const vendor = prompt("Enter vendor name:");
    if (!vendor?.trim()) return;

    const wedding = prompt("Enter wedding name:");
    if (!wedding?.trim()) return;

    const quotation = Number(prompt("Enter accepted quotation amount:"));
    if (!Number.isFinite(quotation) || quotation <= 0) {
      alert("Enter a valid quotation amount.");
      return;
    }

    const invoice = Number(prompt("Enter final invoice amount:"));
    if (!Number.isFinite(invoice) || invoice <= 0) {
      alert("Enter a valid invoice amount.");
      return;
    }

    const advance = Number(prompt("Enter advance already paid:", "0"));
    if (!Number.isFinite(advance) || advance < 0 || advance > invoice) {
      alert("Enter a valid advance amount.");
      return;
    }

    const newInvoice: Omit<VendorInvoice, "id"> = {
      vendor: vendor.trim(),
      wedding: wedding.trim(),
      quotation,
      invoice,
      advance,
      dueDate: "Not set",
    };

    createInvoice(newInvoice);
  };

  return (
    <div className="space-y-7 p-5 md:p-9">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Vendor Invoices</h2>
          <p className="mt-1 text-sm text-slate-500">
            Track quotations, invoices and vendor payments.
          </p>
        </div>
        <button
          onClick={addInvoice}
          className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus size={18} /> Add Invoice
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { title: "Total Invoiced", value: money(totalInvoice), icon: ReceiptText },
          { title: "Advance Paid", value: money(totalAdvance), icon: CheckCircle2 },
          { title: "Pending Payables", value: money(totalPending), icon: Clock },
          { title: "Extra Charges", value: money(extraAmount), icon: AlertTriangle },
        ].map(card => (
          <div key={card.title} className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">{card.title}</p>
              <card.icon size={19} className="text-indigo-600" />
            </div>
            <p className="mt-3 text-xl font-bold">{card.value}</p>
          </div>
        ))}
      </div>

      {invoices.some(item => item.invoice > item.quotation) && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <AlertTriangle className="mt-0.5 text-amber-600" size={20} />
          <div>
            <p className="font-semibold text-amber-800">Invoice approval required</p>
            <p className="mt-1 text-sm text-amber-700">
              Some final invoices exceed their accepted quotations. Review the additional charges before approval.
            </p>
          </div>
        </div>
      )}

      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <Search size={19} className="text-slate-400" />
        <input
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder="Search vendor or wedding..."
          className="w-full bg-transparent text-sm outline-none"
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[850px] text-left text-sm">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-5 py-4 font-medium">Vendor / Wedding</th>
              <th className="px-5 py-4 font-medium">Quotation</th>
              <th className="px-5 py-4 font-medium">Final Invoice</th>
              <th className="px-5 py-4 font-medium">Advance Paid</th>
              <th className="px-5 py-4 font-medium">Balance</th>
              <th className="px-5 py-4 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map(item => {
              const balance = item.invoice - item.advance;
              const exceeded = item.invoice > item.quotation;

              return (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-5 py-4">
                    <p className="font-semibold">{item.vendor}</p>
                    <p className="mt-1 text-xs text-slate-400">{item.wedding}</p>
                  </td>
                  <td className="px-5 py-4">{money(item.quotation)}</td>
                  <td className="px-5 py-4 font-semibold">
                    {money(item.invoice)}
                    {exceeded && (
                      <p className="mt-1 text-xs text-amber-600">
                        +{money(item.invoice - item.quotation)} extra
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-4 text-emerald-600">
                    {money(item.advance)}
                  </td>
                  <td className="px-5 py-4 font-semibold">{money(balance)}</td>
                  <td className="px-5 py-4">
                    <span className={`rounded-full px-3 py-1 text-xs font-medium ${
                      exceeded
                        ? "bg-amber-50 text-amber-700"
                        : balance === 0
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-blue-50 text-blue-700"
                    }`}>
                      {exceeded ? "Review Required" : balance === 0 ? "Paid" : "Pending"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="p-8 text-center text-slate-400">No invoices found.</p>
        )}
      </div>

      <p className="text-xs text-slate-400">
        Vendor invoice data is shared across finance pages and saved in this browser.
      </p>
    </div>
  );
}
