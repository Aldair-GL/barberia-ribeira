import { BarraMovil } from "@/components/BarraMovil";
import { Cabecera } from "@/components/Cabecera";
import { Pie } from "@/components/Pie";

export default function LayoutPublico({ children }: LayoutProps<"/">) {
  return (
    <>
      <Cabecera />
      {children}
      <Pie />
      <BarraMovil />
    </>
  );
}
