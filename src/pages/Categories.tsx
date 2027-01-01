import { useState, type FormEvent } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Modal } from "../components/Modal";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/AppContext";
import type { Category, TxKind } from "../lib/types";

const SWATCHES = [
  "#2a9d8f", "#e76f51", "#457b9d", "#6d597a", "#f4a261", "#e63946",
  "#b5838d", "#8338ec", "#2b9348", "#80b918", "#0077b6", "#8d99ae",
];
const ICONS = ["🛒", "🍽️", "☕", "🚕", "⛽", "🏠", "💡", "📱", "💊", "🎓", "👕", "🎬", "✈️", "🐱", "🎁", "💼", "💻", "📦"];

type Editing = { category?: Category; kind: TxKind } | null;

export function Categories() {
  const { categories, refresh, toast } = useApp();
  const [editing, setEditing] = useState<Editing>(null);
  const [toDelete, setToDelete] = useState<Category | null>(null);

  async function confirmDelete() {
    if (!toDelete) return;
    try {
      await api.deleteCategory(toDelete.id);
      toast(`Deleted ${toDelete.name}`);
      await refresh();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
    setToDelete(null);
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Categories</h1>
      </header>

      <div className="two-col">
        {(["expense", "income"] as const).map((kind) => (
          <section key={kind} className="panel">
            <div className="panel-head">
              <h2>{kind === "expense" ? "Spending" : "Income"}</h2>
              <button className="btn ghost small" onClick={() => setEditing({ kind })}>
                Add category
              </button>
            </div>
            <ul className="cat-list">
              {categories
                .filter((c) => c.kind === kind)
                .map((c) => (
                  <li key={c.id}>
                    <span className="tx-icon" style={{ background: c.color }} aria-hidden>
                      {c.icon}
                    </span>
                    <span className="grow">{c.name}</span>
                    <button className="btn ghost small" onClick={() => setEditing({ category: c, kind })}>
                      Edit
                    </button>
                    <button className="icon-btn" aria-label={`Delete ${c.name}`} onClick={() => setToDelete(c)}>
                      🗑
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>

      {editing && <CategoryForm editing={editing} onClose={() => setEditing(null)} />}
      {toDelete && (
        <ConfirmDialog
          title={`Delete ${toDelete.name}?`}
          message="Categories that still have transactions can't be deleted. Its budget will be removed too."
          confirmLabel="Delete category"
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  );
}

function CategoryForm({ editing, onClose }: { editing: NonNullable<Editing>; onClose: () => void }) {
  const { refresh, toast } = useApp();
  const existing = editing.category;
  const [name, setName] = useState(existing?.name ?? "");
  const [icon, setIcon] = useState(existing?.icon ?? "📦");
  const [color, setColor] = useState(existing?.color ?? SWATCHES[0]);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const input = { name, icon, color, kind: editing.kind };
    try {
      if (existing) await api.updateCategory(existing.id, input);
      else await api.addCategory(input);
      toast(existing ? "Category saved" : `Added ${name.trim()}`);
      await refresh();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Modal title={existing ? "Edit category" : "New category"} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="cat-preview">
          <span className="tx-icon big" style={{ background: color }} aria-hidden>
            {icon}
          </span>
          <label className="field grow">
            <span>Name</span>
            <input value={name} maxLength={40} required onChange={(e) => setName(e.target.value)} />
          </label>
        </div>

        <div className="field">
          <span>Icon</span>
          <div className="icon-grid">
            {ICONS.map((i) => (
              <button
                type="button"
                key={i}
                className={icon === i ? "on" : ""}
                onClick={() => setIcon(i)}
                aria-pressed={icon === i}
              >
                {i}
              </button>
            ))}
            <input
              className="icon-custom"
              aria-label="Custom emoji"
              placeholder="Other"
              maxLength={4}
              onChange={(e) => e.target.value.trim() && setIcon(e.target.value.trim())}
            />
          </div>
        </div>

        <div className="field">
          <span>Color</span>
          <div className="swatches">
            {SWATCHES.map((s) => (
              <button
                type="button"
                key={s}
                className={color === s ? "on" : ""}
                style={{ background: s }}
                aria-label={s}
                aria-pressed={color === s}
                onClick={() => setColor(s)}
              />
            ))}
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Custom color" />
          </div>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        <footer className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary">
            {existing ? "Save changes" : "Add category"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
