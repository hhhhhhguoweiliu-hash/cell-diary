"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useData } from "@/components/data-provider";
import { PageHeader } from "@/components/ui";
import { buildAssistantContext } from "@/lib/ai-context";

type ChatMessage = { id: string; role: "user" | "assistant"; text: string };

const promptSuggestions = [
  "总结这批细胞最近几次记录里真正发生了什么变化，并指出证据缺口。",
  "基于现有记录，下一次最值得补充哪些观察或对照？",
  "把当前经验整理成一个 Protocol 草案，但不要替我编造具体参数。",
  "把同行建议、实际行动和 Outcome 分开总结，哪些结论现在还不能下？",
];

export default function AiAssistantPage() {
  const { state } = useData();
  const [cellId, setCellId] = useState("");
  const [helpCaseId, setHelpCaseId] = useState("");
  const [protocolId, setProtocolId] = useState("");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);

  const context = useMemo(
    () => buildAssistantContext(state, { cellId: cellId || undefined, helpCaseId: helpCaseId || undefined, protocolId: protocolId || undefined }),
    [cellId, helpCaseId, protocolId, state],
  );

  useEffect(() => {
    let active = true;
    fetch("/api/ai", { cache: "no-store" })
      .then((response) => response.json())
      .then((payload: { configured?: boolean }) => { if (active) setConfigured(Boolean(payload.configured)); })
      .catch(() => { if (active) setConfigured(false); });
    return () => { active = false; };
  }, []);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const text = question.trim();
    if (!text || busy) return;
    const userMessage: ChatMessage = { id: `user-${Date.now()}`, role: "user", text };
    setMessages((current) => [...current, userMessage]);
    setQuestion("");
    setBusy(true);
    try {
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text, context }),
      });
      const payload = await response.json() as { success?: boolean; answer?: string; error?: string };
      let answer = payload.answer ?? "AI 暂时没有返回可用文本。";
      if (!response.ok || !payload.success) {
        answer = payload.error === "AI_NOT_CONFIGURED"
          ? "AI 页面和上下文保护已经接好，但服务器还没有配置模型 API Key / Model。配置完成后这里会直接调用真实模型；现在不会把实验内容发送到任何第三方 AI。"
          : `AI 请求暂时失败（${payload.error ?? `HTTP ${response.status}`}）。实验记录本身没有被修改。`;
      }
      setMessages((current) => [...current, { id: `assistant-${Date.now()}`, role: "assistant", text: answer }]);
    } catch {
      setMessages((current) => [...current, { id: `assistant-${Date.now()}`, role: "assistant", text: "AI 服务暂时不可达。你的本地 Cell / Record 没有受到影响。" }]);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageHeader
      eyebrow="AI × CELL × PROTOCOL"
      title="AI 科研助手"
      description="让 AI 读你主动选择的实验上下文，而不是把整套实验数据无差别上传。它负责整理、追问与生成草案；原始记录和最终判断仍由你掌握。"
      action={<span className={`ai-status ${configured ? "ready" : ""}`}>{configured === null ? "检测 AI…" : configured ? "AI 已配置" : "AI 待配置"}</span>}
    />

    <section className="ai-layout">
      <aside className="panel-card ai-context-panel">
        <span className="card-kicker">CONTEXT CONTROL</span>
        <h2>这次允许 AI 看什么</h2>
        <p className="muted">只发送下面主动选择的文字与结构化记录。显微图片、TIFF、图片 URL 默认不发送。</p>
        <label className="field-label">Cell
          <select value={cellId} onChange={(event) => setCellId(event.target.value)}>
            <option value="">不发送 Cell</option>
            {state.cells.map((cell) => <option value={cell.id} key={cell.id}>{cell.displayName} · {cell.cellLine}</option>)}
          </select>
        </label>
        <label className="field-label">Help Case
          <select value={helpCaseId} onChange={(event) => setHelpCaseId(event.target.value)}>
            <option value="">不发送 Help Case</option>
            {state.helpCases.map((item) => <option value={item.id} key={item.id}>{item.question}</option>)}
          </select>
        </label>
        <label className="field-label">Protocol
          <select value={protocolId} onChange={(event) => setProtocolId(event.target.value)}>
            <option value="">不发送 Protocol</option>
            {state.protocols.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}
          </select>
        </label>
        <details className="context-preview">
          <summary>查看将发送的文字上下文</summary>
          <pre>{context}</pre>
        </details>
        <div className="privacy-callout"><strong>默认不发图片</strong><span>以后增加 AI 看图时，也必须由用户单独选择图片并授权，不能因为进入 AI 页面自动上传。</span></div>
      </aside>

      <section className="panel-card ai-chat-panel">
        <div className="ai-suggestions">
          {promptSuggestions.map((prompt) => <button key={prompt} type="button" onClick={() => setQuestion(prompt)}>{prompt}</button>)}
        </div>
        <div className="ai-messages" aria-live="polite">
          {!messages.length && <div className="ai-empty"><strong>先选上下文，再问一个具体问题</strong><p>例如：把最近 3 次观察按“事实 / 推测 / 下一步验证”整理出来。</p></div>}
          {messages.map((message) => <article className={`ai-message ${message.role}`} key={message.id}><span>{message.role === "user" ? "你" : "AI"}</span><p>{message.text}</p></article>)}
          {busy && <article className="ai-message assistant"><span>AI</span><p>正在基于你选择的上下文整理……</p></article>}
        </div>
        <form className="ai-composer" onSubmit={submit}>
          <textarea value={question} onChange={(event) => setQuestion(event.target.value)} rows={4} maxLength={4000} placeholder="问实验记录、异常信息缺口、下一步观察，或让 AI 整理 Protocol 草案……" />
          <div><small>{question.length}/4000 · AI 输出不会自动写回原始记录</small><button className="button primary" type="submit" disabled={busy || !question.trim()}>{busy ? "处理中…" : "发送给 AI"}</button></div>
        </form>
      </section>
    </section>
  </>;
}
