"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface Team {
  id: string;
  name: string;
  role: string;
}

export default function TeamsPage() {
  const router = useRouter();
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchTeams();
  }, []);

  const fetchTeams = async () => {
    try {
      const { data } = await api.get("/api/teams");
      setTeams(data.teams);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTeam = async () => {
    const name = prompt("Team name:");
    if (!name) return;
    try {
      await api.post("/api/teams", { name });
      fetchTeams();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-2xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold">My Teams</h1>
          <div className="flex gap-3">
            <button
              onClick={() => router.push("/dashboard")}
              className="text-sm text-gray-600 hover:text-black underline"
            >
              My Files
            </button>
            <button
              onClick={handleCreateTeam}
              className="text-sm bg-black text-white px-3 py-1.5 rounded hover:bg-gray-800"
            >
              + New team
            </button>
          </div>
        </div>

        {loading ? (
          <p className="text-gray-500">Loading...</p>
        ) : teams.length === 0 ? (
          <p className="text-gray-500">No teams yet. Create one to get started.</p>
        ) : (
          <div className="bg-white rounded-lg shadow divide-y">
            {teams.map((team) => (
              <div
                key={team.id}
                className="flex justify-between items-center p-4 hover:bg-gray-50 cursor-pointer"
                onClick={() => router.push(`/teams/${team.id}`)}
              >
                <span className="font-medium">{team.name}</span>
                <span className="text-xs bg-gray-100 px-2 py-1 rounded text-gray-600">
                  {team.role}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}