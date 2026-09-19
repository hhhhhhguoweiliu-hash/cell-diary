"use client";

import Link from "next/link";
import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import * as UTIF from "utif";
import { useData } from "@/components/data-provider";
import { PageHeader } from "@/components/ui";
import { buildAssistantContext } from "@/lib/ai-context";
import { MAX_AI_VISION_BYTES, MAX_AI_VISION_IMAGES, MAX_AI_VISION_TOTAL_BYTES } from "@/lib/ai-vision";
import { MAX_IMPORT_BYTES, MAX_IMPORT_PIXELS, fitWithin, isTiffName } from "@/lib/microscopy-import";

type ChatMessage = { id: string; role: "user" | "assistant" | "system"; text: string };
type LocalImage = { source: "local"; id: string; name: string; dataUrl: string; size: number };
type CloudImage = { source: "cloud"; name: string; fileID: string; url: string; recordId: string };
type Usage = {
  usedBytes?: number;
  quotaBytes?: number;
  remainingBytes?: number;
  planActive?: boolean;
  planExpiresAt?: number | null;
  spaceState?: "free" | "active" | "grace" | "expired";
  spaceGraceUntil?: number | null;
  imageSyncConsent?: boolean;
  aiVisionConsent?: boolean;
  aiCreditsBalance?: number;
  aiCreditsBonusBalance?: number;
  aiCreditsPaidBalance?: number;
  aiCreditsLifetimeEarned?: number;
  aiCreditsLifetimeSpent?: number;
  aiCreditPolicy?: {
    usageBased?: boolean;
    inputCreditsPerMillion?: number;
    outputCreditsPerMillion?: number;
    minRequestCredits?: number;
    trainingRewardPerImage?: number;
    trainingRewardRequiresReview?: boolean;
  };
};

const GUIDE_KEY = "microdiary.ai.guide.dismissed.v1";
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

