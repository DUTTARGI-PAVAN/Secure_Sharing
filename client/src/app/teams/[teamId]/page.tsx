"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface Member {
  id: string;
  role: string;
  user: { id: string; name: string | null; email: string };
}

interface FileItem {
  id: string;
  name: string;
  size: number;
}

export default function TeamDetailPage() {
  const params = useParams();
  const router = useRouter();
  const teamId = params.teamId as string;

  const [members, setMembers] = useState<Member[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchData();
  }, [teamId]);

  const fetchData = async () => {
    try {
      const [membersRes, filesRes] = await Promise.all([
        api.get(`/api/teams/${teamId}/members`),
        api.get(`/api/folders`, { params: { teamId } }),
      ]);
      setMembers(membersRes.data.members);
      setFiles(filesRes.data.files);
    } catch (err: any) {
      setError(err.response?.data?.error || "Failed to load team");
    } finally {
      setLoading(false);
    }
  };

  const handleInvite = async () => {
    const email = prompt("Invite by email:");
    if (!email) return;
    const role = prompt("Role (VIEWER, EDITOR, ADMIN):", "VIEWER") || "VIEWER";
    try {
      await api.post(`/api/teams/${teamId}/members`, { email, role: role.toUpperCase() });
      fetchData();
    } catch (err: any) {
      alert(err.response?.data?.error || "Failed to invite");
    }
  };

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { data } = await api.post("/api/files/upload-url", {
        fileName: file.name,
        fileType: file.type || "application/octet-stream",
        fileSize: file.size,
        teamId,
      });
      await fetch(data.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      await api.patch(`/api/files/${data.fileId}/confirm`);
      fetchData();
    } catch (err: any) {
      setError(err.response?.data?.error || "Upload failed");
    }
  };

  if (loading) return <p className="p-6 text-gray-500">Loading...</p>;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-2xl mx-auto">
        <button
          onClick={() => router.push("/teams")}
          className="text-sm text-gray-600 hover:underline mb-4"
        >
          ← Back to teams
        </button>

        {error && (
          <div className="mb-4 text-sm text-red-600 bg-red-50 p-2 rounded">{error}</div>
        )}

        <div className="bg-white rounded-lg shadow p-4 mb-6">
          <div className="flex justify-between items-center mb-3">
            <h2 className="font-bold">Members</h2>
            <button
              onClick={handleInvite}
              className="text-sm bg-black text-white px-3 py-1 rounded hover:bg-gray-800"
            >
              + Invite
            </button>
          </div>
          {members.map((m) => (
            <div key={m.id} className="flex justify-between py-2 text-sm border-t">
              <span>{m.user.name || m.user.email}</span>
              <span className="text-gray-500">{m.role}</span>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-lg shadow p-4">
          <div className="flex justify-between items-center mb-3">
            <h2 className="font-bold">Team Files</h2>
            <label className="text-sm bg-black text-white px-3 py-1 rounded cursor-pointer hover:bg-gray-800">
              Upload
              <input type="file" onChange={handleFileInput} className="hidden" />
            </label>
          </div>
          {files.length === 0 ? (
            <p className="text-sm text-gray-500">No files yet.</p>
          ) : (
            files.map((f) => (
              <div key={f.id} className="py-2 text-sm border-t">
                {f.name}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}