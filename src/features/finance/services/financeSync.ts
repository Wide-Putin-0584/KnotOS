import { supabase } from "../../../lib/supabase";
import type {
  ClientPayment,
  ClientTransaction,
  VendorInvoice,
  Expense,
} from "../context/FinanceContext";

export type FinanceData = {
  payments: ClientPayment[];
  transactions: ClientTransaction[];
  invoices: VendorInvoice[];
  expenses: Expense[];
};

function toDatabaseDate(value: string): string | null {
  if (!value) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid finance date: ${value}`);
  }

  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function fromDatabaseDate(value: string | null): string {
  return value ?? "";
}

export async function fetchFinanceData(): Promise<FinanceData> {
  const [payments, transactions, invoices, expenses] =
    await Promise.all([
      supabase.from("client_payments").select("*"),
      supabase.from("client_transactions").select("*"),
      supabase.from("vendor_invoices").select("*"),
      supabase.from("expenses").select("*"),
    ]);

  if (payments.error) throw payments.error;
  if (transactions.error) throw transactions.error;
  if (invoices.error) throw invoices.error;
  if (expenses.error) throw expenses.error;

  return {
    payments: (payments.data ?? []).map((row) => ({
      id: Number(row.id),
      client: row.client,
      wedding: row.wedding,
      contract: Number(row.contract),
      received: Number(row.received),
      dueDate: fromDatabaseDate(row.due_date),
    })),

    transactions: (transactions.data ?? []).map((row) => ({
      id: Number(row.id),
      clientId: Number(row.client_id),
      client: row.client,
      wedding: row.wedding,
      amount: Number(row.amount),
      date: fromDatabaseDate(row.date),
    })),

    invoices: (invoices.data ?? []).map((row) => ({
      id: Number(row.id),
      vendor: row.vendor,
      wedding: row.wedding,
      quotation: Number(row.quotation),
      invoice: Number(row.invoice),
      advance: Number(row.advance),
      dueDate: fromDatabaseDate(row.due_date),
    })),

    expenses: (expenses.data ?? []).map((row) => ({
      id: Number(row.id),
      title: row.title,
      wedding: row.wedding,
      category: row.category,
      amount: Number(row.amount),
      date: fromDatabaseDate(row.date),
      billable: row.billable,
      includedInVendorInvoice: row.included_in_vendor_invoice,
      status: row.status,
    })),
  };
}

export async function syncFinanceData(data: FinanceData): Promise<void> {
  const operations = [
    {
      table: "client_payments",
      rows: data.payments.map((item) => ({
        id: item.id,
        client: item.client,
        wedding: item.wedding,
        contract: item.contract,
        received: item.received,
        due_date: toDatabaseDate(item.dueDate),
      })),
    },
    {
      table: "client_transactions",
      rows: data.transactions.map((item) => ({
        id: item.id,
        client_id: item.clientId,
        client: item.client,
        wedding: item.wedding,
        amount: item.amount,
        date: toDatabaseDate(item.date),
      })),
    },
    {
      table: "vendor_invoices",
      rows: data.invoices.map((item) => ({
        id: item.id,
        vendor: item.vendor,
        wedding: item.wedding,
        quotation: item.quotation,
        invoice: item.invoice,
        advance: item.advance,
        due_date: toDatabaseDate(item.dueDate),
      })),
    },
    {
      table: "expenses",
      rows: data.expenses.map((item) => ({
        id: item.id,
        title: item.title,
        wedding: item.wedding,
        category: item.category,
        amount: item.amount,
        date: toDatabaseDate(item.date),
        billable: item.billable,
        included_in_vendor_invoice: item.includedInVendorInvoice,
        status: item.status,
      })),
    },
  ];

  for (const operation of operations) {
    if (operation.rows.length === 0) continue;

    const { error } = await supabase
      .from(operation.table)
      .upsert(operation.rows as never, { onConflict: "id" });

    if (error) throw error;
  }
}

