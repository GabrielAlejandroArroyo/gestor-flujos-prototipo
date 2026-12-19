import ReporteClient from "./ReporteClient";

export default function ReportePage(): React.ReactElement {
  return (
    <>
      <h1 className="page-title">Reportes</h1>
      <p className="form-hint">Qué se ejecutó y qué cambió en los maestros de tu cliente.</p>
      <ReporteClient />
    </>
  );
}
