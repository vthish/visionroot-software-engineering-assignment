import { PasswordField } from "./PasswordField";
import { Accounts } from "./Accounts";
import { Desk } from "./Desk";
import { useState, useEffect, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { Layers3, ArrowRight, LogOut } from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import { api, type User } from "./api";
function App() {
  const [accounts, setAccounts] = useState(false);
  const [user, setUser] = useState<User | null>();
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const expired = () => {
      setAccounts(false);
      setUser(null);
      setError("Session ended. Sign in again.");
    };
    window.addEventListener("expired", expired);
    return () => window.removeEventListener("expired", expired);
  }, []);
  useEffect(() => {
    api<User>("/auth/me")
      .then(setUser)
      .catch((e) => {
        if (e.code !== 401) setError(e.message);
        setUser(null);
      });
  }, []);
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
      const profile = await api<User>(
        register ? "/auth/register" : "/auth/login",
        "POST",
        Object.fromEntries(fields),
      );
      if (register) {
        form.reset();
        setRegister(false);
        setNotice("Account created. Sign in to continue.");
      } else setUser(profile);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const logo = (
    <strong className="logo">
      <Layers3 aria-hidden />
      VisionRoot
    </strong>
  );
  if (user === undefined)
    return <main role="status">Opening service desk...</main>;
  if (user)
    return (
      <>
        <header>
          {logo}
          {user.role === "ADMIN" && (
            <nav>
              <button
                type="button"
                aria-pressed={!accounts}
                onClick={() => setAccounts(false)}
              >
                Queue
              </button>
              <button
                type="button"
                aria-pressed={accounts}
                onClick={() => setAccounts(true)}
              >
                Users
              </button>
            </nav>
          )}
          <span className="profile">
            <b>{user.name.charAt(0).toUpperCase()}</b>
            {user.name}
          </span>
          <button
            type="button"
            onClick={async () => {
              try {
                await api("/auth/logout", "POST");
                setAccounts(false);
                setUser(null);
                setError("");
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <LogOut />
            Sign out
          </button>
        </header>
        {error && <p role="alert">{error}</p>}
        {accounts && user.role === "ADMIN" ? (
          <Accounts />
        ) : (
          <Desk admin={user.role === "ADMIN"} />
        )}
      </>
    );
  return (
    <main className="auth">
      <aside>
        {logo}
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
createRoot(document.getElementById("root") as HTMLElement).render(<App />);
