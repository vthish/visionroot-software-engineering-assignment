import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  Plus,
  Search,
  ChevronRight,
  Inbox,
  X,
  ArrowUpDown,
  SlidersHorizontal,
  Trash2,
  FileText,
} from "lucide-react";
import { api, type User } from "./api";
type Ticket = {
  id: string;
  version: number;
  title: string;
  description: string;
  status: string;
  priority: string;
  category: string;
  owner: User;
  createdAt: string;
};
type Page = { items: Ticket[]; total: number; totalPages: number };
const categories = ["Technical", "Account", "Billing", "Other"];
const priorities = ["LOW", "MEDIUM", "HIGH"];
const statuses = ["PENDING", "IN_PROGRESS", "RESOLVED", "CANCELLED"];
const pretty = (value: string) =>
  value[0].toUpperCase() + value.slice(1).toLowerCase().replace("_", " ");
const date = (s: string) =>
  new Date(s).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
function options(values: string[]) {
  return values.map((v) => (
    <option key={v} value={v}>
      {pretty(v)}
    </option>
  ));
}
function Badge({ value }: { value: string }) {
  return <span className={`badge ${value}`}>{pretty(value)}</span>;
}
export function Desk({ admin }: { admin: boolean }) {
  const [page, setPage] = useState(1);
  const [criteria, setCriteria] = useState({
    search: "",
    status: "",
    priority: "",
    category: "",
    order: "desc",
  });
  const [result, setResult] = useState<Page>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState("");
  const [ticket, setTicket] = useState<Ticket>();

  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const filters = useRef<HTMLDetailsElement>(null);
  function closeFilters() {
    if (filters.current) {
      filters.current.open = false;
      filters.current.querySelector("summary")?.focus();
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true;
    setResult(undefined);
    setError("");
    const params = new URLSearchParams({ page: String(page) });
    for (const [key, value] of Object.entries(criteria))
      if (value) params.set(key, value);
    const timer = setTimeout(
      () =>
        api<Page>(`/requests?${params}`)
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
  function open(view: string, row?: Ticket) {
    setProblem("");
    setNotice("");
    setMode(view);
    setTicket(row);
    dialog.current?.showModal();
  }
  async function details(row: Ticket) {
    try {
      open("details", await api<Ticket>(`/requests/${row.id}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function save(data: object, status = false) {
    setBusy(true);
    setProblem("");
    try {
      const path = ticket
        ? `/requests/${ticket.id}${status ? "/status" : ""}`
        : "/requests";
      await api(path, ticket ? "PATCH" : "POST", data, ticket?.version);
      dialog.current?.close();
      setNotice(ticket ? "Request updated." : "Request submitted.");
      setCriteria((c) => ({ ...c }));
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (!String(data.title).trim() || !String(data.description).trim()) {
      setProblem("Enter a title and description.");
      return;
    }
    void save(data);
  }
  const active = ticket && ["PENDING", "IN_PROGRESS"].includes(ticket.status);
  return (
    <main>
      <div className="flex items-center justify-between gap-4 flex-wrap mb-7">
        <div>
          <h1>{admin ? "Service queue" : "My requests"}</h1>
          <p className="mt-2">
            {admin
              ? "Review and route incoming service requests."
              : "Track your requests and follow their progress."}
          </p>
        </div>
        {!admin && (
          <button
            type="button"
            className="primary"
            onClick={() => open("New request")}
          >
            <Plus />
            New request
          </button>
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
      <section className="panel">
        <div className="tools">
          <label className="search">
            <Search />
            <input
              type="search"
              aria-label="Search requests"
              placeholder="Search requests..."
              value={criteria.search}
              onChange={(e) => filter("search", e.target.value)}
            />
          </label>
          <details
            ref={filters}
            onKeyDown={(e) => {
              if (e.key === "Escape") closeFilters();
            }}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget))
                e.currentTarget.open = false;
            }}
          >
            <summary>
              <SlidersHorizontal />
              Filters{" "}
              {["status", "category", "priority"].filter(
                (k) => criteria[k as keyof typeof criteria],
              ).length || ""}
            </summary>
            <div className="filters">
              {Object.entries({
                status: statuses,
                priority: priorities,
                category: categories,
              }).map(([k, values]) => (
                <label key={k}>
                  {pretty(k)}
                  <select
                    value={criteria[k as keyof typeof criteria]}
                    onChange={(e) => filter(k, e.target.value)}
                  >
                    <option value="">All</option>
                    {options(values)}
                  </select>
                </label>
              ))}
              <button
                type="button"
                onClick={() => {
                  setCriteria({
                    search: "",
                    status: "",
                    priority: "",
                    category: "",
                    order: "desc",
                  });
                  setPage(1);
                  closeFilters();
                }}
              >
                Clear all
              </button>
            </div>
          </details>
          <button
            type="button"
            onClick={() =>
              filter("order", criteria.order === "desc" ? "asc" : "desc")
            }
          >
            <ArrowUpDown />
            {criteria.order === "desc" ? "Newest" : "Oldest"}
          </button>
        </div>
        {error ? (
          <p role="alert">
            {error}
            <button type="button" onClick={() => setCriteria({ ...criteria })}>
              Retry
            </button>
          </p>
        ) : !result ? (
          <p className="empty" role="status">
            Loading requests...
          </p>
        ) : !result.total ? (
          <div className="empty">
            <Inbox />
            <h2>No requests found</h2>
            <p>
              {admin || Object.values(criteria).filter(Boolean).length > 1
                ? "Try changing your filters."
                : "Submit a request to get help from the team."}
            </p>
          </div>
        ) : (
          <>
            <div className="row caption">
              <span>Request</span>
              <span>Category</span>
              <span>Priority</span>
              <span>Status</span>
              <span>Created</span>
            </div>
            {result.items.map((row) => (
              <button
                type="button"
                className="row"
                key={row.id}
                onClick={() => details(row)}
              >
                <span className="subject">
                  <FileText />
                  <span>
                    {row.title}
                    <em>{admin ? row.owner.name : `#${row.id.slice(0, 8)}`}</em>
                  </span>
                </span>
                <span>{row.category}</span>
                <Badge value={row.priority} />
                <Badge value={row.status} />
                <span>{date(row.createdAt)}</span>
                <ChevronRight />
              </button>
            ))}
            <footer>
              <span>
                {result.total} {result.total === 1 ? "request" : "requests"}
              </span>
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              {page} / {result.totalPages}
              <button
                type="button"
                disabled={page >= result.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </footer>
          </>
        )}
      </section>
      <dialog ref={dialog} aria-label="Request" onClose={() => setMode("")}>
        <div className="flex items-center justify-between">
          <h2>{mode === "details" ? "Request details" : mode}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        {mode === "details" && ticket ? (
          <article>
            <h2>{ticket.title}</h2>
            <div className="flex gap-3 flex-wrap">
              <Badge value={ticket.status} />
              <Badge value={ticket.priority} />
              {ticket.category}
            </div>
            <p className="whitespace-pre-wrap">{ticket.description}</p>
            <p>
              {ticket.owner.name} · {date(ticket.createdAt)}
            </p>
            <div className="actions">
              {active && (
                <button
                  type="button"
                  className="danger"
                  disabled={busy}
                  onClick={() => {
                    if (confirm("Cancel this request permanently?"))
                      void save({ status: "CANCELLED" }, true);
                  }}
                >
                  <Trash2 />
                  Cancel request
                </button>
              )}
              {admin && active && (
                <button
                  type="button"
                  disabled={busy}
                  className="primary"
                  onClick={() =>
                    save(
                      {
                        status:
                          ticket.status === "PENDING"
                            ? "IN_PROGRESS"
                            : "RESOLVED",
                      },
                      true,
                    )
                  }
                >
                  {ticket.status === "PENDING" ? "Start work" : "Resolve"}
                </button>
              )}
              {!admin && ticket.status === "PENDING" && (
                <button
                  type="button"
                  className="primary"
                  onClick={() => setMode("Edit request")}
                >
                  Edit request
                </button>
              )}
            </div>
          </article>
        ) : (
          mode && (
            <form onSubmit={submit}>
              <label>
                Title
                <input
                  name="title"
                  defaultValue={ticket?.title}
                  maxLength={150}
                  required
                />
              </label>
              <label>
                Description
                <textarea
                  name="description"
                  defaultValue={ticket?.description}
                  rows={5}
                  maxLength={5000}
                  required
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label>
                  Category
                  <select name="category" defaultValue={ticket?.category}>
                    {options(categories)}
                  </select>
                </label>
                <label>
                  Priority
                  <select
                    name="priority"
                    defaultValue={ticket?.priority ?? "MEDIUM"}
                  >
                    {options(priorities)}
                  </select>
                </label>
              </div>
              <button type="submit" disabled={busy} className="primary">
                {ticket ? "Save changes" : "Submit request"}
              </button>
            </form>
          )
        )}
        {problem && <p role="alert">{problem}</p>}
      </dialog>
    </main>
  );
}
