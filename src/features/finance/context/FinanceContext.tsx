import {
  fetchFinanceData,
  syncFinanceData,
} from "../services/financeSync";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type ClientPayment = {
  id: number;
  client: string;
  wedding: string;
  contract: number;
  received: number;
  dueDate: string;
};

export type ClientTransaction = {
  id: number;
  clientId: number;
  client: string;
  wedding: string;
  amount: number;
  date: string;
};

export type VendorInvoice = {
  id: number;
  vendor: string;
  wedding: string;
  quotation: number;
  invoice: number;
  advance: number;
  dueDate: string;
};

export type Expense = {
  id: number;
  title: string;
  wedding: string;
  category: string;
  amount: number;
  date: string;
  billable: boolean;
  includedInVendorInvoice: boolean;
  status: "Approved" | "Pending";
};

type FinanceData = {
  payments: ClientPayment[];
  transactions: ClientTransaction[];
  invoices: VendorInvoice[];
  expenses: Expense[];
};
type FinanceContextType = {
  payments: ClientPayment[];
  transactions: ClientTransaction[];
  invoices: VendorInvoice[];
  expenses: Expense[];
  addClient: (payment: Omit<ClientPayment, "id">) => void;
  recordClientPayment: (clientId: number, amount: number) => void;
  addInvoice: (invoice: Omit<VendorInvoice, "id">) => void;
  addExpense: (expense: Omit<Expense, "id">) => void;
  approveExpense: (id: number) => void;
};

const STORAGE_KEY = "knotos-finance-data";

const initialPayments: ClientPayment[] = [
  {
    id: 1,
    client: "Rahul Sharma",
    wedding: "Royal Palace Wedding",
    contract: 1200000,
    received: 900000,
    dueDate: "2026-12-10",
  },
  {
    id: 2,
    client: "Priya Verma",
    wedding: "Sharma Wedding",
    contract: 500000,
    received: 350000,
    dueDate: "2026-12-05",
  },
  {
    id: 3,
    client: "Arjun Mehta",
    wedding: "Verma Wedding",
    contract: 350000,
    received: 250000,
    dueDate: "2026-12-15",
  },
];

const initialInvoices: VendorInvoice[] = [
  {
    id: 1,
    vendor: "Grand Catering Services",
    wedding: "Royal Palace Wedding",
    quotation: 660000,
    invoice: 759000,
    advance: 200000,
    dueDate: "10 Dec 2026",
  },
  {
    id: 2,
    vendor: "Event Decoration Co.",
    wedding: "Sharma Wedding",
    quotation: 180000,
    invoice: 180000,
    advance: 90000,
    dueDate: "05 Dec 2026",
  },
  {
    id: 3,
    vendor: "Royal Photography",
    wedding: "Verma Wedding",
    quotation: 125000,
    invoice: 110000,
    advance: 50000,
    dueDate: "15 Dec 2026",
  },
];

const initialExpenses: Expense[] = [
  {
    id: 1,
    title: "Additional Guest Catering",
    wedding: "Royal Palace Wedding",
    category: "Catering",
    amount: 99000,
    date: "29 Nov 2026",
    billable: true,
    includedInVendorInvoice: true,
    status: "Approved",
  },
  {
    id: 2,
    title: "Emergency Generator Rental",
    wedding: "Sharma Wedding",
    category: "Logistics",
    amount: 15000,
    date: "27 Nov 2026",
    billable: false,
    includedInVendorInvoice: false,
    status: "Approved",
  },
  {
    id: 3,
    title: "Additional Floral Decoration",
    wedding: "Verma Wedding",
    category: "Decoration",
    amount: 12000,
    date: "28 Nov 2026",
    billable: true,
    includedInVendorInvoice: false,
    status: "Pending",
  },
];

