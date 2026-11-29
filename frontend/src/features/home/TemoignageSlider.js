"use client";

import { useState } from "react";
import { CITATIONS_COACHS } from "./content";

export default function TemoignageSlider() {
  const [index, setIndex] = useState(0);

  return (
    <section className="section section--alt">
      <div className="container testimonial">
        <span className="quote" aria-hidden="true">“</span>

        <div className="testimonial__stage">
          {CITATIONS_COACHS.map((c, i) => (
            <div
              key={c.nom}
              aria-hidden={i !== index}
              className={`testimonial__slide ${i === index ? "active" : ""}`}
            >
              <blockquote>{c.texte}</blockquote>
              <div className="testimonial__author">
                <span className="avatar">{c.initiales}</span>
                <p>
                  <strong>{c.nom}</strong>
                  <br />
                  <span className="muted">{c.detail}</span>
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="testimonial__dots" role="tablist" aria-label="Citations des coachs">
          {CITATIONS_COACHS.map((c, i) => (
            <button
              key={c.nom}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Citation de ${c.nom}`}
              className={i === index ? "active" : ""}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}