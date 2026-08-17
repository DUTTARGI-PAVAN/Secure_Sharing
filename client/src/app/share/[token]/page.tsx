"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import axios from "axios";

interface ShareInfo {
  fileName: string;
  fileSize: number;
  requiresPassword: boolean;
}

export default function SharePage() {
  const params = useParams();
  const token = params.token as string;

  const [info, setInfo] = useState<ShareInfo | null>(null);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");

  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  useEffect(() => {
    fetchInfo();
  }, [token]);

  const fetchInfo = async () => {
    try {
      const { data } = await axios.get(`${apiUrl}/api/public/share/${token}`);
      setInfo(data);
    } catch (err: any) {
      setError(err.response?.data?.error || "Share link not found");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    setError("");
    try {
      const { data } = await axios.post(
        `${apiUrl}/api/public/share/${token}/download`,
        { password: password || undefined }
      );
      const link = document.createElement("a");
      link.href = data.downloadUrl;
      link.download = data.fileName;
      link.click();
    } catch (err: any) {
      setError(err.response?.data?.error || "Download failed");
    } finally {
      setDownloading(false);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-gray-500">Loading...</p>
      </div>
    );
  }

  if (!info) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white p-8 rounded-lg shadow-md text-center">
          <p className="text-red-600">{error || "Share link not found"}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="bg-white p-8 rounded-lg shadow-md w-full max-w-sm text-center">
        <div className="text-4xl mb-4">📄</div>
        <h1 className="font-bold text-lg mb-1">{info.fileName}</h1>
        <p className="text-sm text-gray-500 mb-6">{formatSize(info.fileSize)}</p>

        {error && (
          <div className="mb-4 text-sm text-red-600 bg-red-50 p-2 rounded">
            {error}
          </div>
        )}

        {info.requiresPassword && (
          <input
            type="password"
            placeholder="Enter password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full mb-4 px-3 py-2 border rounded"
          />
        )}

        <button
          onClick={handleDownload}
          disabled={downloading}
          className="w-full bg-black text-white py-2 rounded hover:bg-gray-800 disabled:opacity-50"
        >
          {downloading ? "Preparing download..." : "Download"}
        </button>
      </div>
    </div>
  );
}