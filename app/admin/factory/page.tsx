import { requireAdmin } from "@/lib/auth";
import { locale } from "@/lib/i18n";
import { notFound } from "next/navigation";
import Wizard from "./wizard";
export default async function Page() {
  await requireAdmin();
  if (process.env.FACTORY_ENABLED !== "true") notFound();
  return (
    <Wizard
      my={(await locale()) === "my"}
      root={process.env.PLATFORM_ROOT_DOMAIN!}
    />
  );
}
