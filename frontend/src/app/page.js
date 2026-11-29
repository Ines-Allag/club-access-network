import {
  Coachs,
  Contact,
  FaqSection,
  Hero,
  Offres,
  SeancesApercu,
  TarifsReduits,
  Temoignage,
  Valeurs,
} from "@/features/home/sections";

export default function HomePage() {
  return (
    <>
      <Hero />
      <Offres />
      <Valeurs />
      <Coachs />
      <SeancesApercu />
      <TarifsReduits />
      <Temoignage />
      <FaqSection />
      <Contact />
    </>
  );
}