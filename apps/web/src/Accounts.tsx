import { useEffect, useState } from "react";
import { api, type User } from "./api";
export function Accounts() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: User[]; totalPages: number }>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    setData(undefined);
    setError("");
    api<typeof data>(`/users?page=${page}`)
      .then((v) => {
        if (live) setData(v);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [page]);
  async function toggle(user: User) {
    if (
      !confirm(`${(user.active ? "Deactivate " : "Activate ") + user.email}?`)
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const changed = await api<User>(`/users/${user.id}/active`, "PATCH", {
        active: !user.active,
      });
      setData(
        (old) =>
          old && {
            ...old,
            items: old.items.map((u) => (u.id === user.id ? changed : u)),
          },
      );
      setNotice(
        changed.active
          ? "Account activated."
          : "Account deactivated and sessions revoked.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main>
      <h1>User accounts</h1>
      <p className="mt-2 mb-7">Manage access to the service desk.</p>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Loading accounts...</p>}
      {data && (
        <section className="panel">
          {data.items.map((user) => (
            <div key={user.id} className="account">
              <div>
                <strong>{user.name}</strong>
                <p>{user.email}</p>
              </div>
              <span className={user.active ? "badge RESOLVED" : "badge"}>
                {user.active ? "Active" : "Inactive"}
              </span>
              {user.role === "ADMIN" ? (
                <strong>Admin</strong>
              ) : (
                <button
                  disabled={busy}
                  type="button"
                  className={user.active ? "danger" : ""}
                  onClick={() => toggle(user)}
                >
                  {user.active ? "Deactivate" : "Activate"}
                </button>
              )}
            </div>
          ))}
          <footer>
            <button
              type="button"
              disabled={page === 1 || busy}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            {page} / {data.totalPages}
            <button
              type="button"
              disabled={page === data.totalPages || busy}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </footer>
        </section>
      )}
    </main>
  );
}
