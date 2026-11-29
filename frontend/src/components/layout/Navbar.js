"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Icon, Skeleton } from "@/components/ui";
import { useSession } from "@/features/auth/session";

const LIENS = [
  { label: "Accueil", href: "/", sectionId: null },
  { label: "Offres", href: "/#offres", sectionId: "offres" },
  { label: "Coachs", href: "/#coachs", sectionId: "coachs" },
  { label: "Séances", href: "/#seances-apercu", sectionId: "seances-apercu" },
  { label: "Étudiants & Entreprises", href: "/#tarifs-reduits", sectionId: "tarifs-reduits" },
  { label: "Contact", href: "/#contact", sectionId: "contact" },
];

const SECTION_IDS = LIENS.map((l) => l.sectionId).filter(Boolean);

function StrongerLogo({ idPrefix = "nav" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="166"
      height="40"
      viewBox="0 0 364 88"
      fill="none"
      role="img"
      aria-labelledby={`${idPrefix}-logo-title ${idPrefix}-logo-desc`}
    >
      <title id={`${idPrefix}-logo-title`}>STRONGER</title>
      <desc id={`${idPrefix}-logo-desc`}>Logo STRONGER avec un symbole géométrique ascendant fluorescent.</desc>
      <g id={`${idPrefix}-stronger-mark`}>
        <rect x="4" y="4" width="80" height="80" rx="22" fill="#111111" />
        <rect x="4.75" y="4.75" width="78.5" height="78.5" rx="21.25" stroke="#3A3A3A" strokeWidth="1.5" />
        <path d="M17 57.5L36.5 38L47.5 49L29.5 67H17V57.5Z" fill="#EEFF00" />
        <path d="M35 21H67.5V33.5H53L42.5 44L31.5 33L43.5 21H35Z" fill="#EEFF00" />
        <path d="M49 48.5L60 37.5L72 49.5V61.5H59.5L49 51V48.5Z" fill="#FFFFFF" />
        <path d="M37.5 38.5L42.5 33.5L53.5 44.5L48.5 49.5L37.5 38.5Z" fill="#151515" />
      </g>
      <g id={`${idPrefix}-stronger-wordmark`}>
        <text
          x="100"
          y="57"
          fill="#FFFFFF"
          fontFamily="Roboto, Inter, Arial, sans-serif"
          fontSize="42"
          fontWeight="900"
          letterSpacing="-2.2"
        >
          STRONGER
        </text>
        <path d="M336 28H356L347 37H327L336 28Z" fill="#EEFF00" />
        <path d="M330 40H350L341 49H321L330 40Z" fill="#EEFF00" opacity=".72" />
      </g>
    </svg>
  );
}

export default function Navbar() {
  const pathname = usePathname();
  const { status, user } = useSession();
  const [open, setOpen] = useState(false);
  const [activeSection, setActiveSection] = useState(null);
  const fermer = () => setOpen(false);

  useEffect(() => {
    if (pathname !== "/") return;

    function updateActiveSection() {
      const scrollPos = window.scrollY + 140;
      const nearBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40;

      if (nearBottom) {
        setActiveSection(SECTION_IDS[SECTION_IDS.length - 1]);
        return;
      }

      let current = null;
      for (const id of SECTION_IDS) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= scrollPos) {
          current = id;
        }
      }
      setActiveSection(current);
    }

    updateActiveSection();
    window.addEventListener("scroll", updateActiveSection, { passive: true });
    window.addEventListener("resize", updateActiveSection);
    return () => {
      window.removeEventListener("scroll", updateActiveSection);
      window.removeEventListener("resize", updateActiveSection);
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const onResize = () => window.innerWidth > 900 && setOpen(false);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      document.body.style.overflow = previous;
    };
  }, [open]);

  function isLinkActive(lien) {
    if (pathname === "/") {
      return lien.sectionId === activeSection;
    }
    if (pathname.startsWith("/seances")) {
      return lien.sectionId === "seances-apercu";
    }
    return pathname === lien.href;
  }

  const initiales = user ? `${user.prenom?.[0] ?? ""}${user.nom?.[0] ?? ""}`.toUpperCase() : "";

  return (
    <header className="navbar">
      <Link
        href="/"
        className="logo logo--svg"
        onClick={() => {
          setActiveSection(null);
          fermer();
        }}
      >
        <StrongerLogo idPrefix="desktop" />
      </Link>

      <div id="nav-panel" className={`nav-panel ${open ? "open" : ""}`}>
        <div className="nav-panel__head">
          <span className="logo logo--svg">
            <StrongerLogo idPrefix="mobile" />
          </span>
          <button type="button" className="icon-button" onClick={fermer} aria-label="Fermer le menu">
            <Icon name="close" />
          </button>
        </div>

        <nav className="nav-links" aria-label="Navigation principale">
          {LIENS.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              aria-current={isLinkActive(l) ? "page" : undefined}
              onClick={() => {
                if (pathname === "/") setActiveSection(l.sectionId);
                fermer();
              }}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="nav-actions">
          {status === "loading" && <Skeleton height={44} width="170px" />}

          {status === "out" && (
            <>
              <Button href="/login" variant="ghost" size="sm" onClick={fermer}>Connexion</Button>
              <Button href="/signup" size="sm" onClick={fermer}>S&apos;inscrire</Button>
            </>
          )}

          {status === "in" && (
            <Link href="/profil" className="nav-profile" aria-label="Mon profil" onClick={fermer}>
              <span className="avatar-nav">{initiales || <Icon name="user" size={18} />}</span>
              <span className="nav-profile__label">Mon profil</span>
            </Link>
          )}
        </div>
      </div>

      <button
        type="button"
        className="icon-button burger"
        onClick={() => setOpen(true)}
        aria-label="Ouvrir le menu"
        aria-expanded={open}
        aria-controls="nav-panel"
      >
        <Icon name="menu" />
      </button>
    </header>
  );
}