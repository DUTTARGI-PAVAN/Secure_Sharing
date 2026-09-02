"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import InviteMemberModal from "@/components/InviteMemberModal";
import CreateFolderModal from "@/components/CreateFolderModal";
import ShareModal from "@/components/ShareModal";
import {
  Users,
  UserPlus,
  ArrowLeft,
  Folder,
  FolderPlus,
  File as FileIcon,
  UploadCloud,
  Download,
  Share2,
  Trash2,
  Crown,
  Shield,
  UserCheck,
  Eye,
  MoreVertical,
  Loader2,
  Edit2
} from "lucide-react";

interface Member {
  id: string;
  role: string;
  user: { id: string; name: string | null; email: string };
}

interface FileItem {
  id: string;
  name: string;
  size: number;
  mimeType?: string;
  createdAt?: string;
  uploadedAt?: string | null;
}

interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
}

export default function TeamDetailPage() {
  const params = useParams();
  const router = useRouter();
  const teamId = params.teamId as string;

  const [members, setMembers] = useState<Member[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"files" | "members">("files");

  // Modals
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const [shareModalFile, setShareModalFile] = useState<FileItem | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      router.push("/login");
      return;
    }
    fetchData();
  }, [teamId]);

  const fetchData = async () => {
    setLoading(true);
    setError("");
    try {
      const [membersRes, foldersRes] = await Promise.all([
        api.get(`/api/teams/${teamId}/members`),
        api.get(`/api/folders`, { params: { teamId } }),
      ]);
      setMembers(membersRes.data.members);
      setFiles(foldersRes.data.files || []);
      setFolders(foldersRes.data.folders || []);
    } catch (err: any) {
      setError(err.response?.data?.error || "Failed to load team data");
    } finally {
      setLoading(false);
    }
  };

  const handleInvite = async (email: string, role: string) => {
    await api.post(`/api/teams/${teamId}/members`, {
      email,
      role: role.toUpperCase(),
    });
    fetchData();
  };

  const handleCreateFolder = async (name: string) => {
    await api.post("/api/folders", {
      name,
      teamId,
    });
    fetchData();
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!confirm("Are you sure you want to remove this member?")) return;
    try {
      await api.delete(`/api/teams/${teamId}/members/${memberId}`);
      fetchData();
    } catch (err: any) {
      setError(err.response?.data?.error || "Failed to remove member");
    }
  };

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError("");
    try {
      const { data } = await api.post("/api/files/upload-url", {
        fileName: file.name,
        fileType: file.type || "application/octet-stream",
        fileSize: file.size,
        teamId,
      });

      const uploadRes = await fetch(data.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });

      if (!uploadRes.ok) {
        throw new Error(`Upload failed with status ${uploadRes.status}`);
      }

      await api.patch(`/api/files/${data.fileId}/confirm`);
      fetchData();
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (id: string, name: string) => {
    try {
      const { data } = await api.get(`/api/files/${id}/download-url`);
      const link = document.createElement("a");
      link.href = data.downloadUrl;
      link.download = name;
      link.click();
    } catch (err: any) {
      setError(err.response?.data?.error || "Failed to download file");
    }
  };

  const handleDeleteFile = async (id: string) => {
    if (!confirm("Delete this file?")) return;
    try {
      await api.delete(`/api/files/${id}`);
      setFiles((prev) => prev.filter((f) => f.id !== id));
    } catch (err: any) {
      setError(err.response?.data?.error || "Failed to delete file");
    }
  };

  const formatSize = (bytes: number) => {
    if (!bytes) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
        <Eye size={12} /> Viewer
      </span>
    );
  };

  return (
    <div className="flex-1 p-6 md:p-8 max-w-5xl mx-auto w-full transition-all">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <button
            onClick={() => router.push("/teams")}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors mb-2 group"
          >
            <ArrowLeft size={14} className="group-hover:-translate-x-0.5 transition-transform" />
            Back to Teams
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-100 flex items-center justify-center text-indigo-600">
              <Users size={20} />
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
              Team Workspace
            </h1>
          </div>
        </div>

        <div className="flex gap-3 items-center">
          <button
            onClick={() => setIsInviteOpen(true)}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 hover:text-slate-900 transition-all shadow-sm"
          >
            <UserPlus size={16} /> Invite Member
          </button>
          <button
            onClick={() => setIsCreateFolderOpen(true)}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 hover:text-slate-900 transition-all shadow-sm"
          >
            <FolderPlus size={16} /> New Folder
          </button>
          <label className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-all shadow-md hover:shadow-lg cursor-pointer">
            <UploadCloud size={16} />
            {uploading ? "Uploading..." : "Upload File"}
            <input type="file" onChange={handleFileInput} disabled={uploading} className="hidden" />
          </label>
        </div>
      </div>

      {error && (
        <div className="mb-6 text-sm font-medium text-red-600 bg-red-50/80 p-4 rounded-xl border border-red-100 shadow-sm flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-red-500"></div>
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 mb-6 border-b border-slate-200/80 pb-3">
        <button
          onClick={() => setActiveTab("files")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
            activeTab === "files"
              ? "bg-slate-900 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <FileIcon size={16} /> Files ({files.length + folders.length})
        </button>
        <button
          onClick={() => setActiveTab("members")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
            activeTab === "members"
              ? "bg-slate-900 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <Users size={16} /> Members ({members.length})
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
          <Loader2 size={32} className="animate-spin" />
          <p className="font-medium">Loading workspace...</p>
        </div>
      ) : activeTab === "files" ? (
        /* Team Files tab */
        files.length === 0 && folders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 bg-white/50 backdrop-blur rounded-3xl border border-slate-200/60 border-dashed shadow-sm text-center px-6">
            <Folder size={48} className="mb-4 text-slate-300" />
            <p className="font-semibold text-lg text-slate-700">No team files yet</p>
            <p className="text-sm text-slate-500 mt-1 mb-6">
              Upload a file or create a folder to start sharing with your team.
            </p>
            <label className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-all shadow-md hover:shadow-lg cursor-pointer">
              <UploadCloud size={16} /> Upload First File
              <input type="file" onChange={handleFileInput} className="hidden" />
            </label>
          </div>
        ) : (
          <div className="bg-white/80 backdrop-blur-md rounded-3xl shadow-sm border border-slate-200/60 overflow-hidden">
            <div className="divide-y divide-slate-100">
              {/* Folders */}
              {folders.map((folder) => (
                <div
                  key={folder.id}
                  className="group flex justify-between items-center p-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="flex items-center gap-4 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-sky-50 flex items-center justify-center text-sky-500">
                      <Folder fill="currentColor" size={20} className="opacity-80" />
                    </div>
                    <span className="font-medium text-slate-800">{folder.name}</span>
                  </div>
                </div>
              ))}

              {/* Files */}
              {files.map((file) => (
                <div
                  key={file.id}
                  className="group flex justify-between items-center p-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="flex items-center gap-4 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500">
                      <FileIcon size={20} />
                    </div>
                    <div>
                      <p className="font-medium text-slate-800">{file.name}</p>
                      <p className="text-xs font-medium text-slate-400 mt-0.5">
                        {formatSize(file.size)}
                        {file.createdAt &&
                          ` • ${new Date(file.createdAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => setShareModalFile(file)}
                      className="p-2 text-slate-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                      title="Share"
                    >
                      <Share2 size={18} />
                    </button>
                    <button
                      onClick={() => handleDownload(file.id, file.name)}
                      className="p-2 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded-lg transition-colors"
                      title="Download"
                    >
                      <Download size={18} />
                    </button>
                    <button
                      onClick={() => handleDeleteFile(file.id)}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      ) : (
        /* Team Members tab */
        <div className="bg-white/80 backdrop-blur-md rounded-3xl shadow-sm border border-slate-200/60 overflow-hidden divide-y divide-slate-100">
          {members.map((m) => {
            const displayName = m.user.name || m.user.email.split("@")[0];
            const initials = displayName.slice(0, 2).toUpperCase();

            return (
              <div
                key={m.id}
                className="group flex justify-between items-center p-4 hover:bg-slate-50/80 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center">
                    {initials}
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-slate-800">
                      {m.user.name ? m.user.name : m.user.email}
                    </p>
                    <p className="text-xs text-slate-400">{m.user.email}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {getRoleBadge(m.role)}
                  {m.role.toUpperCase() !== "OWNER" && (
                    <button
                      onClick={() => handleRemoveMember(m.id)}
                      className="opacity-0 group-hover:opacity-100 p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                      title="Remove Member"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modals */}
      <InviteMemberModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        onInvite={handleInvite}
      />

      <CreateFolderModal
        isOpen={isCreateFolderOpen}
        onClose={() => setIsCreateFolderOpen(false)}
        onCreate={handleCreateFolder}
      />

      {shareModalFile && (
        <ShareModal
          fileId={shareModalFile.id}
          fileName={shareModalFile.name}
          onClose={() => setShareModalFile(null)}
        />
      )}
    </div>
  );
}