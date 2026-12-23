import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { Logo } from "../components/Logo";
import { PasswordField } from "../features/auth/PasswordField";
import { authenticate } from "../api/auth";
import type { User } from "../types";
export function AuthPage({
  signedIn,
  error,
  setError,
}: {
  signedIn: (profile: User) => void;
  error: string;
  setError: (message: string) => void;
}) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (register && fields.get("confirm") !== fields.get("password")) {
      setError("Passwords do not match.");
      form.querySelector<HTMLInputElement>("#confirm")?.focus();
      return;
    }
    fields.delete("confirm");
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const profile = await authenticate(register, fields);
      if (register) {
        form.reset();
        setRegister(false);
        setNotice("Account created. Sign in to continue.");
      } else signedIn(profile);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <aside>
        <Logo />
        <div>
          <small>SERVICE DESK</small>
          <h1>
            Every request.
            <br />
            One clear view.
          </h1>
          <p>
            From first report to resolution, follow your requests in one place.
          </p>
        </div>
      </aside>
      <form onSubmit={submit} key={String(register)}>
        <h1>{register ? "Create account" : "Welcome back"}</h1>
        <p>
          {register
            ? "Join the VisionRoot service desk."
            : "Sign in to your service desk."}
        </p>
        {notice && <p role="status">{notice}</p>}
        {register && (
          <label>
            Full name
            <input name="name" autoComplete="name" required maxLength={80} />
          </label>
        )}
        <label>
          Email address
          <input
            type="email"
            name="email"
            required
            maxLength={254}
            autoComplete="email"
          />
        </label>
        <PasswordField register={register} />
        {register && <PasswordField register confirm />}
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Please wait..." : register ? "Create account" : "Sign in"}
          <ArrowRight />
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setRegister(!register);
            setError("");
            setNotice("");
          }}
        >
          {register ? "Back to sign in" : "Create an account"}
        </button>
      </form>
    </main>
  );
}
