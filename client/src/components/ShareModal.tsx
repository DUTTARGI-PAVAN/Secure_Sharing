"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { X, Check, Link as LinkIcon, Shield, Clock, DownloadCloud, Share2 } from "lucide-react";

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
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 transition-all opacity-100">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden border border-white/20 transform transition-all scale-100">
        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-sky-100 flex items-center justify-center text-sky-600">
              <Share2 size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 leading-none mb-1">Share File</h2>
              <p className="text-xs text-slate-500 font-medium truncate max-w-[180px]">{fileName}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/50 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-5 text-sm font-medium text-red-600 bg-red-50 p-3 rounded-xl border border-red-100 flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-red-500"></div>
              {error}
            </div>
          )}

          {!shareUrl ? (
            <div className="space-y-4">
              <div>
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 mb-1.5">
                  <Shield size={14} className="text-slate-400" /> Password <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave blank for no password"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 transition-all text-sm placeholder:text-slate-400"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 mb-1.5">
                  <Clock size={14} className="text-slate-400" /> Expires in <span className="text-slate-400 font-normal">(hours, optional)</span>
                </label>
                <input
                  type="number"
                  value={expiresInHours}
                  onChange={(e) => setExpiresInHours(e.target.value)}
                  placeholder="e.g. 24"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 transition-all text-sm placeholder:text-slate-400"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 mb-1.5">
                  <DownloadCloud size={14} className="text-slate-400" /> Max downloads <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="number"
                  value={maxDownloads}
                  onChange={(e) => setMaxDownloads(e.target.value)}
                  placeholder="e.g. 5"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 transition-all text-sm placeholder:text-slate-400"
                />
              </div>

              <button
                onClick={handleCreate}
                disabled={loading}
                className="w-full mt-6 bg-slate-900 text-white font-medium py-3 rounded-xl hover:bg-slate-800 disabled:opacity-70 transition-all shadow-md hover:shadow-lg shadow-slate-900/10 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                    Creating link...
                  </>
                ) : (
                  <>
                    <LinkIcon size={18} /> Create share link
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="py-2 text-center">
              <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <Check size={32} strokeWidth={3} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-1">Link Created!</h3>
              <p className="text-sm text-slate-500 mb-6">Anyone with this link can access the file.</p>
              
              <div className="flex items-center gap-2 mb-6 bg-slate-50 p-2 rounded-xl border border-slate-200">
                <input
                  readOnly
                  value={shareUrl}
                  className="flex-1 bg-transparent px-2 py-1 text-sm text-slate-600 focus:outline-none"
                />
                <button
                  onClick={handleCopy}
                  className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg transition-all ${
                    copied 
                      ? "bg-green-600 text-white shadow-md shadow-green-600/20" 
                      : "bg-slate-900 text-white hover:bg-slate-800 shadow-md shadow-slate-900/20"
                  }`}
                >
                  {copied ? <><Check size={16} /> Copied</> : "Copy Link"}
                </button>
              </div>
              
              <button
                onClick={onClose}
                className="w-full bg-white border-2 border-slate-200 text-slate-700 font-medium py-2.5 rounded-xl hover:bg-slate-50 hover:border-slate-300 transition-all"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}