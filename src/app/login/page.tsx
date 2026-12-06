import { APP_NAME } from "@/lib/config";
import { loginWithGoogle } from "./actions";

export default function LoginPage() {
  return <main className="login-page"><section className="login-panel"><h1>{APP_NAME}</h1><p>A calm place to plan your work.</p><form action={loginWithGoogle}><button className="primary-button" type="submit">Continue with Google</button></form></section></main>;
}
