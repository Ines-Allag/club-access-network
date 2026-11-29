"use client";

import { useId, useState } from "react";

export default function Faq({ items }) {
  const base = useId();
  const [open, setOpen] = useState(0);

  return (
    <div className="accordion">
      {items.map((item, i) => {
        const isOpen = open === i;
        const panelId = `${base}-${i}`;
        return (
          <div key={item.q} className={`accordion__item ${isOpen ? "open" : ""}`}>
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpen(isOpen ? -1 : i)}
              >
                <span>{item.q}</span>
                <span aria-hidden="true">{isOpen ? "−" : "+"}</span>
              </button>
            </h3>
            {isOpen && <p id={panelId}>{item.r}</p>}
          </div>
        );
      })}
    </div>
  );
}