"use client";
import { useState, useEffect } from "react";
import { store, User } from "@/lib/store";
import { Trash2, Edit2, Plus } from "lucide-react";

export default function AdminDashboard() {
  const [users, setUsers] = useState<User[]>(store.getUsers());
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState({ email: "", password: "", role: "user" as "user" | "admin" });

  const refresh = () => setUsers(store.getUsers());

  useEffect(() => {
    const unsub = store.subscribe(refresh);
    return unsub;
  }, []);

  const addUser = () => {
    if (!form.email) return;
    const newUser = store.registerUser(form.email, "DCOIN", form.role);
    if (newUser.success && newUser.user) {
      store.updateUser(newUser.user.id, { password: form.password });
      refresh();
      setForm({ email: "", password: "", role: "user" });
    }
  };

  const saveEdit = () => {
    if (!editing) return;
    store.updateUser(editing.id, { email: form.email, password: form.password, role: form.role });
    setEditing(null);
    setForm({ email: "", password: "", role: "user" });
    refresh();
  };

  const remove = (id: string) => {
    store.deleteUser(id);
    refresh();
  };

  return (
    <main className="min-h-screen p-6 space-y-6">
      <h1 className="text-2xl font-bold">Admin Dashboard</h1>

      <section className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-4 space-y-3">
        <h2 className="font-semibold">{editing ? "Edit User" : "Add User"}</h2>
        <div className="grid gap-2">
          <input className="rounded bg-[#0a0e18] border border-[#1E293B] p-2" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className="rounded bg-[#0a0e18] border border-[#1E293B] p-2" type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <select className="rounded bg-[#0a0e18] border border-[#1E293B] p-2" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as any })}>
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
          <button onClick={editing ? saveEdit : addUser} className="rounded bg-[#10B981] py-2 font-semibold text-[#0B0F19] flex items-center justify-center gap-1.5">
            {editing ? <Edit2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {editing ? "Save" : "Add User"}
          </button>
          {editing && <button onClick={() => { setEditing(null); setForm({ email: "", password: "", role: "user" }); }} className="rounded bg-[#1B2540] py-2">Cancel</button>}
        </div>
      </section>

      <section className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-4">
        <h2 className="font-semibold mb-3">Users</h2>
        <div className="space-y-2">
          {users.map((u) => (
            <div key={u.id} className="flex items-center justify-between p-3 rounded-xl bg-[#0a0e18] border border-[#1E293B]">
              <div className="flex flex-col min-w-0">
                <span className="font-semibold truncate">{u.email}</span>
                <span className="text-xs text-[#bbcabf]">{u.role} · {u.balance} DC</span>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => { setEditing(u); setForm({ email: u.email, password: u.password || "", role: u.role }); }} className="p-2 rounded-lg bg-[#1B2540] hover:bg-[#262a35]">
                  <Edit2 className="w-4 h-4" />
                </button>
                <button onClick={() => remove(u.id)} className="p-2 rounded-lg bg-[#93000a]/30 text-[#ffb4ab] hover:bg-[#93000a]/50">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}