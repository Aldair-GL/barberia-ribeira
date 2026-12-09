import { Cabecera } from "@/components/Cabecera";
import { Pie } from "@/components/Pie";

// Reservar y gestionar una cita: sin la barra fija del móvil, que aquí estorbaría.
export default function LayoutFlujo({ children }: LayoutProps<"/">) {
  return (
    <>
      <Cabecera />
      {children}
      <Pie />
    </>
  );
}
