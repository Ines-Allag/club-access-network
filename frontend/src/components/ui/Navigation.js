"use client";

import Icon from "./Icon";

export function Tabs({ items, active, onChange, label = "Onglets" }) {
  const list = items.map((i) => (typeof i === "string" ? { value: i, label: i } : i));
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {list.map((i) => (
        <button
          key={i.value}
          type="button"
          role="tab"
          aria-selected={active === i.value}
          className={active === i.value ? "active" : ""}
          onClick={() => onChange(i.value)}
        >
          {i.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ items, active }) {
  return (
    <ol className="stepper" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((item, i) => (
        <li key={item} className={i <= active ? "active" : ""} aria-current={i === active ? "step" : undefined}>
          <span>{i < active ? <Icon name="check" size={14} /> : i + 1}</span>
          <b>{item}</b>
        </li>
      ))}
    </ol>
  );
}