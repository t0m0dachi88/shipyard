"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Anchor,
  Check,
  CheckCircle2,
  Container,
  Copy,
  Database,
  ExternalLink,
  Github,
  Globe,
  Loader2,
  Rocket,
  RotateCcw,
  Terminal,
  XCircle,
} from "lucide-react";
import { Fira_Code } from "next/font/google";
import axios from "axios";

const socket = io("http://localhost:9002");

const firaCode = Fira_Code({ subsets: ["latin"] });

type DeployStatus = "idle" | "building" | "ready" | "failed";

export default function Home() {
  const [repoURL, setURL] = useState<string>("");
  const [customSlug, setCustomSlug] = useState<string>("");
  const [logs, setLogs] = useState<string[]>([]);
  const [status, setStatus] = useState<DeployStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [projectId, setProjectId] = useState<string | undefined>();
  const [deployPreviewURL, setDeployPreviewURL] = useState<string | undefined>();

  const logEndRef = useRef<HTMLDivElement>(null);

  const isValidURL: [boolean, string | null] = useMemo(() => {
    if (!repoURL || repoURL.trim() === "") return [false, null];
    const regex = new RegExp(
      /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^\/]+)\/([^\/]+?)(?:\.git)?(?:\/)?$/
    );
    return [regex.test(repoURL.trim()), "Enter a valid GitHub repository URL"];
  }, [repoURL]);

  const isValidSlug = useMemo(() => {
    if (!customSlug.trim()) return true;
    return /^[a-z0-9-]+$/.test(customSlug.trim());
  }, [customSlug]);

  const handleClickDeploy = useCallback(async () => {
    setStatus("building");
    setErrorMessage(null);
    setLogs([]);

    try {
      const { data } = await axios.post(`http://localhost:9000/project`, {
        gitURL: repoURL.trim(),
        slug: customSlug.trim() || projectId,
      });

      if (data && data.data) {
        const { projectSlug, url } = data.data;
        setProjectId(projectSlug);
        setDeployPreviewURL(url);

        socket.emit("subscribe", `logs:${projectSlug}`);
      }
    } catch (err: any) {
      setStatus("failed");
      setErrorMessage(
        err?.response?.data?.error ||
          "Could not reach Shipyard API server on port 9000."
      );
    }
  }, [customSlug, projectId, repoURL]);

  const handleReset = useCallback(() => {
    setStatus("idle");
    setLogs([]);
    setProjectId(undefined);
    setDeployPreviewURL(undefined);
    setCustomSlug("");
    setErrorMessage(null);
  }, []);

  const handleCopyURL = useCallback(() => {
    if (!deployPreviewURL) return;
    navigator.clipboard.writeText(deployPreviewURL);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [deployPreviewURL]);

  const handleSocketIncomingMessage = useCallback((message: string) => {
    try {
      const parsed = typeof message === "string" ? JSON.parse(message) : message;
      const line: string = parsed?.log ?? String(message);

      setLogs((prev) => [...prev, line]);

      const trimmed = line.trim();
      if (trimmed === "Done") {
        setStatus("ready");
      } else if (
        trimmed.startsWith("Build Failed") ||
        trimmed.startsWith("error: Upload failed")
      ) {
        setStatus("failed");
      }
    } catch {
      setLogs((prev) => [...prev, String(message)]);
    }
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  useEffect(() => {
    socket.on("message", handleSocketIncomingMessage);
    return () => {
      socket.off("message", handleSocketIncomingMessage);
    };
  }, [handleSocketIncomingMessage]);

  const isBuilding = status === "building";

  return (
    <div className="relative min-h-screen overflow-hidden bg-zinc-950 text-zinc-100 flex flex-col">
      {/* Ambient background glow + subtle grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[linear-gradient(to_right,#27272a2e_1px,transparent_1px),linear-gradient(to_bottom,#27272a2e_1px,transparent_1px)] bg-[size:36px_36px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-40 left-1/2 -translate-x-1/2 h-[420px] w-[780px] rounded-full bg-cyan-500/10 blur-[130px]"
      />

      {/* Top Navigation */}
      <header className="relative z-10 border-b border-zinc-800/80 bg-zinc-950/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600 text-zinc-950 shadow-lg shadow-cyan-500/20">
              <Anchor className="h-5 w-5 stroke-[2.4]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-white">
                  Shipyard
                </span>
                <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-medium text-cyan-300">
                  Self-Hosted
                </span>
              </div>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-4 text-xs text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Container className="h-3.5 w-3.5 text-cyan-400" />
              Docker Workers
            </span>
            <span className="text-zinc-700">•</span>
            <span className="flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-emerald-400" />
              MinIO S3
            </span>
            <span className="text-zinc-700">•</span>
            <span className="flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5 text-indigo-400" />
              Subdomain Proxy
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-12">
        {/* Hero Heading */}
        <div className="mb-8 text-center">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight bg-gradient-to-b from-white to-zinc-400 bg-clip-text text-transparent">
            Ship GitHub repos in isolated containers.
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-zinc-400 max-w-xl mx-auto">
            Paste a public GitHub repository to spin up an ephemeral Docker build,
            upload artifacts to private MinIO object storage, and get an instant preview URL.
          </p>
        </div>

        {/* Deployment Card */}
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-6 shadow-2xl backdrop-blur-xl">
          <div className="space-y-4">
            {/* GitHub URL Input */}
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
                GitHub Repository
              </label>
              <div className="relative flex items-center">
                <Github className="pointer-events-none absolute left-3.5 h-4 w-4 text-zinc-400" />
                <Input
                  disabled={isBuilding}
                  value={repoURL}
                  onChange={(e) => setURL(e.target.value)}
                  type="url"
                  placeholder="https://github.com/username/vite-react-app"
                  className="h-11 border-zinc-800 bg-zinc-950/80 pl-10 text-sm text-zinc-100 placeholder:text-zinc-600 focus-visible:ring-cyan-500/50"
                />
              </div>
              {repoURL.trim() !== "" && !isValidURL[0] && (
                <p className="mt-1.5 text-xs text-amber-400">{isValidURL[1]}</p>
              )}
            </div>

            {/* Optional Custom Subdomain + Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
              <div className="sm:col-span-7">
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Custom Subdomain{" "}
                  <span className="text-zinc-600 normal-case">(optional)</span>
                </label>
                <div className="flex h-11 items-center rounded-md border border-zinc-800 bg-zinc-950/80 px-3 focus-within:ring-2 focus-within:ring-cyan-500/50">
                  <input
                    disabled={isBuilding || Boolean(projectId)}
                    value={projectId || customSlug}
                    onChange={(e) =>
                      setCustomSlug(e.target.value.toLowerCase().trim())
                    }
                    placeholder="auto-generated-slug"
                    className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none disabled:opacity-60"
                  />
                  <span className="ml-2 shrink-0 text-xs text-zinc-500 font-mono">
                    .localhost:8000
                  </span>
                </div>
                {!isValidSlug && (
                  <p className="mt-1 text-xs text-amber-400">
                    Use lowercase letters, numbers, and hyphens only.
                  </p>
                )}
              </div>

              <div className="sm:col-span-5 flex items-end gap-2">
                <Button
                  onClick={handleClickDeploy}
                  disabled={!isValidURL[0] || !isValidSlug || isBuilding}
                  className="h-11 flex-1 bg-gradient-to-r from-cyan-500 to-blue-600 font-semibold text-zinc-950 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 transition-all shadow-lg shadow-cyan-500/15"
                >
                  {isBuilding ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Building...
                    </>
                  ) : (
                    <>
                      <Rocket className="mr-2 h-4 w-4" />
                      {projectId ? "Redeploy" : "Deploy"}
                    </>
                  )}
                </Button>

                {projectId && !isBuilding && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleReset}
                    title="Start a new project"
                    className="h-11 border-zinc-800 bg-zinc-950/80 px-3 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* API Error Banner */}
          {errorMessage && (
            <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
              <XCircle className="h-4 w-4 shrink-0 text-red-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Deployment Preview Banner */}
          {deployPreviewURL && (
            <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/90 px-4 py-3.5">
              <div className="flex items-center gap-3 min-w-0">
                {status === "ready" ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                ) : status === "failed" ? (
                  <XCircle className="h-5 w-5 shrink-0 text-red-400" />
                ) : (
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-cyan-400" />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-zinc-400">
                      {status === "ready"
                        ? "Deployment Live"
                        : status === "failed"
                        ? "Deployment Failed"
                        : "Provisioning Preview URL"}
                    </span>
                    {projectId && (
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-zinc-300">
                        {projectId}
                      </span>
                    )}
                  </div>
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={deployPreviewURL}
                    className="mt-0.5 block truncate font-mono text-sm text-cyan-400 hover:text-cyan-300 hover:underline"
                  >
                    {deployPreviewURL}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCopyURL}
                  className="h-8 border-zinc-800 bg-zinc-900 px-2.5 text-xs text-zinc-300 hover:bg-zinc-800"
                >
                  {copied ? (
                    <>
                      <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </Button>
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={deployPreviewURL}
                  className={`inline-flex h-8 items-center rounded-md px-3 text-xs font-medium transition ${
                    status === "ready"
                      ? "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                      : "border border-zinc-800 bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                  }`}
                >
                  Visit
                  <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}

          {/* Build Logs Terminal Window */}
          {logs.length > 0 && (
            <div className="mt-5 overflow-hidden rounded-xl border border-zinc-800 bg-[#09090b] shadow-inner">
              {/* macOS-style terminal header */}
              <div className="flex items-center justify-between border-b border-zinc-800/90 bg-zinc-900/90 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-500/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
                  </div>
                  <span className="ml-2 flex items-center gap-1.5 font-mono text-xs text-zinc-400">
                    <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                    builder-container — logs:{projectId}
                  </span>
                </div>

                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                    status === "ready"
                      ? "bg-emerald-500/15 text-emerald-400"
                      : status === "failed"
                      ? "bg-red-500/15 text-red-400"
                      : "bg-cyan-500/15 text-cyan-300 animate-pulse"
                  }`}
                >
                  {status === "ready"
                    ? "Completed"
                    : status === "failed"
                    ? "Failed"
                    : "Streaming"}
                </span>
              </div>

              {/* Log Lines */}
              <div
                className={`${firaCode.className} max-h-[320px] overflow-y-auto p-4 text-xs leading-relaxed`}
              >
                <div className="flex flex-col gap-1">
                  {logs.map((log, i) => {
                    const lower = log.toLowerCase();
                    const isError =
                      lower.includes("error") || lower.includes("build failed");
                    const isSuccess =
                      log.trim() === "Done" ||
                      log.trim() === "Build Complete" ||
                      lower.startsWith("uploaded ");

                    return (
                      <div
                        key={i}
                        className={`flex gap-3 whitespace-pre-wrap break-all ${
                          isError
                            ? "text-red-400"
                            : isSuccess
                            ? "text-emerald-400"
                            : "text-zinc-300"
                        }`}
                      >
                        <span className="select-none text-zinc-600 w-6 shrink-0 text-right">
                          {i + 1}
                        </span>
                        <span>{log.trimEnd()}</span>
                      </div>
                    );
                  })}
                  <div ref={logEndRef} />
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-zinc-900 py-4 text-center text-xs text-zinc-600">
        Shipyard PaaS • Ephemeral Docker Builds • MinIO S3 Object Storage • Redis Pub/Sub
      </footer>
    </div>
  );
}
