import { currentMonth, monthLabel, shiftMonth } from "../lib/format";

interface Props {
  month: string;
  onChange: (month: string) => void;
}

export function MonthPicker({ month, onChange }: Props) {
  const isCurrent = month === currentMonth();
  return (
    <div className="month-picker">
      <button className="icon-btn" onClick={() => onChange(shiftMonth(month, -1))} aria-label="Previous month">
        ‹
      </button>
      <span className="month-name">{monthLabel(month)}</span>
      <button
        className="icon-btn"
        onClick={() => onChange(shiftMonth(month, 1))}
        aria-label="Next month"
        disabled={isCurrent}
      >
        ›
      </button>
      {!isCurrent && (
        <button className="btn ghost small" onClick={() => onChange(currentMonth())}>
          This month
        </button>
      )}
    </div>
  );
}
