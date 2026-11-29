"use client";

import { useId, useState } from "react";
import Icon from "./Icon";

export function Field({ label, helper, error, success, icon, type = "text", className = "", ...props }) {
  const id = useId();
  const helpId = `${id}-help`;
  const [show, setShow] = useState(false);
  const message = error || success || helper;
  const isPassword = type === "password";
  const state = error ? "field--error" : success ? "field--success" : "";

  return (
    <div className={`field ${state} ${className}`}>
      <label className="field__label" htmlFor={id}>{label}</label>
      <div className="field__control">
        {icon && <Icon name={icon} />}
        <input
          id={id}
          type={isPassword && show ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? helpId : undefined}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            className="field__action"
            onClick={() => setShow(!show)}
            aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            aria-pressed={show}
          >
            <Icon name={show ? "eyeOff" : "eye"} />
          </button>
        )}
      </div>
      {message && (
        <p id={helpId} className="field__help" role={error ? "alert" : undefined}>{message}</p>
      )}
    </div>
  );
}

export function SelectField({ label, helper, error, children, className = "", ...props }) {
  const id = useId();
  const helpId = `${id}-help`;
  const message = error || helper;
  return (
    <div className={`field ${error ? "field--error" : ""} ${className}`}>
      <label className="field__label" htmlFor={id}>{label}</label>
      <div className="field__control">
        <select id={id} aria-invalid={error ? true : undefined} aria-describedby={message ? helpId : undefined} {...props}>
          {children}
        </select>
        <Icon name="chevronDown" size={18} />
      </div>
      {message && <p id={helpId} className="field__help" role={error ? "alert" : undefined}>{message}</p>}
    </div>
  );
}

export function RadioGroup({ label, name, value, onChange, options, error, className = "" }) {
  return (
    <fieldset className={`field ${error ? "field--error" : ""} ${className}`}>
      <legend className="field__label">{label}</legend>
      <div className="choice-row">
        {options.map((o) => (
          <label key={o.value} className="check">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={onChange} />
            {o.label}
          </label>
        ))}
      </div>
      {error && <p className="field__help" role="alert">{error}</p>}
    </fieldset>
  );
}

export function Check({ children, ...props }) {
  return (
    <label className="check">
      <input type="checkbox" {...props} />
      <span>{children}</span>
    </label>
  );
}