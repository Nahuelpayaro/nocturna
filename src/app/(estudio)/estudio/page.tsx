import type { Metadata } from "next";
import { ProgressRail } from "@/components/ProgressRail";
import { Hero } from "@/components/Hero";
import { Servicios } from "@/components/Servicios";
import { Proyectos } from "@/components/Proyectos";
import { Proceso } from "@/components/Proceso";
import { FAQ } from "@/components/FAQ";
import { Contacto } from "@/components/Contacto";
import { Footer } from "@/components/Footer";

// Resolved against metadataBase (siteUrl in @/lib/site-config).
export const metadata: Metadata = {
  alternates: { canonical: "/estudio" },
};

export default function Home() {
  return (
    <>
      <ProgressRail />
      <main className="flex-1">
        <Hero />
        <Servicios />
        <Proyectos />
        <Proceso />
        <FAQ />
        <Contacto />
      </main>
      <Footer />
    </>
  );
}
