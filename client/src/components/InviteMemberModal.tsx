"use client";

import { useState } from "react";
import { X, UserPlus, Mail, Shield, Eye, Edit3, ShieldAlert, Loader2 } from "lucide-react";

interface InviteMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInvite: (email: string, role: string) => Promise<void>;
}

const ROLES = [
  {
    id: "VIEWER",
    name: "Viewer",
    description: "Can view and download team files",
    icon: Eye,
    color: "text-blue-600 bg-blue-50 border-blue-200",
  },
  {
    id: "EDITOR",
    name: "Editor",
    description: "Can view, upload, and rename files",
    icon: Edit3,
    color: "text-amber-600 bg-amber-50 border-amber-200",
  },
  {
    id: "ADMIN",
    name: "Admin",
    description: "Can view, upload, rename, delete, and manage shares",
    icon: ShieldAlert,
    color: "text-purple-600 bg-purple-50 border-purple-200",
  },
];

export default function InviteMemberModal({
  isOpen,
  onClose,
  onInvite,
}: InviteMemberModalProps) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("VIEWER");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter an email address");
      return;
    }

    setLoading(true);
    setError("");
    try {
      await onInvite(trimmedEmail, role);
      setEmail("");
      setRole("VIEWER");
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Failed to invite member");
    } finally {
      setLoading(false);
    }
  };

  const selectedRoleInfo = ROLES.find((r) => r.id === role) || ROLES[0];

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 transition-all animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden border border-white/20 transform transition-all scale-100">
        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600">
              <UserPlus size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 leading-none mb-1">Invite Member</h2>
              <p className="text-xs text-slate-500 font-medium">Add a collaborator to your team</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/50 rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          {error && (
            <div className="mb-5 text-sm font-medium text-red-600 bg-red-50 p-3 rounded-xl border border-red-100 flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-red-500"></div>
              {error}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 mb-1.5">
                <Mail size={15} className="text-slate-400" /> Email Address
              </label>
              <input
                type="email"
                autoFocus
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError("");
                }}
                placeholder="colleague@example.com"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition-all text-sm placeholder:text-slate-400 text-slate-900"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 mb-1.5">
                <Shield size={15} className="text-slate-400" /> Role & Permissions
              </label>
              <div className="relative">
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition-all text-sm font-medium text-slate-800 cursor-pointer appearance-none pr-10"
                >
                  <option value="VIEWER">Viewer (Read-only)</option>
                  <option value="EDITOR">Editor (Upload & Rename)</option>
                  <option value="ADMIN">Admin (Full Team Management)</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>

              {/* Role badge and info */}
              <div className="mt-3 p-3 bg-slate-50/80 rounded-xl border border-slate-100 flex items-start gap-3">
                <div className={`p-1.5 rounded-lg border text-xs font-semibold ${selectedRoleInfo.color}`}>
                  <selectedRoleInfo.icon size={16} />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800">{selectedRoleInfo.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{selectedRoleInfo.description}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 mt-6">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !email.trim()}
              className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md hover:shadow-lg"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Inviting...
                </>
              ) : (
                <>
                  <UserPlus size={16} />
                  Send Invite
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
