"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import ShareModal from "@/components/ShareModal";
import CreateFolderModal from "@/components/CreateFolderModal";
import { shouldUseChunkedUpload, uploadFileChunked } from "@/lib/chunkedUpload";
import { Folder, File as FileIcon, UploadCloud, Trash2, Download, Share2, LogOut, Users, FolderPlus, Home, ChevronRight, Edit2 } from "lucide-react";

interface FileItem {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  createdAt: string;
  uploadedAt: string | null;
}

interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
}

export default function DashboardPage() {
  const router = useRouter();
  const [files, setFiles] = useState<FileItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState("");
  const [shareModalFile, setShareModalFile] = useState<FileItem | null>(null);
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [notifications, setNotifications] = useState<string[]>([]);

  // Folder navigation state
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<FolderItem[]>([]); // path from root to current folder

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      router.push("/login");
      return;
    }
    fetchContents(currentFolderId);
  }, [currentFolderId]);

  useEffect(() => {
    checkNotifications();
  }, []);

  const fetchContents = async (folderId: string | null) => {
    setLoading(true);
    try {
      const res = await api.get("/api/folders", {
        params: folderId ? { folderId } : {},
      });
      setFolders(res.data.folders);
      setFiles(res.data.files);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const openFolder = (folder: FolderItem) => {
    setBreadcrumbs((prev) => [...prev, folder]);
    setCurrentFolderId(folder.id);
  };

  const goToBreadcrumb = (index: number) => {
    // index -1 means "root"
    if (index === -1) {
      setBreadcrumbs([]);
      setCurrentFolderId(null);
      return;
    }
    const newCrumbs = breadcrumbs.slice(0, index + 1);
    setBreadcrumbs(newCrumbs);
    setCurrentFolderId(newCrumbs[newCrumbs.length - 1].id);
  };

  const handleCreateFolder = async (name: string) => {
    await api.post("/api/folders", {
      name,
      parentId: currentFolderId,
    });
    fetchContents(currentFolderId);
  };

  const handleDeleteFolder = async (folderId: string) => {
    if (!confirm("Delete this folder? Files inside will move to the parent level.")) return;
    try {
      await api.delete(`/api/folders/${folderId}`);
      fetchContents(currentFolderId);
    } catch (err) {
      console.error(err);
    }
  };

  const uploadFile = async (file: File) => {
    setUploading(true);
    setUploadProgress(0);
    setError("");
    try {
      if (shouldUseChunkedUpload(file)) {
        // Large file — use chunked multipart upload
        await uploadFileChunked(file, currentFolderId, (percent) => {
          setUploadProgress(percent);
        });
      } else {
        // Small file — use simple single-shot upload
        const { data } = await api.post("/api/files/upload-url", {
          fileName: file.name,
          fileType: file.type || "application/octet-stream",
          fileSize: file.size,
          folderId: currentFolderId,
        });

        const uploadRes = await fetch(data.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file,
        });

        if (!uploadRes.ok) {
          const text = await uploadRes.text();
          console.error("S3 upload failed:", uploadRes.status, text);
          throw new Error(`S3 upload failed with status ${uploadRes.status}`);
        }

        await api.patch(`/api/files/${data.fileId}/confirm`);
      }

      await fetchContents(currentFolderId);
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || "Upload failed");
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadFile(file);
  };

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragActive(false);
      const file = e.dataTransfer.files?.[0];
      if (file) uploadFile(file);
    },
    [currentFolderId]
  );

  const handleDownload = async (id: string, name: string) => {
    const { data } = await api.get(`/api/files/${id}/download-url`);
    const link = document.createElement("a");
    link.href = data.downloadUrl;
    link.download = name;
    link.click();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this file?")) return;
    try {
      await api.delete(`/api/files/${id}`);
      setFiles((prev) => prev.filter((f) => f.id !== id));
    } catch (err) {
      console.error(err);
    }
  };

  const handleRename = async (id: string, currentName: string) => {
    const newName = prompt("New file name:", currentName);
    if (!newName || newName === currentName) return;
    try {
      const { data } = await api.patch(`/api/files/${id}`, { name: newName });
      setFiles((prev) =>
        prev.map((f) => (f.id === id ? { ...f, name: data.file.name } : f))
      );
    } catch (err) {
      console.error(err);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    router.push("/login");
  };

  const checkNotifications = async () => {
    try {
      const { data } = await api.get("/api/notifications");
      if (data.notifications.length > 0) {
        setNotifications(data.notifications.map((n: any) => n.message));
        await api.patch("/api/notifications/mark-read");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="flex-1 p-6 md:p-8 max-w-5xl mx-auto w-full transition-all">
      {notifications.length > 0 && (
        <div className="fixed top-4 right-4 z-50 space-y-2 max-w-sm">
          {notifications.map((msg, i) => (
            <div
              key={i}
              className="bg-white border border-yellow-300 shadow-lg rounded-lg p-4 flex justify-between items-start gap-3"
            >
              <p className="text-sm text-gray-700">⚠️ {msg}</p>
              <button
                onClick={() =>
                  setNotifications((prev) => prev.filter((_, idx) => idx !== i))
                }
                className="text-gray-400 hover:text-black shrink-0"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">My Files</h1>
        <div className="flex gap-3 items-center">
          <button
            onClick={() => router.push("/teams")}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 hover:text-slate-900 transition-all shadow-sm"
          >
            <Users size={16} /> Teams
          </button>
          <button
            onClick={() => setIsCreateFolderOpen(true)}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-all shadow-md hover:shadow-lg"
          >
            <FolderPlus size={16} /> New Folder
          </button>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-600 bg-red-50 border border-red-100 rounded-xl hover:bg-red-100 transition-all shadow-sm ml-2"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>

      {/* Breadcrumbs */}
      <div className="flex items-center flex-wrap gap-2 mb-8 text-sm font-medium text-slate-500 bg-white/50 backdrop-blur p-3 rounded-2xl border border-slate-200/60 shadow-sm w-fit">
        <button onClick={() => goToBreadcrumb(-1)} className="hover:text-slate-900 transition-colors flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-slate-100">
          <Home size={16} />
          Home
        </button>
        {breadcrumbs.map((crumb, i) => (
          <span key={crumb.id} className="flex items-center gap-2">
            <ChevronRight size={14} className="text-slate-300" />
            <button
              onClick={() => goToBreadcrumb(i)}
              className="hover:text-slate-900 transition-colors px-2 py-1 rounded-md hover:bg-slate-100"
            >
              {crumb.name}
            </button>
          </span>
        ))}
      </div>

      {error && (
        <div className="mb-6 text-sm font-medium text-red-600 bg-red-50/80 p-4 rounded-xl border border-red-100 shadow-sm flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-red-500"></div>
          {error}
        </div>
      )}

      {/* Drag & drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`relative overflow-hidden border-2 border-dashed rounded-3xl p-12 text-center mb-8 transition-all duration-300 ${
          dragActive ? "border-sky-400 bg-sky-50/50 scale-[1.01] shadow-lg shadow-sky-100" : "border-slate-200 bg-white/60 hover:bg-white/80 backdrop-blur-sm"
        }`}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-white/40 to-transparent pointer-events-none"></div>
        {uploading ? (
          <div className="relative z-10">
            <div className="mb-4 inline-flex items-center justify-center w-16 h-16 rounded-full bg-sky-100 text-sky-600">
              <svg className="animate-spin h-8 w-8" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
            </div>
            <p className="text-slate-800 font-medium mb-3 text-lg">
              Uploading{uploadProgress > 0 ? ` ${uploadProgress}%` : "..."}
            </p>
            {uploadProgress > 0 && (
              <div className="w-full bg-slate-100 rounded-full h-3 max-w-sm mx-auto overflow-hidden shadow-inner border border-slate-200/50">
                <div
                  className="bg-sky-500 h-full rounded-full transition-all duration-300 ease-out relative"
                  style={{ width: `${uploadProgress}%` }}
                >
                  <div className="absolute inset-0 bg-white/20"></div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="relative z-10 flex flex-col items-center">
            <div className={`mb-4 inline-flex items-center justify-center w-20 h-20 rounded-full transition-colors duration-300 ${dragActive ? 'bg-sky-100 text-sky-600' : 'bg-slate-100 text-slate-400'}`}>
              <UploadCloud size={32} />
            </div>
            <p className="text-slate-600 font-medium text-lg mb-4">
              Drag & drop a file here, or
            </p>
            <label className="inline-block bg-white border border-slate-200 text-slate-700 px-6 py-2.5 rounded-xl cursor-pointer hover:bg-slate-50 hover:border-slate-300 transition-all font-medium shadow-sm hover:shadow active:scale-95">
              Browse files
              <input type="file" onChange={handleFileInput} className="hidden" />
            </label>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
          <svg className="animate-spin h-8 w-8" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
          <p className="font-medium">Loading your files...</p>
        </div>
      ) : folders.length === 0 && files.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400 bg-white/50 backdrop-blur rounded-3xl border border-slate-200/60 border-dashed shadow-sm">
          <Folder size={48} className="mb-4 text-slate-300" />
          <p className="font-medium text-lg text-slate-500">This folder is empty.</p>
          <p className="text-sm mt-1">Upload a file or create a folder to get started.</p>
        </div>
      ) : (
        <div className="bg-white/80 backdrop-blur-md rounded-3xl shadow-sm border border-slate-200/60 overflow-hidden">
          <div className="divide-y divide-slate-100">
            {/* Folders first */}
            {folders.map((folder) => (
              <div
                key={folder.id}
                className="group flex justify-between items-center p-4 hover:bg-slate-50/80 transition-colors"
              >
                <div
                  onClick={() => openFolder(folder)}
                  className="flex items-center gap-4 flex-1 cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-sky-50 flex items-center justify-center text-sky-500 group-hover:bg-sky-100 transition-colors">
                    <Folder fill="currentColor" size={20} className="opacity-80" />
                  </div>
                  <span className="font-medium text-slate-800">{folder.name}</span>
                </div>
                <div className="opacity-0 group-hover:opacity-100 transition-opacity pr-2">
                  <button
                    onClick={() => handleDeleteFolder(folder.id)}
                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Delete Folder"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}

            {/* Then files */}
            {files.map((file) => (
              <div key={file.id} className="group flex justify-between items-center p-4 hover:bg-slate-50/80 transition-colors">
                <div className="flex items-center gap-4 flex-1">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500">
                    <FileIcon size={20} />
                  </div>
                  <div>
                    <p className="font-medium text-slate-800">{file.name}</p>
                    <p className="text-xs font-medium text-slate-400 mt-0.5">
                      {formatSize(file.size)} &bull;{" "}
                      {file.uploadedAt
                        ? new Date(file.uploadedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                        : "Pending"}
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
                    onClick={() => handleRename(file.id, file.name)}
                    className="p-2 text-slate-400 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition-colors"
                    title="Rename"
                  >
                    <Edit2 size={18} />
                  </button>
                  <button
                    onClick={() => handleDelete(file.id)}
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
      )}

      {shareModalFile && (
        <ShareModal
          fileId={shareModalFile.id}
          fileName={shareModalFile.name}
          onClose={() => setShareModalFile(null)}
        />
      )}

      <CreateFolderModal
        isOpen={isCreateFolderOpen}
        onClose={() => setIsCreateFolderOpen(false)}
        onCreate={handleCreateFolder}
      />
    </div>
  );
}