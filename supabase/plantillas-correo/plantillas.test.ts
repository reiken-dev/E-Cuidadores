import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('./', import.meta.url);
const archivos = readdirSync(dir).filter((f) => f.endsWith('.html'));

describe('plantillas de correo de Supabase Auth (ECU-4)', () => {
  it('hay las cuatro que usa la app', () => {
    expect(archivos.sort()).toEqual(['cambio-de-correo.html', 'confirmacion.html', 'enlace-acceso.html', 'recuperar-contrasena.html']);
  });
  for (const f of archivos) {
    const html = readFileSync(new URL(f, dir), 'utf8');
    it(`${f}: lleva el enlace de Supabase (botón y texto) y está en español`, () => {
      // Confirmación y enlace de acceso usan token_hash (abre en cualquier navegador); las demás, el enlace estándar.
      const variable = ['confirmacion.html', 'enlace-acceso.html'].includes(f) ? /\{\{ \.TokenHash \}\}/g : /\{\{ \.ConfirmationURL \}\}/g;
      expect(html.match(variable)?.length).toBeGreaterThanOrEqual(2);
      expect(html).toContain('Si el botón no funciona');
      expect(html).not.toMatch(/\b(click here|confirm your|reset your|magic link)\b/i);
    });
    it(`${f}: sin datos de salud ni scripts`, () => {
      expect(html).not.toMatch(/medicin|pastilla|dosis|diagn|<script|javascript:/i);
    });
    it(`${f}: letra de 16 px y botón contrastado`, () => {
      expect(html).toContain('font-size:16px');
      expect(html).toContain('#1F5BD6');
    });
  }
  it('el enlace de confirmación y el de acceso verifican en /auth/callback con token_hash y conservan el destino', () => {
    for (const f of ['confirmacion.html', 'enlace-acceso.html']) {
      const html = readFileSync(new URL(f, dir), 'utf8');
      expect(html).toContain('{{ .RedirectTo }}');
      expect(html).toContain('/auth/callback?next=/app');
      expect(html).toContain('&token_hash={{ .TokenHash }}&type=email');
      expect(html).not.toContain('ConfirmationURL');
      // Si la URL de vuelta no está permitida, Supabase pone el Site URL (sin «?next=») en RedirectTo: esa rama no sirve.
      expect(html).not.toContain('{{ if .RedirectTo }}');
      // Y si llega el Site URL con barra final (p. ej. desde la cabecera Referer), tampoco: también usa el enlace fijo.
      expect(html.match(/\(ne \.RedirectTo \(printf `%s\/` \.SiteURL\)\)/g)?.length).toBe(2);
    }
  });
  // Supabase renderiza con html/template de Go. Dentro de un href, una acción ({{ … }}) después del cierre de un
  // if/else cuyas ramas dejan la URL en partes distintas (antes y después del «?») es un «ambiguous context within a URL»:
  // Supabase rechaza la plantilla y responde 500 «Error sending confirmation email» al registrarse (ECU-17).
  it('ningún href tiene una acción después de un {{ end }}', () => {
    for (const f of archivos) {
      const html = readFileSync(new URL(f, dir), 'utf8');
      for (const [, href] of html.matchAll(/href="([^"]*)"/g)) {
        const trasCierre = href.split(/\{\{-?\s*end\s*-?\}\}/).slice(1).join('');
        expect(trasCierre, `${f}: ${href}`).not.toContain('{{');
      }
    }
  });
  it('los comentarios no llevan acciones de plantilla (Go también las interpreta dentro de <!-- -->)', () => {
    for (const f of archivos) {
      const html = readFileSync(new URL(f, dir), 'utf8');
      for (const [comentario] of html.matchAll(/<!--[\s\S]*?-->/g)) expect(comentario, f).not.toContain('{{');
    }
  });
  // Renderiza el enlace como Supabase (if/else/end con and, ne, printf) para probar el resultado, no solo el texto.
  const SITE = 'https://e-cuidadores.com';
  const casos: [string, string][] = [
    ['', `${SITE}/auth/callback?next=/app`],
    [SITE, `${SITE}/auth/callback?next=/app`],
    [`${SITE}/`, `${SITE}/auth/callback?next=/app`],
    ['http://localhost:3000/auth/callback?next=/unirme/ABC123', 'http://localhost:3000/auth/callback?next=/unirme/ABC123'],
  ];
  for (const f of ['confirmacion.html', 'enlace-acceso.html']) {
    const html = readFileSync(new URL(f, dir), 'utf8');
    const href = html.match(/<a href="([^"]*)"/)![1];
    const texto = html.match(/<span style="word-break:break-all">([^<]*)<\/span>/)![1];
    it(`${f}: el botón y el texto dan el mismo enlace`, () => expect(texto).toBe(href));
    for (const [redirectTo, base] of casos) {
      it(`${f}: con RedirectTo «${redirectTo}» el enlace es válido y va a /auth/callback`, () => {
        const url = renderizar(href, { RedirectTo: redirectTo, SiteURL: SITE, TokenHash: 'pkce_abc123' });
        expect(url).toBe(`${base}&token_hash=pkce_abc123&type=email`);
        const u = new URL(url);
        expect(u.pathname).toBe('/auth/callback');
        expect(u.searchParams.get('token_hash')).toBe('pkce_abc123');
        expect(u.searchParams.get('type')).toBe('email');
      });
    }
  }
});

type Vars = Record<string, string>;
/** Mini intérprete del subconjunto de Go templates que usan estas plantillas: {{ if C }}A{{ else }}B{{ end }} y {{ .X }}. */
function renderizar(tpl: string, vars: Vars): string {
  const conIf = tpl.replace(/\{\{ if (.+?) \}\}(.*?)\{\{ else \}\}(.*?)\{\{ end \}\}/g, (_, c: string, a: string, b: string) =>
    verdadero(evaluar(analizar(fichas(c)), vars)) ? a : b,
  );
  expect(conIf).not.toMatch(/\{\{ (if|else|end)/);
  return conIf.replace(/\{\{ \.(\w+) \}\}/g, (_, k: string) => vars[k] ?? '');
}
type Nodo = string | Nodo[];
const fichas = (s: string) => s.match(/`[^`]*`|"[^"]*"|\(|\)|[^\s()]+/g) ?? [];
function analizar(t: string[]): Nodo[] {
  const pila: Nodo[][] = [[]];
  for (const x of t) {
    if (x === '(') pila.push([]);
    else if (x === ')') { const n = pila.pop()!; pila.at(-1)!.push(n); }
    else pila.at(-1)!.push(x);
  }
  return pila[0];
}
const verdadero = (v: unknown) => v !== '' && v !== false;
function evaluar(n: Nodo, vars: Vars): string | boolean {
  if (typeof n === 'string') {
    if (n.startsWith('.')) return vars[n.slice(1)] ?? '';
    if (n.startsWith('"') || n.startsWith('`')) return n.slice(1, -1);
    throw new Error(`ficha desconocida: ${n}`);
  }
  if (n.length === 1) return evaluar(n[0], vars);
  const [fn, ...args] = n;
  const v = args.map((a) => evaluar(a, vars));
  if (fn === 'and') return v.find((x) => !verdadero(x)) ?? v.at(-1)!;
  if (fn === 'ne') return v[0] !== v[1];
  if (fn === 'printf') { let i = 1; return String(v[0]).replace(/%s/g, () => String(v[i++])); }
  throw new Error(`función desconocida: ${String(fn)}`);
}
