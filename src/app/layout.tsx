import type { Metadata } from "next";
import { Inter, Libre_Baskerville, Pacifico } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

// Charte graphique BloomFlow :
// - Libre Baskerville Bold : titres et « Bloom »
// - Pacifico : « Flow » et un mot-clé par écran, jamais en texte courant
// - Inter : interface, tableaux et chiffres
const libreBaskerville = Libre_Baskerville({
  variable: "--font-libre-baskerville",
  subsets: ["latin"],
});

const pacifico = Pacifico({
  variable: "--font-pacifico",
  subsets: ["latin"],
  weight: "400",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "BloomFlow",
    template: "%s · BloomFlow",
  },
  description:
    "Portail interne d'Oddity in Bloom : trésorerie, validation des dépenses et facturation.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${inter.variable} ${libreBaskerville.variable} ${pacifico.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
