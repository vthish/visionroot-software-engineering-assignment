import { useState, useEffect } from "react";
import { listRequests } from "../../api/requests";
import type { Page, Ticket } from "../../types";
export function useRequests() {
  const [page, setPage] = useState(1);
  const [criteria, setCriteria] = useState({
    search: "",
    status: "",
    priority: "",
    category: "",
    order: "desc",
  });
  const [result, setResult] = useState<Page<Ticket>>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    setResult(undefined);
    setError("");
    const params = new URLSearchParams({ page: String(page) });
    for (const [key, value] of Object.entries(criteria))
      if (value) params.set(key, value);
    const timer = setTimeout(
      () =>
        listRequests(params)
          .then((data) => {
            if (active) {
              if (page > 1 && !data.items.length) setPage(page - 1);
              else setResult(data);
            }
          })
          .catch((e) => {
            if (active) setError(e.message);
          }),
      200,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [criteria, page]);
  function filter(key: string, value: string) {
    setPage(1);
    setNotice("");
    setCriteria({ ...criteria, [key]: value });
  }

  return {
    page,
    setPage,
    criteria,
    setCriteria,
    result,
    error,
    setError,
    notice,
    setNotice,
    filter,
  };
}
