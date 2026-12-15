import { redirect } from "next/navigation";

/** «La jugada que rompe» se llama «Ruptura» desde el 15/12/2026: los enlaces viejos llegan a la nueva. */
export default function JugadaQueRompeVieja() {
  redirect("/laboratorio/ruptura");
}
