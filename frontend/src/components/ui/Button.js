"use client";

import Link from "next/link";
import Icon from "./Icon";

export default function Button({
  children,
  variant = "primary",
  size = "md",
  icon,
  iconPosition,
  loading = false,
  loadingText,
  full = false,
  href,
  className = "",
  type = "button",
  disabled,
  ...props
}) {
  const classes = ["button", `button--${variant}`, `button--${size}`, full && "button--full", className]
    .filter(Boolean)
    .join(" ");

  const position = iconPosition || (icon === "arrow" ? "right" : "left");
  const iconNode = icon && !loading ? <Icon name={icon} /> : null;
  const content = (
    <>
      {loading && <span className="spinner" aria-hidden="true" />}
      {position === "left" && iconNode}
      <span>{loading && loadingText ? loadingText : children}</span>
      {position === "right" && iconNode}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={classes} {...props}>
        {content}
      </Link>
    );
  }
  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {content}
    </button>
  );
}