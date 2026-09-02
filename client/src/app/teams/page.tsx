"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import CreateTeamModal from "@/components/CreateTeamModal";
import { Users, Plus, ArrowLeft, ChevronRight, Shield, Crown, UserCheck } from "lucide-react";

interface Team {
  id: string;
  name: string;
  role: string;
}

export default function TeamsPage() {
  const router = useRouter();
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreateTeamOpen, setIsCreateTeamOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      router.push("/login");
      return;
    }
    fetchTeams();
  }, []);

  const fetchTeams = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/api/teams");
      setTeams(data.teams);
    } catch (err: any) {
      setError(err.response?.data?.error || "Failed to load teams");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTeam = async (name: string) => {
    await api.post("/api/teams", { name });
    fetchTeams();
  };

  const getRoleBadge = (role: string) => {
    const upper = role.toUpperCase();
    if (upper === "OWNER") {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
          <Crown size={12} /> Owner
        </span>
      );
    }
    if (upper === "ADMIN") {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
          <Shield size={12} /> Admin
        </span>
      );
    }
    if (upper === "EDITOR") {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
          <UserCheck size={12} /> Editor
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
        Viewer
      </span>
    );
  };

  return (
    <div className="flex-1 p-6 md:p-8 max-w-5xl mx-auto w-full transition-all">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <button
            onClick={() => router.push("/dashboard")}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors mb-2 group"
          >
            <ArrowLeft size={14} className="group-hover:-translate-x-0.5 transition-transform" />
            Back to My Files
          </button>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Teams</h1>
        </div>

        <div className="flex gap-3 items-center">
          <button
            onClick={() => setIsCreateTeamOpen(true)}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-all shadow-md hover:shadow-lg"
          >
            <Plus size={16} /> New Team
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-6 text-sm font-medium text-red-600 bg-red-50/80 p-4 rounded-xl border border-red-100 shadow-sm flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-red-500"></div>
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
          <svg className="animate-spin h-8 w-8" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p className="font-medium">Loading teams...</p>
        </div>
      ) : teams.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400 bg-white/50 backdrop-blur rounded-3xl border border-slate-200/60 border-dashed shadow-sm text-center px-6">
          <div className="w-16 h-16 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-500 mb-4">
            <Users size={32} />
          </div>
          <p className="font-semibold text-lg text-slate-800">No teams yet</p>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mb-6">
            Create a team to collaborate and securely share files with your teammates.
          </p>
          <button
            onClick={() => setIsCreateTeamOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-all shadow-md hover:shadow-lg"
          >
            <Plus size={16} /> Create Your First Team
          </button>
        </div>
      ) : (
        <div className="bg-white/80 backdrop-blur-md rounded-3xl shadow-sm border border-slate-200/60 overflow-hidden divide-y divide-slate-100">
          {teams.map((team) => (
            <div
              key={team.id}
              onClick={() => router.push(`/teams/${team.id}`)}
              className="group flex justify-between items-center p-5 hover:bg-slate-50/80 cursor-pointer transition-all"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 group-hover:bg-indigo-100 flex items-center justify-center text-indigo-600 transition-colors">
                  <Users size={22} />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors">
                    {team.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">Click to view members & files</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {getRoleBadge(team.role)}
                <ChevronRight size={18} className="text-slate-300 group-hover:text-slate-600 group-hover:translate-x-0.5 transition-all" />
              </div>
            </div>
          ))}
        </div>
      )}

      <CreateTeamModal
        isOpen={isCreateTeamOpen}
        onClose={() => setIsCreateTeamOpen(false)}
        onCreate={handleCreateTeam}
      />
    </div>
  );
}