"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { API_URL, DEMO_PROFIL, demoSession } from "@/lib/session";

export default function Navbar() {
  const pathname = usePathname();
  const [connecte, setConnecte] = useState(null); // null = on ne sait pas encore

  useEffect(() => {
    let annule = false;

    function verifier() {
      if (DEMO_PROFIL) {
        setConnecte(demoSession.estConnecte());
        return;
      }
      // 200 = connecté, 401 = non connecté
      fetch(`${API_URL}/api/me/`, { credentials: "include" })
        .then((r) => !annule && setConnecte(r.ok))
        .catch(() => !annule && setConnecte(false));
    }

    verifier();
    window.addEventListener("stronger-session", verifier);
    return () => {
      annule = true;
      window.removeEventListener("stronger-session", verifier);
    };
  }, [pathname]);

  return (
    <header className="navbar">
      <Link href="/" className="logo">
        STRONGER
      </Link>
      <nav className="nav-links">
        <Link href="/#offres">Offres</Link>
        <Link href="/#coachs">Coachs</Link>
        <Link href="/#seances">Séances</Link>
        <Link href="/#etudiants-entreprises">Étudiants &amp; Entreprises</Link>
        <Link href="/#contact">Contact</Link>
      </nav>
      <div className="nav-actions">
        {connecte === true && (
          <Link href="/profil" className="btn">
            Mon profil
          </Link>
        )}
        {connecte === false && (
          <>
            <Link href="/login" className="btn btn-outline">
              Connexion
            </Link>
            <Link href="/signup" className="btn">
              S&apos;inscrire
            </Link>
          </>
        )}
      </div>
    </header>
  );
}