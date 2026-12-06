"use client";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type U = {
  user_id: number;
  name: string | null;
  email: string;
  phone_number: string | null;
  is_active: boolean;
  role: string;
};

export default function AdminUsers() {
  const [users, setUsers] = useState<U[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const auth = () => ({ Authorization: `Bearer ${localStorage.getItem("token") ?? ""}` });

  async function load() {
    setLoading(true);
    setError("");
    try {
      const r = await fetch(`${API}/admin/users`, { headers: auth() });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(typeof data?.detail === "string" ? data.detail : "Could not load users");
      setUsers(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load users");
    } finally {
      setLoading(false);
    }
  }

  async function remove(u: U) {
    if (!confirm(`Delete ${u.email}? This permanently deletes the account and all their data.`)) return;
    try {
      const r = await fetch(`${API}/admin/users/${u.user_id}`, { method: "DELETE", headers: auth() });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(typeof data?.detail === "string" ? data.detail : "Could not delete user");
      setUsers(list => list.filter(x => x.user_id !== u.user_id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete user");
    }
  }

  useEffect(() => { load(); }, []);

  const cell = { padding: "10px 12px", textAlign: "left" as const, borderBottom: "1px solid #ddd" };

  return (
    <div>
      <h2>Users</h2>
      {error && <p style={{ color: "#B43B52" }}>{error}</p>}
      {loading ? <p>Loading…</p> : (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr><th style={cell}>Name</th><th style={cell}>Email</th><th style={cell}>Phone</th><th style={cell}></th></tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u.user_id}>
                <td style={cell}>{u.name ?? "—"}</td>
                <td style={cell}>{u.email}</td>
                <td style={cell}>{u.phone_number ?? "—"}</td>
                <td style={cell}>
                  {u.role === "admin" ? "Admin" : <button onClick={() => remove(u)}>Delete</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}