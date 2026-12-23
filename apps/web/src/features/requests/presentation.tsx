export const categories = ["Technical", "Account", "Billing", "Other"];
export const priorities = ["LOW", "MEDIUM", "HIGH"];
export const statuses = ["PENDING", "IN_PROGRESS", "RESOLVED", "CANCELLED"];
export const pretty = (value: string) =>
  value[0].toUpperCase() + value.slice(1).toLowerCase().replace("_", " ");
export const date = (s: string) =>
  new Date(s).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export function options(values: string[]) {
  return values.map((v) => (
    <option key={v} value={v}>
      {pretty(v)}
    </option>
  ));
}
export function Badge({ value }: { value: string }) {
  return <span className={`badge ${value}`}>{pretty(value)}</span>;
}
