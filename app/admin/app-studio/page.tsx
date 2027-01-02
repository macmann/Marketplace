import { requireAdmin } from "@/lib/auth";
import { notFound } from "next/navigation";
import { locale } from "@/lib/i18n";
import Studio from "./studio";
import "./studio.css";
export const metadata = { title: "App Studio", robots: { index: false } };
export default async function Page() {
  const admin = await requireAdmin();
  if (process.env.WHITE_LABEL_ENABLED !== "true") notFound();
  return (
    <>
      {process.env.FACTORY_ENABLED === "true" && (
        <a className="button primary" href="/admin/factory">
          Merchant onboarding · ဆိုင်အသစ်
        </a>
      )}
      <Studio user={admin.name} language={await locale()} />
    </>
  );
}