async function localPreview(file: File): Promise<Omit<LocalImage, "id">> {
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

function formatBytes(value?: number) {
  const bytes = Math.max(0, Number(value || 0));
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function aiError(code: string) {
  const map: Record<string, string> = {
    WEB_SESSION_REQUIRED: "AI 额度需要绑定到同一微信身份，请先在“跨端同步”关联小程序。",
    SPACE_PLAN_REQUIRED: "当前没有有效图片空间额度。文字 AI 仍可使用；AI 识图需要先开通空间。",
    IMAGE_SYNC_CONSENT_REQUIRED: "你还没有打开图片云同步授权，请先到“跨端同步”明确授权。",
    AI_VISION_CONSENT_REQUIRED: "你还没有打开 AI 识图授权，请先到“跨端同步”明确授权。",
    CLOUD_STORAGE_QUOTA_EXCEEDED: "图片空间不足，当前图片没有提交给 AI。",
    AI_IMAGE_TOO_LARGE: "单张用于 AI 的图片超过 5 MB，请先缩小。",
    AI_IMAGE_TOTAL_TOO_LARGE: "本次本地图片预览总量超过 20 MB，请减少图片后重试。",
    AI_IMAGE_COUNT_EXCEEDED: `一次最多分析 ${MAX_AI_VISION_IMAGES} 张图片。`,
    AI_CREDIT_EXHAUSTED: "AI 额度不足，请到小程序购买额度；贡献数据需通过质量审核后才会返还赠送额度。",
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
  const [localImages, setLocalImages] = useState<LocalImage[]>([]);
  const [cloudImages, setCloudImages] = useState<CloudImage[]>([]);
  const [selectedCloudFileIDs, setSelectedCloudFileIDs] = useState<string[]>([]);
  const [imageMessage, setImageMessage] = useState("");
  const [linked, setLinked] = useState(false);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [contributionOpen, setContributionOpen] = useState(false);
  const [contributionBusy, setContributionBusy] = useState(false);
  const [contributionMessage, setContributionMessage] = useState("");
  const [contributedFileIDs, setContributedFileIDs] = useState<string[]>([]);

  const context = useMemo(
    () => buildAssistantContext(state, { cellId: cellId || undefined, helpCaseId: helpCaseId || undefined, protocolId: protocolId || undefined }),
    [cellId, helpCaseId, protocolId, state],
  );
  const selectedCloudImages = useMemo(() => cloudImages.filter((item) => selectedCloudFileIDs.includes(item.fileID)), [cloudImages, selectedCloudFileIDs]);
  const selectedImages = useMemo(() => [...localImages, ...selectedCloudImages], [localImages, selectedCloudImages]);

  useEffect(() => {
    if (window.localStorage.getItem(GUIDE_KEY) !== "1") queueMicrotask(() => setGuideOpen(true));
    let active = true;
    fetch("/api/ai", { cache: "no-store" })
      .then((response) => response.json())
      .then((payload: { configured?: boolean }) => { if (active) setConfigured(Boolean(payload.configured)); })
      .catch(() => { if (active) setConfigured(false); });

    fetch("/api/sync", { cache: "no-store" })
      .then((response) => response.json())
      .then(async (status: { linked?: boolean; usage?: Usage }) => {
        if (!active) return;
        setLinked(Boolean(status.linked));
        setUsage(status.usage || null);
        if (!status.linked) return;
        const response = await fetch("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "snapshot" }) });
        const payload = await response.json() as { success?: boolean; snapshot?: { records?: Array<Record<string, unknown>>; imageUrls?: Record<string, string>; usage?: Usage } };
        if (!active || !payload.success || !payload.snapshot) return;
        if (payload.snapshot.usage) setUsage(payload.snapshot.usage);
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
        fetch("/api/ai/contributions", { cache: "no-store" })
          .then((result) => result.json())
          .then((data: { success?: boolean; items?: Array<{ fileID: string; revokedAt: number; reviewStatus?: string }>; usage?: Usage }) => {
            if (!active || !data.success) return;
            setContributedFileIDs((data.items || []).filter((item) => !item.revokedAt).map((item) => item.fileID));
            if (data.usage) setUsage(data.usage);
          })
          .catch(() => undefined);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  async function onLocalFiles(event: ChangeEvent<HTMLInputElement>) {
    setImageMessage("");
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;
    let next = [...localImages];
    let totalLocalBytes = next.reduce((sum, image) => sum + image.size, 0);
    for (const file of files) {
      if (next.length + selectedCloudFileIDs.length >= MAX_AI_VISION_IMAGES) {
        setImageMessage(`一次最多选择 ${MAX_AI_VISION_IMAGES} 张图片。`);
        break;
      }
      try {
        const preview = await localPreview(file);
        if (totalLocalBytes + preview.size > MAX_AI_VISION_TOTAL_BYTES) {
          setImageMessage("本次本地图片预览总量不能超过 20 MB。");
          break;
        }
        totalLocalBytes += preview.size;
        next = [...next, { ...preview, id: `local-${Date.now()}-${next.length}` }];
      } catch (error) {
        setImageMessage(error instanceof Error ? error.message : "无法读取图片。");
      }
    }
    setLocalImages(next);
  }

  function toggleCloudImage(fileID: string) {
    setImageMessage("");
    setSelectedCloudFileIDs((current) => {
      if (current.includes(fileID)) return current.filter((item) => item !== fileID);
      if (localImages.length + current.length >= MAX_AI_VISION_IMAGES) {
        setImageMessage(`一次最多选择 ${MAX_AI_VISION_IMAGES} 张图片。`);
        return current;
      }
      return [...current, fileID];
    });
  }

  function clearImages() {
    setLocalImages([]);
    setSelectedCloudFileIDs([]);
    setImageMessage("");
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const text = question.trim();
    if ((!text && !selectedImages.length) || busy) return;
    const visibleQuestion = text || (selectedImages.length > 1 ? "请比较分析这些显微图片。" : "请分析这张显微图片。");
    const imageNames = selectedImages.map((item) => item.name).slice(0, 3).join("、");
    const userMessage: ChatMessage = { id: `user-${Date.now()}`, role: "user", text: selectedImages.length ? `${visibleQuestion}\n[已选择 ${selectedImages.length} 张图片：${imageNames}${selectedImages.length > 3 ? "…" : ""}]` : visibleQuestion };
    setMessages((current) => [...current, userMessage]);
    setQuestion(""); setBusy(true); setImageMessage("");
    try {
      const images = [
        ...localImages.map((image) => ({ source: "local" as const, name: image.name, dataUrl: image.dataUrl, size: image.size })),
        ...selectedCloudImages.map((image) => ({ source: "cloud" as const, name: image.name, fileID: image.fileID })),
      ];
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text, context, images }),
      });
      const payload = await response.json() as { success?: boolean; answer?: string; error?: string; creditBalance?: number; creditCost?: number };
      const answer = response.ok && payload.success ? (payload.answer || "AI 暂时没有返回可用文本。") : aiError(payload.error || `HTTP_${response.status}`);
      setMessages((current) => [...current, { id: `assistant-${Date.now()}`, role: response.ok && payload.success && payload.answer ? "assistant" : "system", text: answer }]);
      if (typeof payload.creditBalance === "number") setUsage((current) => ({ ...(current || {}), aiCreditsBalance: payload.creditBalance }));
      if (response.ok && payload.success && typeof payload.creditCost === "number") setImageMessage(`本次实际消耗 ${payload.creditCost} credits；按模型实际 token 用量结算。`);
    } catch {
      setMessages((current) => [...current, { id: `assistant-${Date.now()}`, role: "system", text: "AI 服务暂时不可达。你的本地 Cell / Record 没有受到影响。" }]);
    } finally { setBusy(false); }
  }

  async function contributeSelected() {
    if (!selectedCloudFileIDs.length || contributionBusy) return;
    setContributionBusy(true); setContributionMessage("");
    try {
      const response = await fetch("/api/ai/contributions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "contribute", fileIDs: selectedCloudFileIDs }) });
      const payload = await response.json() as { success?: boolean; error?: string; result?: { accepted?: number; pending?: number; duplicates?: number; rewardedCredits?: number; usage?: Usage } };
      if (!response.ok || !payload.success) throw new Error(payload.error || "CONTRIBUTION_FAILED");
      setContributedFileIDs((current) => [...new Set([...current, ...selectedCloudFileIDs])]);
      if (payload.result?.usage) setUsage(payload.result.usage);
      const pending = Number(payload.result?.pending || 0), duplicates = Number(payload.result?.duplicates || 0);
      setContributionMessage(`已提交 ${pending || payload.result?.accepted || 0} 张图片进入质量审核${duplicates ? `；其中 ${duplicates} 张内容已存在，将按内容去重` : ""}。审核通过后才会发放赠送 AI credits。`);
      setContributionOpen(false);
    } catch (error) {
      setContributionMessage(error instanceof Error ? `贡献失败：${error.message}` : "贡献失败，请稍后重试。");
      setContributionOpen(false);
    } finally { setContributionBusy(false); }
  }

  async function revokeSelectedContribution() {
    const fileIDs = selectedCloudFileIDs.filter((id) => contributedFileIDs.includes(id));
    if (!fileIDs.length || contributionBusy) return;
    setContributionBusy(true); setContributionMessage("");
    try {
      const response = await fetch("/api/ai/contributions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "revoke", fileIDs }) });
      const payload = await response.json() as { success?: boolean; error?: string };
      if (!response.ok || !payload.success) throw new Error(payload.error || "REVOKE_FAILED");
      setContributedFileIDs((current) => current.filter((id) => !fileIDs.includes(id)));
      setContributionMessage(`已撤回 ${fileIDs.length} 张图片的训练/产品改进授权。原实验记录和云图不受影响。`);
    } catch (error) {
      setContributionMessage(error instanceof Error ? `撤回失败：${error.message}` : "撤回失败，请稍后重试。");
    } finally { setContributionBusy(false); }
  }

  return <>
    <PageHeader
      eyebrow="AI × CELL × MICROSCOPY"
      title="AI 科研助手"
      description="主动选择文字上下文与 1–8 张显微图片一起分析；普通分析授权与训练贡献授权严格分开。"
      action={<span className={`ai-status ${configured ? "ready" : ""}`}>{configured === null ? "检测 AI…" : configured ? "AI 已配置" : "AI 待配置"}</span>}
    />

    <section className="ai-layout">
      <aside className="panel-card ai-context-panel">
        <span className="card-kicker">CONTEXT CONTROL</span>
        <h2>这次允许 AI 看什么</h2>
        <label className="field-label">Cell<select value={cellId} onChange={(event) => setCellId(event.target.value)}><option value="">不发送 Cell</option>{state.cells.map((cell) => <option value={cell.id} key={cell.id}>{cell.displayName} · {cell.cellLine}</option>)}</select></label>
        <label className="field-label">Help Case<select value={helpCaseId} onChange={(event) => setHelpCaseId(event.target.value)}><option value="">不发送 Help Case</option>{state.helpCases.map((item) => <option value={item.id} key={item.id}>{item.question}</option>)}</select></label>
        <label className="field-label">Protocol<select value={protocolId} onChange={(event) => setProtocolId(event.target.value)}><option value="">不发送 Protocol</option>{state.protocols.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
        <details className="context-preview"><summary>查看将发送的文字上下文</summary><pre>{context}</pre></details>

        <div className="ai-credit-bar">
          <span className="ai-credit-pill">AI额度 <strong>{linked ? usage?.aiCreditsBalance ?? "--" : "未关联"}</strong></span>
          <span className="ai-credit-pill">空间剩余 <strong>{linked ? formatBytes(usage?.remainingBytes) : "--"}</strong></span>
          <span className="ai-credit-pill">计费 <strong>按实际 token 用量</strong></span>
        </div>
        {linked && (usage?.aiCreditsBonusBalance != null || usage?.aiCreditsPaidBalance != null) ? <small>AI 额度构成：赠送 {usage?.aiCreditsBonusBalance ?? 0} · 购买 {usage?.aiCreditsPaidBalance ?? 0}。赠送额度优先消耗。</small> : null}

        <label className="field-label">电脑本地图片 / TIFF
          <input type="file" multiple accept="image/*,.tif,.tiff" onChange={(event) => void onLocalFiles(event)} />
        </label>

        {linked ? <div>
          <div className="ai-image-toolbar"><strong>小程序已同步的云端图片</strong><small>点图片可多选 · 最多 {MAX_AI_VISION_IMAGES} 张</small></div>
          <div className="ai-image-grid">
            {cloudImages.slice(0, 40).map((item) => {
              const selected = selectedCloudFileIDs.includes(item.fileID);
              return <button type="button" className={`ai-image-choice${selected ? " selected" : ""}`} key={item.fileID} onClick={() => toggleCloudImage(item.fileID)}>
                <span className="thumb" style={{ backgroundImage: `url(${item.url})` }} />
                <span className="meta"><strong>{item.name}</strong><small>{contributedFileIDs.includes(item.fileID) ? "已提交贡献审核" : "云端图片"}</small></span>
                <span className="check">{selected ? "✓" : "+"}</span>
              </button>;
            })}
          </div>
        </div> : <div className="quota-empty">要使用 AI 额度和小程序云图，先去 <Link href="/sync">跨端同步</Link> 关联同一微信身份。</div>}

        {selectedImages.length ? <>
          <div className="ai-image-toolbar"><strong>本次已选 {selectedImages.length} 张</strong><button className="text-button" type="button" onClick={clearImages}>清空图片</button></div>
          <div className="ai-selected-strip">
            {localImages.map((item) => <div className="ai-selected-chip" key={item.id}><div className="thumb" style={{ backgroundImage: `url(${item.dataUrl})` }} /><button type="button" onClick={() => setLocalImages((current) => current.filter((image) => image.id !== item.id))}>×</button><small>{item.name}</small></div>)}
            {selectedCloudImages.map((item) => <div className="ai-selected-chip" key={item.fileID}><div className="thumb" style={{ backgroundImage: `url(${item.url})` }} /><button type="button" onClick={() => toggleCloudImage(item.fileID)}>×</button><small>{item.name}</small></div>)}
          </div>
        </> : null}

        {selectedCloudFileIDs.length ? <div className="purchase-handoff"><p><strong>贡献数据可返还 AI 额度</strong>只有你另行明确授权的云图才进入训练/产品改进候选；提交后先做内容去重和质量审核，审核通过才发赠送额度。</p><div className="inline-actions"><button className="button secondary" type="button" onClick={() => setContributionOpen(true)}>贡献所选云图</button>{selectedCloudFileIDs.some((id) => contributedFileIDs.includes(id)) ? <button className="text-button" type="button" onClick={() => void revokeSelectedContribution()}>撤回训练授权</button> : null}</div></div> : null}
        {contributionMessage ? <p role="status">{contributionMessage}</p> : null}
        {imageMessage ? <p role="status">{imageMessage}</p> : null}

        <div className="purchase-handoff" id="ai-purchase"><p><strong>额度不足？</strong>Web 只负责使用与展示额度；付费统一由同一微信身份的小程序虚拟支付承接，支付成功后 Web 刷新即生效。</p><Link className="button secondary" href="/sync#purchase">额度与购买</Link></div>
      </aside>

      <section className="panel-card ai-chat-panel">
        <div className="ai-suggestions">{promptSuggestions.map((prompt) => <button key={prompt} type="button" onClick={() => setQuestion(prompt)}>{prompt}</button>)}</div>
        <div className="ai-messages" aria-live="polite">
          {!messages.length && <div className="ai-empty"><strong>可以只聊天，也可以一次选择多张显微图片</strong><p>多图分析会先比较共同点与差异，再给出可验证的下一步。</p></div>}
          {messages.map((message) => <article className={`ai-message ${message.role}`} key={message.id}><span>{message.role === "user" ? "你" : message.role === "assistant" ? "AI 生成 · 请核验" : "服务提示"}</span><p>{message.text}</p></article>)}
          {busy && <article className="ai-message assistant"><span>AI</span><p>{selectedImages.length ? `正在分析你主动选择的 ${selectedImages.length} 张显微图片……` : "正在基于你选择的文字上下文整理……"}</p></article>}
        </div>
        <form className="ai-composer" onSubmit={submit}>
          <textarea value={question} onChange={(event) => setQuestion(event.target.value)} rows={4} maxLength={4000} placeholder={selectedImages.length ? "可留空直接识图，也可以补充问题，例如：比较这些视野的共同点、差异和汇合度范围。" : "问实验记录、异常信息缺口、下一步观察，或让 AI 整理 Protocol 草案……"} />
          <div><small>{question.length}/4000 · AI 输出不会自动写回原始记录</small><button className="button primary" type="submit" disabled={busy || (!question.trim() && !selectedImages.length)}>{busy ? "处理中…" : selectedImages.length ? `发送 ${selectedImages.length} 张图片给 AI` : "发送给 AI"}</button></div>
        </form>
      </section>
    </section>

    {guideOpen ? <div className="coachmark" role="dialog" aria-modal="true" aria-label="AI 识图说明"><div className="coachmark-card"><h2>AI 识图现在更直接</h2><p>先在“跨端同步”开启一次 AI 识图授权。之后你主动选择图片并点击“发送给 AI”，就代表本次发送，不再重复勾选确认。一次最多 8 张；训练/产品改进授权完全独立，默认关闭。AI credits 按实际模型 token 用量结算，而不是固定按“问一次”扣费。</p><div className="coachmark-actions"><button className="button secondary" type="button" onClick={() => setGuideOpen(false)}>这次关闭</button><button className="button primary" type="button" onClick={() => { window.localStorage.setItem(GUIDE_KEY, "1"); setGuideOpen(false); }}>关闭后不再提示</button></div></div></div> : null}

    {contributionOpen ? <div className="coachmark" role="dialog" aria-modal="true" aria-label="训练贡献授权"><div className="coachmark-card"><h2>贡献所选云图并申请 AI 额度返还</h2><p>仅本次明确选择的 {selectedCloudFileIDs.length} 张云图会加入模型训练/产品改进候选。普通同步、普通 AI 分析和此授权互不等同。提交后会先按图片内容哈希去重并进入质量审核；审核通过后每张合格图片预计可获得最多 {usage?.aiCreditPolicy?.trainingRewardPerImage ?? 2} 个赠送 credits。重复上传同一内容不会重复领奖，授权可撤回。</p><div className="coachmark-actions"><button className="button secondary" type="button" disabled={contributionBusy} onClick={() => setContributionOpen(false)}>取消</button><button className="button primary" type="button" disabled={contributionBusy} onClick={() => void contributeSelected()}>{contributionBusy ? "处理中…" : "同意贡献并提交审核"}</button></div></div></div> : null}
  </>;
}
