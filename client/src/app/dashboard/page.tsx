"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import ShareModal from "@/components/ShareModal";
import { shouldUseChunkedUpload, uploadFileChunked } from "@/lib/chunkedUpload";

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
  const [uploadProgress, setUploadProgress] = useState(0);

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

  const handleCreateFolder = async () => {
    const name = prompt("Folder name:");
    if (!name) return;
    try {
      await api.post("/api/folders", {
        name,
        parentId: currentFolderId,
      });
      fetchContents(currentFolderId);
    } catch (err: any) {
      setError(err.response?.data?.error || "Failed to create folder");
    }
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

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-3xl mx-auto">
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-2xl font-bold">My Files</h1>
          <div className="flex gap-4 items-center">
            <button
              onClick={() => router.push("/teams")}
              className="text-sm text-gray-600 hover:text-black underline"
            >
              Teams
            </button>
            <button
              onClick={handleCreateFolder}
              className="text-sm bg-gray-100 px-3 py-1.5 rounded hover:bg-gray-200"
            >
              + New folder
            </button>
            <button
              onClick={handleLogout}
              className="text-sm text-gray-600 hover:text-black underline"
            >
              Log out
            </button>
          </div>
        </div>

        {/* Breadcrumbs */}
        <div className="flex items-center gap-1 mb-6 text-sm text-gray-600">
          <button onClick={() => goToBreadcrumb(-1)} className="hover:underline">
            Home
          </button>
          {breadcrumbs.map((crumb, i) => (
            <span key={crumb.id} className="flex items-center gap-1">
              <span>/</span>
              <button
                onClick={() => goToBreadcrumb(i)}
                className="hover:underline"
              >
                {crumb.name}
              </button>
            </span>
          ))}
        </div>

        {error && (
          <div className="mb-4 text-sm text-red-600 bg-red-50 p-2 rounded">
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
          className={`border-2 border-dashed rounded-lg p-10 text-center mb-8 transition ${
            dragActive ? "border-black bg-gray-100" : "border-gray-300 bg-white"
          }`}
        >
          {uploading ? (
            <div>
              <p className="text-gray-500 mb-2">
                Uploading{uploadProgress > 0 ? ` ${uploadProgress}%` : "..."}
              </p>
              {uploadProgress > 0 && (
                <div className="w-full bg-gray-200 rounded-full h-2 max-w-xs mx-auto">
                  <div
                    className="bg-black h-2 rounded-full transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}
            </div>
          ) : (
            <>
              <p className="text-gray-600 mb-2">Drag & drop a file here, or</p>
              <label className="inline-block bg-black text-white px-4 py-2 rounded cursor-pointer hover:bg-gray-800">
                Browse files
                <input type="file" onChange={handleFileInput} className="hidden" />
              </label>
            </>
          )}
        </div>

        {loading ? (
          <p className="text-gray-500">Loading...</p>
        ) : folders.length === 0 && files.length === 0 ? (
          <p className="text-gray-500">This folder is empty.</p>
        ) : (
          <div className="bg-white rounded-lg shadow divide-y">
            {/* Folders first */}
            {folders.map((folder) => (
              <div
                key={folder.id}
                className="flex justify-between items-center p-4 hover:bg-gray-50 cursor-pointer"
              >
                <div
                  onClick={() => openFolder(folder)}
                  className="flex items-center gap-2 flex-1"
                >
                  <span>📁</span>
                  <span className="font-medium">{folder.name}</span>
                </div>
                <button
                  onClick={() => handleDeleteFolder(folder.id)}
                  className="text-sm text-red-600 hover:underline"
                >
                  Delete
                </button>
              </div>
            ))}

            {/* Then files */}
            {files.map((file) => (
              <div key={file.id} className="flex justify-between items-center p-4">
                <div>
                  <p className="font-medium">{file.name}</p>
                  <p className="text-sm text-gray-500">
                    {formatSize(file.size)} ·{" "}
                    {file.uploadedAt
                      ? new Date(file.uploadedAt).toLocaleString()
                      : "Upload pending"}
                  </p>
                </div>
                <div className="flex gap-3 text-sm">
                  <button
                    onClick={() => setShareModalFile(file)}
                    className="text-green-600 hover:underline"
                  >
                    Share
                  </button>
                  <button
                    onClick={() => handleDownload(file.id, file.name)}
                    className="text-blue-600 hover:underline"
                  >
                    Download
                  </button>
                  <button
                    onClick={() => handleRename(file.id, file.name)}
                    className="text-gray-600 hover:underline"
                  >
                    Rename
                  </button>
                  <button
                    onClick={() => handleDelete(file.id)}
                    className="text-red-600 hover:underline"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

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