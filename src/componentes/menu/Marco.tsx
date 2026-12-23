import Link from "next/link";

/** Marco de las pantallas que cuelgan del menú principal (partidas, opciones, club nuevo). */
export function Marco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="franjas border-b-4 border-tiza/80 text-tiza">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-4 px-4">
          <h1 className="titulo text-2xl font-bold">{titulo}</h1>
          <Link href="/" className="titulo rounded-md px-3 py-1 text-lg font-semibold text-tiza/80 hover:bg-white/10 hover:text-tiza">
            Menú principal
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>
    </div>
  );
}
