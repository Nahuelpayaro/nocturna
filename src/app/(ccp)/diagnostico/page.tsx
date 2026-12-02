import type { Metadata } from "next";
import { Footer, NavBar } from "@/components/ccp";
import { DiagnosticoFlow } from "./diagnostico-flow";

export const metadata: Metadata = {
  // PROVISORIO: título de la pestaña.
  title: "Diagnóstico gratuito - Cero Consultas Perdidas",
};

/* Corre apenas llega el HTML, antes de que cargue el JavaScript de la página (en un celular lento
   son unos 3,5 s): guarda el primer toque en la pregunta 1 para que no se pierda (DiagnosticoFlow
   lo aplica al hidratar), y el touchstart vacío hace que Safari de iOS muestre :active al tocar. */
const PRIMER_TOQUE = `(function(){var w=window;document.addEventListener("touchstart",function(){},{passive:true});document.addEventListener("click",function(e){if(w.__ccpHidratado||!e.target||!e.target.closest)return;var c=e.target.closest(".nc-paso .nc-radiocard");var i=c&&c.querySelector('input[name="respondeATiempo"]');if(i)w.__ccpPrimerToque=i.value;},true);})();`;

// Página de destino de los anuncios: sin menú ni links a la landing, para que no haya salidas
// antes de completar (auditoría mobile, D5). El logo sigue llevando a /.
export default function DiagnosticoPage() {
  return (
    <div className="nc-landing nc-paper nc-diag-page">
      <script dangerouslySetInnerHTML={{ __html: PRIMER_TOQUE }} />
      <NavBar showCta={false} showMenu={false} links={[]} />
      <DiagnosticoFlow />
      <Footer showCta={false} compact />
    </div>
  );
}
