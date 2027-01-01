import { useEffect, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/AppContext";

const CURRENCIES = [
  ["MAD", "Moroccan dirham"],
  ["EUR", "Euro"],
  ["USD", "US dollar"],
  ["GBP", "British pound"],
  ["DZD", "Algerian dinar"],
  ["TND", "Tunisian dinar"],
  ["CAD", "Canadian dollar"],
  ["AED", "UAE dirham"],
  ["SAR", "Saudi riyal"],
];

export function SettingsPage() {
  const { settings, refresh, toast } = useApp();
  const [dataPath, setDataPath] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    api.getDataPath().then(setDataPath).catch(() => setDataPath(""));
  }, []);

  async function changeCurrency(currency: string) {
    try {
      await api.updateSettings({ currency });
      await refresh();
      toast(`Currency set to ${currency}`);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  async function exportCsv() {
    try {
      const path = await api.exportCsv();
      toast(`Exported to ${path}`);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  async function clearAll() {
    try {
      await api.clearTransactions();
      await refresh();
      toast("All transactions deleted");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
    setConfirmClear(false);
  }

  const known = CURRENCIES.some(([code]) => code === settings.currency);

  return (
    <div className="page narrow">
      <header className="page-head">
        <h1>Settings</h1>
      </header>

      <section className="panel settings-block">
        <h2>Currency</h2>
        <p className="muted">Amounts are shown in this currency. Changing it doesn't convert existing amounts.</p>
        <select value={settings.currency} onChange={(e) => changeCurrency(e.target.value)} aria-label="Currency">
          {!known && <option value={settings.currency}>{settings.currency}</option>}
          {CURRENCIES.map(([code, name]) => (
            <option key={code} value={code}>
              {code}, {name}
            </option>
          ))}
        </select>
      </section>

      <section className="panel settings-block">
        <h2>Your data</h2>
        <p className="muted">
          Everything stays on this computer, in one file. Copy it somewhere safe to back it up.
        </p>
        <code className="path">{dataPath || "…"}</code>
        <div className="row-actions">
          <button className="btn" onClick={exportCsv}>
            Export to CSV
          </button>
          <span className="muted small">Saves a spreadsheet of every transaction to your Downloads folder.</span>
        </div>
      </section>

      <section className="panel settings-block danger-zone">
        <h2>Start over</h2>
        <p className="muted">Deletes every transaction. Categories, budgets and settings are kept.</p>
        <button className="btn danger" onClick={() => setConfirmClear(true)}>
          Delete all transactions
        </button>
      </section>

      <p className="muted small about">Floussi 0.1.0, built with Rust and Tauri.</p>

      {confirmClear && (
        <ConfirmDialog
          title="Delete all transactions?"
          message="This can't be undone. Export to CSV first if you might want them back."
          confirmLabel="Delete everything"
          onConfirm={clearAll}
          onCancel={() => setConfirmClear(false)}
        />
      )}
    </div>
  );
}
