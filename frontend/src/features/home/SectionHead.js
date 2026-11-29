export default function SectionHead({ eyebrow, title, text, className = "" }) {
  return (
    <div className={`section-head ${className}`}>
      <p className="eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
    </div>
  );
}