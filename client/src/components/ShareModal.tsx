"use client";

import { useState } from "react";
import { api } from "@/lib/api";

interface ShareModalProps {
  fileId: string;
  fileName: string;
  onClose: () => void;
}

export default function ShareModal({ fileId, fileName, onClose }: ShareModalProps) {
  const [password, setPassword] = useState("");
  const [expiresInHours, setExpiresInHours] = useState("");
  const [maxDownloads, setMaxDownloads] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const handleCreate = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.post(`/api/files/${fileId}/share`, {
        password: password || undefined,
        expiresInHours: expiresInHours ? Number(expiresInHours) : undefined,
        maxDownloads: maxDownloads ? Number(maxDownloads) : undefined,
      });
      setShareUrl(data.shareLink.url);
    } catch (err: any) {
      setError(err.response?.data?.error || "Failed to create share link");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-sm p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-bold">Share "{fileName}"</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-black">
            ✕
          </button>
        </div>

        {error && (
          <div className="mb-3 text-sm text-red-600 bg-red-50 p-2 rounded">
            {error}
          </div>
        )}

        {!shareUrl ? (
          <>
            <label className="block text-sm text-gray-600 mb-1">
              Password (optional)
            </label>
            <input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave blank for no password"
              className="w-full mb-3 px-3 py-2 border rounded text-sm"
            />

            <label className="block text-sm text-gray-600 mb-1">
              Expires in (hours, optional)
            </label>
            <input
              type="number"
              value={expiresInHours}
              onChange={(e) => setExpiresInHours(e.target.value)}
              placeholder="e.g. 24"
              className="w-full mb-3 px-3 py-2 border rounded text-sm"
            />

            <label className="block text-sm text-gray-600 mb-1">
              Max downloads (optional)
            </label>
            <input
              type="number"
              value={maxDownloads}
              onChange={(e) => setMaxDownloads(e.target.value)}
              placeholder="e.g. 5"
              className="w-full mb-4 px-3 py-2 border rounded text-sm"
            />

            <button
              onClick={handleCreate}
              disabled={loading}
              className="w-full bg-black text-white py-2 rounded hover:bg-gray-800 disabled:opacity-50"
            >
              {loading ? "Creating link..." : "Create share link"}
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-gray-600 mb-2">Your share link:</p>
            <div className="flex gap-2 mb-4">
              <input
                readOnly
                value={shareUrl}
                className="flex-1 px-3 py-2 border rounded text-sm bg-gray-50"
              />
              <button
                onClick={handleCopy}
                className="px-3 py-2 bg-black text-white rounded text-sm hover:bg-gray-800"
              >
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>
            <button
              onClick={onClose}
              className="w-full border py-2 rounded hover:bg-gray-50"
            >
              Done
            </button>
          </>
        )}
      </div>
    </div>
  );
}