'use client';

// CERRAR MI CUENTA (ECU-12), en «Tu suscripción». Sin culpa y sin trampas: dice qué se borra, que el cobro se cancela
// aparte en Hotmart y pide escribir una palabra para confirmar. Con cuentas reales llama a la Server Action
// (app/app/plan/actions.ts), cierra la sesión y recarga la página entera. En la demostración borra los datos del navegador.

import { useRef, useState } from 'react';
import { Download, UserX } from 'lucide-react';
import { Btn, LinkBtn, TextInput } from '@/components/app/ui';
import { Sheet } from '@/components/app/Sheet';
import { cerrarCuenta } from '@/app/app/plan/actions';
import { confirmaCierre, PALABRA_CIERRE } from '@/lib/cerrar-cuenta';
import { borrarBorrador } from '@/lib/datos/borrador';
import { MARCA } from '@/lib/marca';
import { actions, MODO_REMOTO, useAppData } from '@/lib/store';
import { crearClienteNavegador } from '@/lib/supabase/navegador';

export const RUTA_CUENTA_CERRADA = '/cuenta-cerrada';
// URL absoluta: es una navegación completa a propósito (limpia la memoria del navegador), no una de Next.
const urlCuentaCerrada = () => `${window.location.origin}${RUTA_CUENTA_CERRADA}`;

export function CerrarCuenta() {
  const data = useAppData();
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState<'inicio' | 'enviando' | 'fallo'>('inicio');
  const [error, setError] = useState('');
  const cerrojo = useRef(false);
  const parcial = useRef(false); // los datos del círculo ya se borraron en un intento anterior
  const organizador = data.members.find((m) => m.id === data.currentUserId)?.role === 'Organizador';
  const listo = confirmaCierre(texto);

  function descargar() {
    try {
      const url = URL.createObjectURL(new Blob([actions.exportarDatos()], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mis-datos.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Sin descarga no se bloquea nada: la persona puede intentarlo desde Familia.
    }
  }

  async function confirmar() {
    if (!listo || cerrojo.current) return;
    cerrojo.current = true;
    setEstado('enviando');
    if (!MODO_REMOTO) {
      actions.borrarTodo();
      window.location.assign(urlCuentaCerrada());
      return;
    }
    const fallar = (mensaje: string) => {
      setError(mensaje);
      setEstado('fallo');
      cerrojo.current = false;
    };
    try {
      // Lo anotado que no salió todavía se perdería (y saldría después de cerrar, ya sin permiso): primero eso.
      if (!(await actions.vaciarCola())) {
        fallar('Hay cambios que todavía no se guardaron. Revisa tu conexión y vuelve a intentarlo: no se borró nada.');
        return;
      }
      const r = await cerrarCuenta(texto);
      if (!r.ok) {
        // Si el intento anterior ya borró los datos y solo faltaba el acceso, una sesión que ya no sirve
        // quiere decir que la cuenta se terminó de borrar: se sigue hasta el final.
        if (!(r.motivo === 'sesion' && parcial.current)) {
          if (r.motivo === 'parcial') parcial.current = true;
          fallar(r.error);
          return;
        }
      }
    } catch {
      fallar(
        parcial.current
          ? 'Ya borramos tus datos del círculo, pero falta cerrar tu acceso. Vuelve a intentarlo para terminar.'
          : 'No pudimos cerrar tu cuenta y no se borró nada. Vuelve a intentarlo en unos minutos.'
      );
      return;
    }
    borrarBorrador();
    try {
      await crearClienteNavegador()?.auth.signOut();
    } catch {
      // La cuenta ya no existe: la sesión deja de servir igual.
    }
    window.location.assign(urlCuentaCerrada()); // recarga completa: no queda nada de la familia en memoria
  }

  return (
    <>
      <Btn
        variant="ghost"
        size="lg"
        full
        className="text-[var(--text-secondary)]"
        onClick={() => {
          setTexto('');
          setEstado('inicio');
          setError('');
          setAbierto(true);
        }}
      >
        <UserX size={18} aria-hidden="true" />
        Cerrar mi cuenta
      </Btn>

      <Sheet
        open={abierto}
        onOpenChange={(o) => estado !== 'enviando' && setAbierto(o)}
        title="Cerrar mi cuenta"
        description={MODO_REMOTO ? 'Se borra tu cuenta y no se puede deshacer.' : 'En la demostración no hay cuenta: se borran los datos de este navegador.'}
        footer={
          <Btn variant="primary" size="lg" full disabled={!listo || estado === 'enviando'} onClick={() => void confirmar()}>
            {estado === 'enviando' ? 'Cerrando…' : MODO_REMOTO ? 'Cerrar mi cuenta' : 'Borrar los datos'}
          </Btn>
        }
      >
        <div className="flex flex-col gap-3">
          {MODO_REMOTO && (
            <ul className="t-body flex list-disc flex-col gap-2 pl-5 text-[var(--text-primary)]">
              {organizador ? (
                <li>
                  Tú creaste el círculo: se borran el círculo y todo lo que tiene, también lo que anotaron tus hermanos. Ellos conservan su
                  cuenta, pero ya no verán este círculo.
                </li>
              ) : (
                <li>
                  Sales del círculo. Las dosis y notas que anotaste se quedan para tu familia, con el autor cambiado a «Un familiar». Si tu
                  nombre o teléfono aparece en el perfil (por ejemplo, como contacto de emergencia), pídele a quien creó el círculo que lo
                  cambie.
                </li>
              )}
              <li>Cerrar la cuenta no cancela el cobro. Si pagas la suscripción, cancélala en Hotmart.</li>
            </ul>
          )}
          {MODO_REMOTO && MARCA.panelComprasUrl && (
            <LinkBtn href={MARCA.panelComprasUrl} variant="secondary" size="lg" full>
              Ir al panel de Hotmart
            </LinkBtn>
          )}
          <Btn variant="soft" size="lg" full onClick={descargar}>
            <Download size={18} aria-hidden="true" />
            Descargar mis datos antes
          </Btn>
          <TextInput label={`Escribe ${PALABRA_CIERRE} para confirmar`} value={texto} onChange={setTexto} maxLength={40} />
          {estado === 'fallo' && (
            <p role="alert" className="t-body font-medium text-[var(--error-text)]">
              {error}
            </p>
          )}
        </div>
      </Sheet>
    </>
  );
}
