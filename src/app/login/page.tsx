import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "../../../auth";
import { GoogleSignInButton } from "@/components/google-sign-in";
import { APP_NAME } from "@/lib/config";

// Auth.js sends failed sign-ins back here with ?error=<code>.
function errorMessage(code: string) {
  return code === "AccessDenied" ? "That Google account couldn’t be used. Check that its email is verified, then try again." : "Sign-in didn’t finish. Please try again.";
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await auth()) redirect("/today");
  const { error } = await searchParams;
  return <main className="login-page">
    <Link className="login-back" href="/"><ArrowLeft size={14} aria-hidden="true" />{APP_NAME}</Link>
    <section className="login-panel lp-rise">
      <Image className="login-mark" src="/icons/daymark-192.png" alt="" width={44} height={44} priority />
      <h1>Sign in to {APP_NAME}</h1>
      <p>Use your Google account. If you’re new, this creates your account.</p>
      {error && <p className="login-error" role="alert">{errorMessage(error)}</p>}
      <GoogleSignInButton className="login-action" />
      <p className="login-note">Daymark reads your Google Calendar so your events show next to your plan. It never changes them.</p>
    </section>
  </main>;
}
