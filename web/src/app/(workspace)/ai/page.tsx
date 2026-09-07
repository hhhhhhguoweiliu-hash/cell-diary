"use client";

import Link from "next/link";
import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import * as UTIF from "utif";
import { useData } from "@/components/data-provider";
import { PageHeader } from "@/components/ui";
import { buildAssistantContext } from "@/lib/ai-context";
import { MAX_AI_VISION_BYTES } from "@/lib/ai-vision";
import { MAX_IMPORT_BYTES, MAX_IMPORT_PIXELS, fitWithin, isTiffName } from "@/lib/microscopy-import";

type ChatMessage = { id: string; role: "user" | "assistant"; text: string };
type LocalImage = { source: "local"; name: string; dataUrl: string; size: number };
type CloudImage = { source: "cloud"; name: string; fileID: string; url: string; recordId: string };

const promptSuggestions = [
  "总结这批细胞最近几次记录里真正发生了什么变化，并指出证据缺口。",
  "基于现有记录，下一次最值得补充哪些观察或对照？",
  "把当前经验整理成一个 Protocol 草案，但不要替我编造具体参数。",
  "把同行建议、实际行动和 Outcome 分开总结，哪些结论现在还不能下？",
];

function firstTag(ifd: Record<string, unknown>, tag: string, fallback: number) {
  const value = ifd[tag];
  return Array.isArray(value) && value.length ? Number(value[0]) : fallback;
}

function canvasDataUrl(canvas: HTMLCanvasElement) {
  let output = canvas.toDataURL("image/jpeg", 0.88);
  const approxBytes = Math.floor((output.split(",")[1]?.length || 0) * 0.75);
  if (approxBytes <= MAX_AI_VISION_BYTES) return output;
  const smaller = document.createElement("canvas");
  const factor = Math.min(1, 1024 / Math.max(canvas.width, canvas.height));
  smaller.width = Math.max(1, Math.round(canvas.width * factor));
  smaller.height = Math.max(1, Math.round(canvas.height * factor));
  smaller.getContext("2d")!.drawImage(canvas, 0, 0, smaller.width, smaller.height);
  output = smaller.toDataURL("image/jpeg", 0.82);
  return output;
}

async function localPreview(file: File): Promise<LocalImage> {
  if (file.size > MAX_IMPORT_BYTES) throw new Error("图片文件超过 80 MB，请先压缩或导出较小视野。");
  const canvas = document.createElement("canvas");

  if (isTiffName(file.name)) {
    const buffer = await file.arrayBuffer();
    const ifds = UTIF.decode(buffer);
    if (!ifds.length) throw new Error("没有识别到可显示的 TIFF 图像。");
    const ifd = ifds[0] as Record<string, unknown>;
    const rawWidth = firstTag(ifd, "t256", 0), rawHeight = firstTag(ifd, "t257", 0);
    if (!rawWidth || !rawHeight || rawWidth * rawHeight > MAX_IMPORT_PIXELS) throw new Error("TIFF 尺寸过大或无效。");
    UTIF.decodeImage(buffer, ifds[0]);
    const rgba = UTIF.toRGBA8(ifds[0]);
    const source = document.createElement("canvas");
    source.width = rawWidth; source.height = rawHeight;
    source.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(rgba), rawWidth, rawHeight), 0, 0);
    const fit = fitWithin(rawWidth, rawHeight, 1600);
    canvas.width = fit.width; canvas.height = fit.height;
    canvas.getContext("2d")!.drawImage(source, 0, 0, fit.width, fit.height);
  } else {
    if (!file.type.startsWith("image/")) throw new Error("请选择图片或 TIFF 文件。");
    const bitmap = await createImageBitmap(file);
    if (bitmap.width * bitmap.height > MAX_IMPORT_PIXELS) { bitmap.close(); throw new Error("图片像素过大。"); }
    const fit = fitWithin(bitmap.width, bitmap.height, 1600);
    canvas.width = fit.width; canvas.height = fit.height;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, fit.width, fit.height);
    bitmap.close();
  }

  const dataUrl = canvasDataUrl(canvas);
  const size = Math.floor((dataUrl.split(",")[1]?.length || 0) * 0.75);
  if (!size || size > MAX_AI_VISION_BYTES) throw new Error("AI 预览仍超过 5 MB，请换一张更小的图片。");
  return { source: "local", name: file.name, dataUrl, size };
}

function aiError(code: string) {
  const map: Record<string, string> = {
    WEB_SESSION_REQUIRED: "AI 识图需要先在“跨端同步”中把网页关联到小程序。",
    SPACE_PLAN_REQUIRED: "当前没有有效图片空间额度。文字 AI 仍可使用；AI 识图需要先开通空间。",
    IMAGE_SYNC_CONSENT_REQUIRED: "你还没有打开图片云同步授权，请先到“跨端同步”明确授权。",
    AI_VISION_CONSENT_REQUIRED: "你还没有打开 AI 识图授权，请先到“跨端同步”明确授权。",
    AI_IMAGE_CONSENT_REQUIRED: "需要勾选本次图片分析授权。",
    CLOUD_STORAGE_QUOTA_EXCEEDED: "图片空间不足，当前图片没有提交给 AI。",
    AI_IMAGE_TOO_LARGE: "用于 AI 的图片超过 5 MB，请先缩小。",
    AI_NOT_CONFIGURED: "AI 服务尚未配置。",
  };
  return map[code] || `AI 请求暂时失败（${code}）。实验记录本身没有被修改。`;
}

