import { areDemoApiKeysEnabled, DEMO_API_KEY_A } from "@/lib/auth/demo-api-keys";
import IntegracionClient from "./IntegracionClient";

export const dynamic = "force-dynamic";

export default function IntegracionPage(): React.ReactElement {
  const demoApiKey = areDemoApiKeysEnabled() ? DEMO_API_KEY_A : null;
  return (
    <>
      <h1 className="page-title">Integración</h1>
      <IntegracionClient demoApiKey={demoApiKey} />
    </>
  );
}
