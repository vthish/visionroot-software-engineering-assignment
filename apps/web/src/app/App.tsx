import { LogOut } from "lucide-react";
import { Logo } from "../components/Logo";
import { Accounts } from "../features/admin/Accounts";
import { Desk } from "../pages/Desk";
import { AuthPage } from "../pages/AuthPage";
import { useSession } from "../hooks/useSession";
import { logout } from "../api/auth";
export function App() {
  const { user, setUser, accounts, setAccounts, error, setError } =
    useSession();
  if (user === undefined)
    return <main role="status">Opening service desk...</main>;
  if (user)
    return (
      <>
        <header>
          <Logo />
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
                await logout();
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

  return <AuthPage signedIn={setUser} error={error} setError={setError} />;
}
