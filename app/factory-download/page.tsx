"use client";
import { useState } from "react";
export default function Download() {
  const [error, setError] = useState(false);
  return (
    <main className="container">
      <h1>ZaySine · Android</h1>
      <p>
        <a href="/login" target="_blank" rel="noopener">
          Merchant app users, sign in first · ဆိုင်ရှင်များ အရင်ဝင်ပါ
        </a>
      </p>
      <p>Private preview · သီးသန့် စမ်းသပ်ဗားရှင်း</p>
      <button
        className="button primary"
        onClick={async () => {
          try {
            const response = await fetch("/api/factory", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ token: location.hash.slice(1) }),
            });
            if (!response.ok) throw Error();
            const a = document.createElement("a");
            a.href = URL.createObjectURL(await response.blob());
            a.download =
              response.headers.get("content-disposition")?.split('"')[1] ||
              "preview.apk";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 60000);
          } catch {
            setError(true);
          }
        }}
      >
        Download APK · ဒေါင်းလုဒ်
      </button>
      {error && (
        <p role="alert">
          Link unavailable. Request a fresh link. လင့်ခ်အသစ် တောင်းပါ။
        </p>
      )}
    </main>
  );
}
