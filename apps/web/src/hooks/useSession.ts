import { useState, useEffect } from "react";
import { session } from "../api/auth";
import type { User } from "../types";
export function useSession() {
  const [accounts, setAccounts] = useState(false);
  const [user, setUser] = useState<User | null>();

  const [error, setError] = useState("");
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
    session()
      .then(setUser)
      .catch((e) => {
        if (e.code !== 401) setError(e.message);
        setUser(null);
      });
  }, []);

  return { user, setUser, accounts, setAccounts, error, setError };
}
