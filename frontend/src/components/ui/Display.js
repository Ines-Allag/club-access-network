import Icon from "./Icon";

export function Badge({ children, tone = "default" }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export function Card({ children, featured = false, dark = false, interactive = false, className = "", as: Tag = "article" }) {
  const classes = ["card", featured && "card--featured", dark && "card--dark", interactive && "card--interactive", className]
    .filter(Boolean)
    .join(" ");
  return <Tag className={classes}>{children}</Tag>;
}

export function Panel({ title, action, children, className = "" }) {
  return (
    <section className={`panel ${className}`}>
      <header className="panel__head">
        <h3>{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Progress({ value, label }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="progress-wrap">
      {label && (
        <div className="progress-label">
          <span>{label}</span>
          <strong>{v}%</strong>
        </div>
      )}
      <div className="progress" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <span style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}

export function Skeleton({ height = 16, width = "100%" }) {
  return <span className="skeleton" style={{ height, width }} aria-hidden="true" />;
}

export function Empty({ icon = "calendar", title, text, action }) {
  return (
    <div className="empty">
      <span><Icon name={icon} size={28} /></span>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}