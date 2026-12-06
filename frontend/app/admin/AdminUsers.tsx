"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type AdminUser = {
  user_id: number;
  name: string | null;
  email: string;
  phone_number: string | null;
  is_active: boolean;
  role: string;
};

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

// The Users tab on the admin page (styles are in page.tsx, with the other .ad- classes)
export default function AdminUsers() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    api<AdminUser[]>("/admin/users", { auth: true })
      .then((list) => active && setUsers(list))
      .catch((e) => active && setError(errorText(e, "Could not load users")));
    return () => {
      active = false;
    };
  }, []);

  async function remove(u: AdminUser) {
    if (!confirm(`Delete ${u.email}? This permanently deletes the account and all their data.`)) return;
    setError("");
    setDeletingId(u.user_id);
    try {
      await api(`/admin/users/${u.user_id}`, { method: "DELETE", auth: true });
      setUsers((list) => list && list.filter((x) => x.user_id !== u.user_id));
    } catch (e) {
      setError(errorText(e, "Could not delete user"));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="ad-glass ad-users-card">
      <h1 className="ad-title">Users</h1>
      <p className="ad-sub">{users ? `${users.length} registered` : "Everyone with an account"}</p>

      {error && <p className="ad-note err" role="alert">{error}</p>}
      {!users && !error && <p className="ad-note info" role="status">Loading users...</p>}

      {users && (
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.user_id}>
                  <td>{u.name || "—"}</td>
                  <td>{u.email}</td>
                  <td>{u.phone_number || "—"}</td>
                  <td>{u.is_active ? "Active" : "Deactivated"}</td>
                  <td>
                    {u.role === "admin" ? (
                      "Admin"
                    ) : (
                      <button type="button" className="ad-delete" aria-label={`Delete ${u.email}`}
                        disabled={deletingId !== null} onClick={() => remove(u)}>
                        {deletingId === u.user_id ? "Deleting..." : "Delete"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
