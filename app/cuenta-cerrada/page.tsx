import type { Metadata } from 'next';
import Link from 'next/link';
import { Marco } from '@/app/entrar/EntrarForm';
import { MARCA } from '@/lib/marca';

// Confirmación tras cerrar la cuenta (ECU-12). No lee la sesión ni datos: solo confirma y ofrece volver al inicio.
export const metadata: Metadata = {
  title: 'Cuenta cerrada',
  robots: { index: false, follow: false },
};

export default function CuentaCerradaPage() {
  const real = MARCA.conexiones.supabase;
  return (
    <Marco>
      <div className="mt-6 flex flex-col">
        <h1 className="text-[28px] font-bold leading-[1.15] text-[var(--text-primary)] [font-family:var(--font-display)]">
          {real ? 'Cerramos tu cuenta' : 'Borramos los datos'}
        </h1>
        <p className="mt-2 text-[16px] leading-snug text-[var(--text-secondary)]">
          {real
            ? `Borramos tu cuenta de ${MARCA.nombre}. Solo conservamos el registro de pagos, que no tiene datos de salud. Si pagabas la suscripción, recuerda cancelarla en Hotmart. Gracias por habernos dejado acompañarlos.`
            : 'Borramos los datos de la demostración guardados en este navegador.'}
        </p>
        <Link
          href="/"
          className="mt-5 flex h-14 w-full items-center justify-center rounded-[var(--radius-button)] bg-[var(--accent)] bg-[image:var(--grad-cta)] text-[18px] font-semibold text-[var(--bg)] [touch-action:manipulation]"
        >
          Volver al inicio
        </Link>
      </div>
    </Marco>
  );
}