function loadFinanceData(): FinanceData {
  if (typeof window === "undefined") {
    return {
      payments: initialPayments,
      transactions: [] as ClientTransaction[],
      invoices: initialInvoices,
      expenses: initialExpenses,
    };
  }

  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved) {
      const parsed = JSON.parse(saved);

      if (
        Array.isArray(parsed.payments) &&
        Array.isArray(parsed.transactions) &&
        Array.isArray(parsed.invoices) &&
        Array.isArray(parsed.expenses)
      ) {
        return parsed;
      }
    }
  } catch {
    console.warn("Could not load saved KnotOS finance data.");
  }

  return {
    payments: initialPayments,
    transactions: [],
    invoices: initialInvoices,
    expenses: initialExpenses,
  };
}

const FinanceContext = createContext<FinanceContextType | undefined>(
  undefined
);

export function FinanceProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<FinanceData>(loadFinanceData);
  const [cloudLoaded, setCloudLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadCloudData = async () => {
      try {
        const cloudData = await fetchFinanceData();

        if (cancelled) return;

        const cloudHasRecords =
          cloudData.payments.length > 0 ||
          cloudData.transactions.length > 0 ||
          cloudData.invoices.length > 0 ||
          cloudData.expenses.length > 0;

        if (cloudHasRecords) {
          setData(cloudData);
        } else {
          const localData = loadFinanceData();
          await syncFinanceData(localData);

          const migratedData = await fetchFinanceData();

          if (cancelled) return;

          setData(migratedData);
        }
      } catch (error) {
        console.error("Supabase finance sync failed:", error);
      } finally {
        if (!cancelled) {
          setCloudLoaded(true);
        }
      }
    };

    void loadCloudData();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!cloudLoaded) return;

    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));

    void syncFinanceData(data).catch((error) => {
      console.error("Could not save finance data to Supabase:", error);
    });
  }, [data, cloudLoaded]);

  const addClient = (payment: Omit<ClientPayment, "id">) => {
    const clientId = Date.now();

    const transaction: ClientTransaction | null =
      payment.received > 0
        ? {
            id: clientId + 1,
            clientId,
            client: payment.client,
            wedding: payment.wedding,
            amount: payment.received,
            date: new Date().toISOString().slice(0, 10),
          }
        : null;

    setData((previous) => ({
      ...previous,
      payments: [
        ...previous.payments,
        { ...payment, id: clientId },
      ],
      transactions: transaction
        ? [...previous.transactions, transaction]
        : previous.transactions,
    }));
  };

  const recordClientPayment = (clientId: number, amount: number) => {
    setData((previous) => {
      const client = previous.payments.find(
        (payment) => payment.id === clientId
      );

      if (
        !client ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        amount > client.contract - client.received
      ) {
        return previous;
      }

      const transaction: ClientTransaction = {
        id: Date.now(),
        clientId,
        client: client.client,
        wedding: client.wedding,
        amount,
        date: new Date().toISOString().slice(0, 10),
      };

      return {
        ...previous,
        payments: previous.payments.map((payment) =>
          payment.id === clientId
            ? { ...payment, received: payment.received + amount }
            : payment
        ),
        transactions: [...previous.transactions, transaction],
      };
    });
  };

  const addInvoice = (invoice: Omit<VendorInvoice, "id">) => {
    setData((previous) => ({
      ...previous,
      invoices: [
        ...previous.invoices,
        { ...invoice, id: Date.now() },
      ],
    }));
  };

  const addExpense = (expense: Omit<Expense, "id">) => {
    setData((previous) => ({
      ...previous,
      expenses: [
        { ...expense, id: Date.now() },
        ...previous.expenses,
      ],
    }));
  };

  const approveExpense = (id: number) => {
    setData((previous) => ({
      ...previous,
      expenses: previous.expenses.map((expense) =>
        expense.id === id
          ? { ...expense, status: "Approved" }
          : expense
      ),
    }));
  };

  return (
    <FinanceContext.Provider
      value={{
        payments: data.payments,
        transactions: data.transactions,
        invoices: data.invoices,
        expenses: data.expenses,
        addClient,
        recordClientPayment,
        addInvoice,
        addExpense,
        approveExpense,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const context = useContext(FinanceContext);

  if (!context) {
    throw new Error(
      "useFinance must be used inside FinanceProvider"
    );
  }

  return context;
}