export default function AiAssistantPage() {
  const { state } = useData();
  const [cellId, setCellId] = useState("");
  const [helpCaseId, setHelpCaseId] = useState("");
  const [protocolId, setProtocolId] = useState("");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [localImage, setLocalImage] = useState<LocalImage | null>(null);
  const [cloudImages, setCloudImages] = useState<CloudImage[]>([]);
  const [cloudFileID, setCloudFileID] = useState("");
  const [imageConsent, setImageConsent] = useState(false);
  const [imageMessage, setImageMessage] = useState("");
  const [linked, setLinked] = useState(false);

  const context = useMemo(
    () => buildAssistantContext(state, { cellId: cellId || undefined, helpCaseId: helpCaseId || undefined, protocolId: protocolId || undefined }),
    [cellId, helpCaseId, protocolId, state],
  );
  const cloudImage = cloudImages.find((item) => item.fileID === cloudFileID) || null;
  const selectedImage = localImage || cloudImage;

  useEffect(() => {
    let active = true;
    fetch("/api/ai", { cache: "no-store" })
      .then((response) => response.json())
      .then((payload: { configured?: boolean }) => { if (active) setConfigured(Boolean(payload.configured)); })
      .catch(() => { if (active) setConfigured(false); });

    fetch("/api/sync", { cache: "no-store" })
      .then((response) => response.json())
      .then(async (status: { linked?: boolean }) => {
        if (!active) return;
        setLinked(Boolean(status.linked));
        if (!status.linked) return;
        const response = await fetch("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "snapshot" }) });
        const payload = await response.json() as { success?: boolean; snapshot?: { records?: Array<Record<string, unknown>>; imageUrls?: Record<string, string> } };
        if (!active || !payload.success || !payload.snapshot) return;
        const options: CloudImage[] = [];
        const urls = payload.snapshot.imageUrls || {};
        for (const record of payload.snapshot.records || []) {
          const metas = Array.isArray(record.imageMeta) ? record.imageMeta as Array<Record<string, unknown>> : [];
          metas.forEach((meta, index) => {
            const fileID = typeof meta.cloudFileID === "string" ? meta.cloudFileID : "";
            if (!fileID || !urls[fileID]) return;
            const label = typeof record.cellName === "string" ? record.cellName : typeof record.id === "string" ? record.id : "云端记录";
            options.push({ source: "cloud", fileID, url: urls[fileID], recordId: String(record.id || ""), name: `${label} · 图片 ${index + 1}` });
          });
        }
        setCloudImages(options);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  async function onLocalFile(event: ChangeEvent<HTMLInputElement>) {
    setImageMessage(""); setImageConsent(false); setCloudFileID("");
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file) return;
    try { setLocalImage(await localPreview(file)); }
    catch (error) { setLocalImage(null); setImageMessage(error instanceof Error ? error.message : "无法读取图片。"); }
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const text = question.trim();
    if ((!text && !selectedImage) || busy) return;
    if (selectedImage && !imageConsent) { setImageMessage("请先勾选本次图片分析授权。"); return; }
    const visibleQuestion = text || "请分析这张显微图片。";
    const userMessage: ChatMessage = { id: `user-${Date.now()}`, role: "user", text: selectedImage ? `${visibleQuestion}\n[已选择图片：${selectedImage.name}]` : visibleQuestion };
    setMessages((current) => [...current, userMessage]);
    setQuestion(""); setBusy(true); setImageMessage("");
    try {
      const image = localImage
        ? { source: "local", name: localImage.name, dataUrl: localImage.dataUrl, size: localImage.size }
        : cloudImage ? { source: "cloud", name: cloudImage.name, fileID: cloudImage.fileID } : undefined;
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text, context, image, imageConsent: selectedImage ? imageConsent : undefined }),
      });
      const payload = await response.json() as { success?: boolean; answer?: string; error?: string };
      const answer = response.ok && payload.success ? (payload.answer || "AI 暂时没有返回可用文本。") : aiError(payload.error || `HTTP_${response.status}`);
      setMessages((current) => [...current, { id: `assistant-${Date.now()}`, role: "assistant", text: answer }]);
      if (response.ok && payload.success && selectedImage) setImageConsent(false);
    } catch {
      setMessages((current) => [...current, { id: `assistant-${Date.now()}`, role: "assistant", text: "AI 服务暂时不可达。你的本地 Cell / Record 没有受到影响。" }]);
    } finally { setBusy(false); }
  }

  return <>
    <PageHeader
      eyebrow="AI × CELL × MICROSCOPY"
      title="AI 科研助手"
      description="文字对话继续免费使用既有 TokenHub；显微图片必须由你明确选择，并同时通过账号关联、空间额度、图片同步授权和 AI 授权。"
      action={<span className={`ai-status ${configured ? "ready" : ""}`}>{configured === null ? "检测 AI…" : configured ? "AI 已配置" : "AI 待配置"}</span>}
    />

    <section className="ai-layout">
      <aside className="panel-card ai-context-panel">
        <span className="card-kicker">CONTEXT CONTROL</span>
        <h2>这次允许 AI 看什么</h2>
        <p className="muted">文字上下文和图片是两份独立授权。没有选择图片时，仍只发送下面主动选择的文字与结构化记录。</p>
        <label className="field-label">Cell<select value={cellId} onChange={(event) => setCellId(event.target.value)}><option value="">不发送 Cell</option>{state.cells.map((cell) => <option value={cell.id} key={cell.id}>{cell.displayName} · {cell.cellLine}</option>)}</select></label>
        <label className="field-label">Help Case<select value={helpCaseId} onChange={(event) => setHelpCaseId(event.target.value)}><option value="">不发送 Help Case</option>{state.helpCases.map((item) => <option value={item.id} key={item.id}>{item.question}</option>)}</select></label>
        <label className="field-label">Protocol<select value={protocolId} onChange={(event) => setProtocolId(event.target.value)}><option value="">不发送 Protocol</option>{state.protocols.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
        <details className="context-preview"><summary>查看将发送的文字上下文</summary><pre>{context}</pre></details>

        <div className="privacy-callout"><strong>AI 识图 · Web only</strong><span>本地图片先在浏览器生成受限预览；真正分析前会占用你的云空间。小程序已手动同步的云端图片也可在这里选择。</span></div>
        <label className="field-label">电脑本地图片 / TIFF
          <input type="file" accept="image/*,.tif,.tiff" onChange={(event) => void onLocalFile(event)} />
        </label>
        {localImage ? <div className="vision-preview" style={{ backgroundImage: `url(${localImage.dataUrl})` }} role="img" aria-label={localImage.name} /> : null}
        {localImage ? <button className="text-button" type="button" onClick={() => { setLocalImage(null); setImageConsent(false); }}>移除本地图片</button> : null}

        {linked ? <label className="field-label">小程序已同步的云端图片
          <select value={cloudFileID} disabled={Boolean(localImage)} onChange={(event) => { setCloudFileID(event.target.value); setImageConsent(false); }}>
            <option value="">不使用云端图片</option>{cloudImages.map((item) => <option value={item.fileID} key={item.fileID}>{item.name}</option>)}
          </select>
        </label> : <p className="muted">要使用小程序里的云端图片，先去 <Link href="/sync">跨端同步</Link> 关联微信身份。</p>}
        {cloudImage && !localImage ? <div className="vision-preview" style={{ backgroundImage: `url(${cloudImage.url})` }} role="img" aria-label={cloudImage.name} /> : null}

        {selectedImage ? <label className="consent-row"><input type="checkbox" checked={imageConsent} onChange={(event) => setImageConsent(event.target.checked)} /><span><strong>我同意分析这张图片</strong><small>{localImage ? "同意把这张预览上传到我的云空间，并发送给 AI；不用于训练。" : "这张图已在我的云空间；同意本次发送给 AI 分析，不用于训练。"}</small></span></label> : null}
        {imageMessage ? <p role="status">{imageMessage}</p> : null}
        <p className="muted">如果提示没有空间/图片/AI 权限，请在 <Link href="/sync">跨端同步与授权</Link> 中分别设置。购买空间本身不会替你打开这些授权。</p>
      </aside>

      <section className="panel-card ai-chat-panel">
        <div className="ai-suggestions">{promptSuggestions.map((prompt) => <button key={prompt} type="button" onClick={() => setQuestion(prompt)}>{prompt}</button>)}</div>
        <div className="ai-messages" aria-live="polite">
          {!messages.length && <div className="ai-empty"><strong>可以只聊天，也可以选一张显微图片</strong><p>图片分析会优先输出“可见事实 / 可能解释 / 建议验证与局限”。</p></div>}
          {messages.map((message) => <article className={`ai-message ${message.role}`} key={message.id}><span>{message.role === "user" ? "你" : "AI"}</span><p>{message.text}</p></article>)}
          {busy && <article className="ai-message assistant"><span>AI</span><p>{selectedImage ? "正在分析你明确授权的显微图片……" : "正在基于你选择的文字上下文整理……"}</p></article>}
        </div>
        <form className="ai-composer" onSubmit={submit}>
          <textarea value={question} onChange={(event) => setQuestion(event.target.value)} rows={4} maxLength={4000} placeholder={selectedImage ? "可留空直接识图，也可以补充问题，例如：只描述可见形态和汇合度范围。" : "问实验记录、异常信息缺口、下一步观察，或让 AI 整理 Protocol 草案……"} />
          <div><small>{question.length}/4000 · AI 输出不会自动写回原始记录</small><button className="button primary" type="submit" disabled={busy || (!question.trim() && !selectedImage)}>{busy ? "处理中…" : selectedImage ? "发送图片给 AI" : "发送给 AI"}</button></div>
        </form>
      </section>
    </section>
  </>;
}
