import type { CSSProperties } from "react";

/**
 * Número entero que sube desde 0 al aparecer (cuotas, meses de garantía).
 *
 * Es CSS puro (ver .contar en globals.css): el número real va siempre en el
 * HTML, así lo leen Google, los agentes y los lectores de pantalla, y se
 * copia bien. Lo que anima es un counter() encima, que no se lee. Con
 * "reducir movimiento", o sin soporte, se ve el número quieto.
 *
 * Solo para enteros chicos sin separador de miles: counter() no formatea
 * "1,234", y una cuota en córdobas contando de a uno no dice nada.
 */
export function Cifra({
  valor,
  al = "scroll",
  turno = 0,
}: {
  valor: number;
  /** "carga": anima al cargar la página (hero). "scroll": al entrar en pantalla. */
  al?: "carga" | "scroll";
  /** Turno en la entrada escalonada del hero (--i). */
  turno?: number;
}) {
  if (!Number.isInteger(valor) || valor < 0) return <>{valor}</>;
  return (
    <span
      className={al === "carga" ? "contar" : "contar-scroll"}
      style={{ "--hasta": valor, "--i": turno } as CSSProperties}
    >
      <span>{valor}</span>
    </span>
  );
}
