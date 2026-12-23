import { redirect } from "next/navigation";
import { modoLocal } from "@/servidor/bd";
import { Marco } from "@/componentes/menu/Marco";
import { FormularioClub } from "./FormularioClub";

export const dynamic = "force-dynamic";

export default async function NuevoClub() {
  if (!modoLocal()) redirect("/prototipo");

  return (
    <Marco titulo="Funda tu club">
      <p className="max-w-xl text-suave">
        Todo empieza en un campo modesto de 2.000 espectadores, con 22 jugadores, un cuerpo técnico básico y 500.000 € en
        caja. Lo demás hay que ganárselo en el césped.
      </p>
      <section className="mt-8 rounded-2xl border border-borde bg-superficie p-5 sm:p-8">
        <FormularioClub />
      </section>
    </Marco>
  );
}
