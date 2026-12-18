import Image from "next/image";
import { redirect } from "next/navigation";
import { auth } from "../../../auth";
import { GoogleSignInButton } from "@/components/google-sign-in";
import { APP_NAME } from "@/lib/config";
import { isOwnerEmail } from "@/lib/owner";

// Auth.js sends failed sign-ins back here with ?error=<code>.
function errorMessage(code: string) {
  return code === "AccessDenied" ? "This Daymark is private. Sign in with the owner’s Google account." : "Sign-in didn’t finish. Please try again.";
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await auth();
  if (isOwnerEmail(session?.user?.email)) redirect("/calendar");
  const { error } = await searchParams;
  // A leftover session from another account counts as a refused sign-in.
  const message = error ? errorMessage(error) : session ? errorMessage("AccessDenied") : null;
  return <main className="login-page">
    <section className="login-panel lp-rise">
      <Image className="login-mark" src="/icons/daymark-192.png" alt="" width={44} height={44} priority />
      <h1>Sign in to {APP_NAME}</h1>
      <p>Your tasks and calendar, in one place.</p>
      {message && <p className="login-error" role="alert">{message}</p>}
      <GoogleSignInButton className="login-action" />
    </section>
  </main>;
}
