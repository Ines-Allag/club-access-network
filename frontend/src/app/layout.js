import { Roboto } from "next/font/google";
import "@/styles/globals.css";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

const roboto = Roboto({
  subsets: ["latin"],
  weight: ["400", "500", "700", "900"],
  variable: "--font-roboto",
  display: "swap",
});

export const metadata = {
  title: "Stronger – Salle de sport ouverte 24h/24, 7j/7",
  description:
    "Stronger : une salle de sport inclusive, ouverte 24h/24 et 7j/7, à Cergy. Pour toutes celles et ceux qui ont de la discipline.",
};

export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="fr" className={roboto.variable} data-scroll-behavior="smooth">
      <body>
        <Navbar />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}