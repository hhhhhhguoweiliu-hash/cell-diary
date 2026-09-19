"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useData } from "@/components/data-provider";
import { PageHeader } from "@/components/ui";
import { communityError, communityShareText, communityKinds, communityRequest, communityStarters, type CommunityFeed, type CommunityKind, type CommunityPost, type CommunityThread } from "@/lib/community";

const date = (value: number) => new Date(value).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
const DRAFT_KEY = "cell_diary_community_draft_v1";
function useRequestId() {
  const previous = useRef({ signature: "", id: "" });
  const make = (value: unknown) => {
    const signature = JSON.stringify(value);
    if (signature !== previous.current.signature) previous.current = { signature, id: crypto.randomUUID() };
    return previous.current.id;
  };
  return { make, reset: () => { previous.current = { signature: "", id: "" }; } };
}
async function sharePost(post: CommunityPost) {
  const url = `${window.location.origin}/community/${post.id}`;
  if (navigator.share) {
    try { await navigator.share({ title: communityShareText(post), text: `${communityShareText(post)}\n${communityKinds[post.kind]} · ${post.topic || "细胞培养"}`, url }); return "已打开系统分享"; }
    catch (error) { if (error instanceof Error && error.name === "AbortError") return "已取消分享"; }
  }
  await navigator.clipboard.writeText(`${communityShareText(post)}\n${url}`);
  return "链接已复制，可发给同学；对方无需登录即可阅读";
}
function PostCard({ post }: { post: CommunityPost }) {
  const [notice, setNotice] = useState("");
  return <article className="panel-card community-post">
    <header><span className="community-kind">{communityKinds[post.kind]}</span><time dateTime={new Date(post.createdAt).toISOString()}>{date(post.createdAt)}</time></header>
    <div className="community-author">{post.author}{post.topic && <> · #{post.topic}</>}</div>
    <h2><Link href={`/community/${post.id}`}>{post.title}</Link></h2>
    {post.aiGenerated && <p className="community-ai-label">作者声明：含 AI 生成内容 · 请核验</p>}
    <p className="community-body">{post.body.length > 220 ? `${post.body.slice(0, 220)}…` : post.body}</p>
    <div className="form-actions"><Link className="button secondary" href={`/community/${post.id}`}>{post.replyCount ? `${post.replyCount} 条回复 · 继续交流` : "还没有回复 · 帮他看看"}</Link><button className="button secondary" onClick={() => void sharePost(post).then(setNotice).catch(() => setNotice("复制失败，请打开内容后复制浏览器地址。"))}>分享给同学</button></div>
    {notice && <p role="status">{notice}</p>}
  </article>;
}
export function CommunityBoard() {
  const { state } = useData();
  const router = useRouter();
  const [feed, setFeed] = useState<CommunityFeed | null>(null);
  const [filter, setFilter] = useState("all"), [topicFilter, setTopicFilter] = useState("");
  const [search, setSearch] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [open, setOpen] = useState(false), [kind, setKind] = useState<CommunityKind>("question");
  const [title, setTitle] = useState(""), [body, setBody] = useState(""), [topic, setTopic] = useState("");
  const [consent, setConsent] = useState(false), [sending, setSending] = useState(false), [notice, setNotice] = useState("");
  const [showDrafts, setShowDrafts] = useState(false);
  const [aiGenerated, setAiGenerated] = useState(false);
  const requestId = useRequestId();
  const requestSequence = useRef({ value: 0 }), submitLock = useRef(false);
  const load = useCallback(async (cursor = "") => {
    const sequence = ++requestSequence.current.value;
    setBusy(true); setError("");
    try {
      const next = await communityRequest<CommunityFeed>({ action: "list", cursor, kind: filter in communityKinds ? filter : "", unanswered: filter === "unanswered", mine: filter === "mine", topic: topicFilter });
      if (sequence === requestSequence.current.value) setFeed(previous => ({ ...next, items: cursor ? [...(previous?.items || []), ...next.items] : next.items }));
    } catch (cause) { if (sequence === requestSequence.current.value) setError(communityError(cause)); }
    finally { if (sequence === requestSequence.current.value) setBusy(false); }
  }, [filter, topicFilter]);
  useEffect(() => {
    let active = true; const sequence = requestSequence.current;
    queueMicrotask(() => { if (active) void load(); });
    return () => { active = false; sequence.value++; };
  }, [load]);
  function openComposer() {
    setOpen(true); setConsent(false);
    if (title || body) return;
    try {
      const raw = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      if (raw && typeof raw.kind === "string" && Object.hasOwn(communityKinds, raw.kind) && typeof raw.title === "string" && typeof raw.body === "string") {
        setAiGenerated(raw.aiGenerated === true); setKind(raw.kind); setTitle(raw.title.slice(0, 100)); setBody(raw.body.slice(0, 1800)); setTopic(String(raw.topic || "").slice(0, 40));
      }
    } catch { setNotice("本机草稿无法读取，原内容未覆盖。"); }
  }
  function saveDraft() {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ kind, title, body, topic, aiGenerated })); setNotice("草稿已保存在当前浏览器，尚未公开。"); }
    catch { setNotice("浏览器无法保存草稿，请先复制正文留存。"); }
  }
  async function publish(event: FormEvent) {
    event.preventDefault(); if (!consent || submitLock.current) return;
    submitLock.current = true; setSending(true); setNotice("");
    const content = { kind, title, body, topic, aiGenerated };
    try {
      const result = await communityRequest<{ id: string }>({ action: "publish", ...content, publishConsent: true, requestId: requestId.make(content) });
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* publication succeeded even if draft cleanup is unavailable */ }
      router.push(`/community/${result.id}`);
    } catch (cause) { setNotice(communityError(cause)); submitLock.current = false; setSending(false); }
  }
  return <>
    <PageHeader eyebrow="一起把实验经历讲清楚" title="实验交流社区" description="聊聊遇到的问题，交换做法，也回来告诉大家后来怎样了。" action={<button className="button primary" onClick={openComposer}>发起交流</button>} />
    <div className="community-intro panel-card"><strong>带着真实问题来，也带走一段有用的经验</strong><p>公开内容可以直接分享给同学。发布和回复需要连接小程序；不会自动公开你的实验记录，也不要求购买额度。</p><Link href="/sync?returnTo=community">{feed?.linked ? "已连接 · 管理账号" : "连接小程序后参与交流"}</Link></div>
    {open && <form className="panel-card community-composer" onSubmit={publish}>
      <div className="community-composer-head"><h2>发起一次交流</h2><button className="button secondary" type="button" onClick={() => setOpen(false)}>收起</button></div>
      <label className="field-label">内容类型<select value={kind} onChange={event => setKind(event.target.value as CommunityKind)}>{Object.entries(communityKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="field-label">标题<input required maxLength={100} value={title} onChange={event => setTitle(event.target.value)} placeholder="把你希望讨论的问题写具体" /></label>
      <label className="field-label">细胞名称或话题（可选）<input maxLength={40} value={topic} onChange={event => setTopic(event.target.value)} placeholder="便于有相关经验的人找到" /></label>
      <label className="field-label">正文<textarea required maxLength={1800} rows={9} value={body} onChange={event => setBody(event.target.value)} placeholder={communityStarters[kind]} /></label>
      <p className="small-muted">{body.length}/1800 字。先说明观察事实，再说明判断；同行经验需结合你的实验条件复核。目前支持文字交流，图片仍保留在你的原记录中。</p>
      <label className="community-consent"><input type="checkbox" checked={aiGenerated} onChange={event => setAiGenerated(event.target.checked)} />包含 AI 生成或改写的内容</label><p className="small-muted">使用 AI 生成或改写时请主动声明；发布后会显示标识，分享时也会保留。未标识不代表内容已经核实。</p>
      <label className="community-consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />我确认只公开以上文字，已去除未经授权的个人和课题组信息。其他记录和图片不会一起公开。</label>
      <div className="form-actions"><button type="button" className="button secondary" onClick={saveDraft}>保存本机草稿</button><button className="button primary" disabled={!feed?.linked || !consent || !title.trim() || !body.trim() || sending}>{sending ? "检查并发布中…" : "确认公开发布"}</button></div>
    </form>}
    {notice && <p className="community-notice" role="status">{notice}</p>}
    <div className="community-filter" aria-label="交流内容筛选">{[["all", "最新交流"], ["unanswered", "等你帮看"], ["mine", "我发布的"], ...Object.entries(communityKinds)].map(([value, label]) => <button key={value} className={filter === value ? "active" : ""} onClick={() => setFilter(value)}>{label}</button>)}</div>
    <form className="community-search" onSubmit={event => { event.preventDefault(); setTopicFilter(search.trim()); }}><label className="field-label">按细胞名称或话题查找<input value={search} maxLength={40} onChange={event => setSearch(event.target.value)} placeholder="输入完整话题名称" /></label><button className="button secondary">查找</button>{topicFilter && <button type="button" className="button secondary" onClick={() => { setSearch(""); setTopicFilter(""); }}>清除</button>}</form>
    {error && <div className="community-notice" role="alert">{error}<button className="button secondary" onClick={() => void load()}>重试</button></div>}
    <section className="community-feed" aria-busy={busy}>{feed?.items.map(post => <PostCard key={post.id} post={post} />)}</section>
    {busy && <p role="status">正在读取交流…</p>}
    {!busy && !error && feed && !feed.items.length && <div className="panel-card community-empty"><strong>这里还没有交流内容</strong><p>可以从一个具体的问题，或一次后来有了结果的经历开始。</p><button className="button secondary" onClick={openComposer}>写第一条交流</button></div>}
    {feed?.cursor && <button className="button secondary" disabled={busy} onClick={() => void load(feed.cursor)}>查看更多</button>}
    {!!state.communityPosts?.length && <section className="panel-card community-local-drafts"><h2>以前保存在本机的内容</h2><p>这些内容仍只在本浏览器。选择载入后，需要你重新确认才会公开。</p><button className="button secondary" onClick={() => setShowDrafts(!showDrafts)}>{showDrafts ? "收起" : "查看本机草稿"}</button>{showDrafts && state.communityPosts.map(post => <div key={post.id}><span>{post.title}</span><button className="button secondary" onClick={() => { setAiGenerated(false); setKind(post.kind); setTitle(post.title.slice(0, 100)); setBody(post.body.slice(0, 1800)); setTopic((post.tags[0] || "").slice(0, 40)); setConsent(false); setOpen(true); }}>载入为草稿</button></div>)}</section>}
  </>;
}

export function CommunityPostView({ postId }: { postId: string }) {
  const [thread, setThread] = useState<CommunityThread | null>(null), [error, setError] = useState("");
  const [reply, setReply] = useState(""), [busy, setBusy] = useState(false), [notice, setNotice] = useState("");
  const [consent, setConsent] = useState(false);
  const [aiGenerated, setAiGenerated] = useState(false);
  const requestId = useRequestId(), submitLock = useRef(false), requestSequence = useRef({ value: 0 });
  const load = useCallback(async (cursor = "") => {
    const sequence = ++requestSequence.current.value;
    try {
      const next = await communityRequest<CommunityThread>({ action: "get", postId, cursor });
      if (sequence !== requestSequence.current.value) return;
      setThread(previous => ({ ...next, replies: cursor ? [...(previous?.replies || []), ...next.replies] : next.replies })); setError("");
    } catch (cause) { if (sequence === requestSequence.current.value) { setThread(null); setError(communityError(cause)); } }
  }, [postId]);
  useEffect(() => { let active = true; const sequence = requestSequence.current; queueMicrotask(() => { if (active) void load(); }); return () => { active = false; sequence.value++; }; }, [load]);
  async function sendReply(event: FormEvent) {
    event.preventDefault(); if (submitLock.current || !consent) return;
    submitLock.current = true; setBusy(true); setNotice("");
    try {
      await communityRequest({ action: "reply", postId, body: reply, aiGenerated, publishConsent: true, requestId: requestId.make({ postId, reply, aiGenerated }) });
      requestId.reset(); setAiGenerated(false); setReply(""); setConsent(false); setNotice("回复已发布。感谢你补充经验。"); await load();
    } catch (cause) { setNotice(communityError(cause)); }
    finally { submitLock.current = false; setBusy(false); }
  }
  async function withdraw() {
    if (!window.confirm("撤回后，原分享链接将不可访问。这不会删除你的原始实验记录。确认撤回？")) return;
    setBusy(true);
    try { await communityRequest({ action: "withdraw", postId }); setThread(null); setError("作者已撤回这条内容。"); }
    catch (cause) { setNotice(communityError(cause)); } finally { setBusy(false); }
  }
  async function withdrawReply(replyId: string) {
    if (!window.confirm("确认撤回这条回复？")) return;
    try { await communityRequest({ action: "withdrawReply", replyId }); await load(); }
    catch (cause) { setNotice(communityError(cause)); }
  }
  async function report() {
    const reason = window.prompt("请简要说明举报原因（最多 300 字）。举报只会交给维护者，不会公开。");
    if (!reason?.trim()) return;
    try { await communityRequest({ action: "report", postId, reason: reason.slice(0, 300) }); setNotice("举报已记录，等待维护者处理。"); }
    catch (cause) { setNotice(communityError(cause)); }
  }
  return <>
    <Link href="/community">← 返回实验交流社区</Link>
    {error && <div className="panel-card" role="alert"><p>{error}</p><button className="button secondary" onClick={() => void load()}>重新读取</button></div>}
    {!thread && !error && <p role="status">正在读取这段交流…</p>}
    {thread && <>
      <article className="panel-card community-thread"><span className="community-kind">{communityKinds[thread.post.kind]}</span><h1>{thread.post.title}</h1><p className="community-author">{thread.post.author} · {date(thread.post.createdAt)}{thread.post.topic && <> · #{thread.post.topic}</>}</p>{thread.post.aiGenerated && <p className="community-ai-label">作者声明：含 AI 生成内容 · 请核验</p>}<p className="community-body">{thread.post.body}</p><div className="form-actions"><button className="button primary" onClick={() => void sharePost(thread.post).then(setNotice).catch(() => setNotice("请复制浏览器地址分享。"))}>分享这段交流</button>{thread.post.isOwner && <button disabled={busy} className="button secondary" onClick={() => void withdraw()}>撤回内容</button>}{thread.linked && <button className="button secondary" onClick={() => void report()}>举报</button>}</div></article>
      <section className="panel-card community-thread"><h2>一起交流 · {thread.post.replyCount} 条回复</h2>{!thread.replies.length && <p>还没有回复。可以补充自己的观察，或询问缺少的实验条件。</p>}{thread.replies.map(item => <article className="community-comment" key={item.id}><strong>{item.author}</strong>{item.aiGenerated && <p className="community-ai-label">作者声明：含 AI 生成内容 · 请核验</p>}<p className="community-body">{item.body}</p><time>{date(item.createdAt)}</time>{item.isOwner && <button className="button secondary" onClick={() => void withdrawReply(item.id)}>撤回回复</button>}</article>)}{thread.cursor && <button className="button secondary" onClick={() => void load(thread.cursor)}>更多回复</button>}
        {thread.linked ? <form onSubmit={sendReply}><label className="field-label">补充经验或追问<textarea required maxLength={600} rows={4} value={reply} onChange={event => setReply(event.target.value)} placeholder="说明你的条件和依据；也欢迎作者补充后续结果。" /></label><label className="community-consent"><input type="checkbox" checked={aiGenerated} onChange={event => setAiGenerated(event.target.checked)} />包含 AI 生成或改写的内容</label><p className="small-muted">使用 AI 生成或改写时请主动声明；发布后会显示标识，分享时也会保留。未标识不代表内容已经核实。</p>
      <label className="community-consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />确认公开这段回复</label><button className="button primary" disabled={busy || !reply.trim() || !consent}>{busy ? "正在发布…" : "发布回复"}</button></form> : <p>可以直接阅读；想参与讨论，请先 <Link href="/sync?returnTo=community">连接小程序</Link>，再回到本页。</p>}
      </section>
      <aside className="panel-card community-thread"><strong>你也遇到过类似情况？</strong><p>先保存自己的观察和操作，再来交流。别人的经验不等于你这次实验的确定结论。</p><Link className="button secondary" href="/microscopy-import">开始整理我的记录</Link></aside>
    </>}
    {notice && <p className="community-notice" role="status">{notice}</p>}
  </>;
}
