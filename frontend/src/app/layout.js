import { Roboto } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const roboto = Roboto({
  subsets: ["latin"],
  weight: ["400", "500", "700", "900"],
});

export const metadata = {
  title: "Stronger – Salle de sport ouverte 24h/24, 7j/7",
  description:
    "Stronger : une salle de sport inclusive, ouverte 24h/24 et 7j/7, pour toutes celles et ceux qui ont de la discipline.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body className={roboto.className}>
        <Navbar />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}