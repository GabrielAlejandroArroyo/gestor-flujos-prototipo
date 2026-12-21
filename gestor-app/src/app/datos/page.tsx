import { isTestBootstrapEnabled } from "@/lib/auth/test-bootstrap";
import DatosClient from "./DatosClient";

export default function DatosPage(): React.ReactElement {
  return (
    <>
      <h1 className="page-title">Datos</h1>
      <DatosClient canImportTesting={isTestBootstrapEnabled()} />
    </>
  );
}
