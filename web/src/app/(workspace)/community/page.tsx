"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import { useData } from "@/components/data-provider";
import { PageHeader, StatusBadge, VisibilityBadge, formatDate } from "@/components/ui";
import type { CommunityPostKind } from "@/domain/models";

const kindLabels: Record<CommunityPostKind, string> = {
  question: "求助讨论",
  experience: "经验分享",
  protocol: "Protocol",
  result: "结果复盘",
};

export default function CommunityPage() {
  const { state, publishCommunityPost, commentCommunityPost } = useData();
  const [composerOpen, setComposerOpen] = useState(false);
  const [kind, setKind] = useState<CommunityPostKind>("experience");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState("");
  const [visibility, setVisibility] = useState<"lab" | "public">("lab");
  const [linkedCellId, setLinkedCellId] = useState("");
  const [linkedHelpCaseId, setLinkedHelpCaseId] = useState("");
  const [linkedProtocolId, setLinkedProtocolId] = useState("");
  const [filter, setFilter] = useState<"all" | CommunityPostKind>("all");
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  const posts = useMemo(() => [...(state.communityPosts ?? [])]
    .filter((post) => filter === "all" || post.kind === filter)
    .sort((a, b) => b.updatedAt - a.updatedAt), [filter, state.communityPosts]);

  function authorName(userId: string) {
    return state.users.find((user) => user.id === userId)?.displayName ?? "显微日记用户";
  }

  function submitPost(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || !body.trim()) return;
    publishCommunityPost({
      kind,
      title,
      body,
      tags: tags.split(/[，,\s]+/).filter(Boolean),
      visibility,
      linkedCellId: linkedCellId || undefined,
      linkedHelpCaseId: linkedHelpCaseId || undefined,
      linkedProtocolId: linkedProtocolId || undefined,
    });
    setTitle(""); setBody(""); setTags(""); setLinkedCellId(""); setLinkedHelpCaseId(""); setLinkedProtocolId("");
    setComposerOpen(false);
  }

  function submitComment(event: FormEvent, postId: string) {
    event.preventDefault();
    const text = commentDrafts[postId]?.trim();
    if (!text) return;
    commentCommunityPost(postId, text);
    setCommentDrafts((current) => ({ ...current, [postId]: "" }));
  }

  return <>
    <PageHeader
      eyebrow="PEOPLE × EXPERIENCE × PROTOCOL"
      title="实验交流社区"
      description="把求助、经验、Protocol 和真实 Outcome 放在同一个知识网络里。不是只发一张图，而是让别人能看到上下文和后来怎么样了。"
      action={<button className="button primary" type="button" onClick={() => setComposerOpen((value) => !value)}>{composerOpen ? "收起" : "发布内容"}</button>}
    />

    <div className="beta-boundary"><strong>Beta 边界</strong><span>现在发帖和评论先保存在当前浏览器，方便把产品流程做完整且不引入新的付费后端。真正跨用户实时同步会在统一账号与共享后端接通后开启；现有帖子 ID 和关联关系会保留迁移。</span></div>

    {composerOpen && <form className="panel-card community-composer" onSubmit={submitPost}>
      <div className="community-composer-head"><div><span className="card-kicker">NEW POST</span><h2>把一次实验经验讲完整</h2></div><select value={kind} onChange={(event) => setKind(event.target.value as CommunityPostKind)}>{Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
      <label className="field-label">标题<input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="例如：ARPE-19 传代后局部圆缩，我最后是怎么处理的" /></label>
      <label className="field-label">正文<textarea value={body} maxLength={3000} rows={6} onChange={(event) => setBody(event.target.value)} placeholder="写观察事实、你做了什么、哪些只是猜测，以及后续结果……" /></label>
      <div className="community-grid">
        <label className="field-label">标签<input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="ARPE-19, 传代, 形态" /></label>
        <label className="field-label">可见范围<select value={visibility} onChange={(event) => setVisibility(event.target.value as "lab" | "public")}><option value="lab">课题组</option><option value="public">公开（迁移后生效）</option></select></label>
        <label className="field-label">关联 Cell<select value={linkedCellId} onChange={(event) => setLinkedCellId(event.target.value)}><option value="">不关联</option>{state.cells.map((cell) => <option key={cell.id} value={cell.id}>{cell.displayName}</option>)}</select></label>
        <label className="field-label">关联 Help Case<select value={linkedHelpCaseId} onChange={(event) => setLinkedHelpCaseId(event.target.value)}><option value="">不关联</option>{state.helpCases.map((item) => <option key={item.id} value={item.id}>{item.question}</option>)}</select></label>
        <label className="field-label">关联 Protocol<select value={linkedProtocolId} onChange={(event) => setLinkedProtocolId(event.target.value)}><option value="">不关联</option>{state.protocols.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      </div>
      <div className="form-actions"><small>发布不会自动公开你的其他 Cell / Record。</small><button className="button primary" type="submit" disabled={!title.trim() || !body.trim()}>保存帖子</button></div>
    </form>}

    <section className="community-filter" aria-label="社区筛选">
      <button className={filter === "all" ? "active" : ""} type="button" onClick={() => setFilter("all")}>全部</button>
      {(Object.keys(kindLabels) as CommunityPostKind[]).map((value) => <button className={filter === value ? "active" : ""} type="button" key={value} onClick={() => setFilter(value)}>{kindLabels[value]}</button>)}
    </section>

    <section className="community-feed">
      {!posts.length && <div className="panel-card community-empty"><strong>还没有本机社区帖子</strong><p>可以先发布一条经验，或者从下面已经积累的 Help / Protocol 知识继续。</p></div>}
      {posts.map((post) => {
        const comments = (state.communityComments ?? []).filter((comment) => comment.postId === post.id);
        const cell = post.linkedCellId ? state.cells.find((item) => item.id === post.linkedCellId) : undefined;
        const help = post.linkedHelpCaseId ? state.helpCases.find((item) => item.id === post.linkedHelpCaseId) : undefined;
        const protocol = post.linkedProtocolId ? state.protocols.find((item) => item.id === post.linkedProtocolId) : undefined;
        return <article className="panel-card community-post" key={post.id}>
          <header><div><span className="community-kind">{kindLabels[post.kind]}</span><VisibilityBadge visibility={post.visibility} /></div><time>{formatDate(post.createdAt)}</time></header>
          <div className="community-author">{authorName(post.authorUserId)}</div>
          <h2>{post.title}</h2><p className="community-body">{post.body}</p>
          {!!post.tags.length && <div className="community-tags">{post.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div>}
          <div className="community-links">
            {cell && <Link href={`/cells/${cell.id}`}>Cell · {cell.displayName}</Link>}
            {help && <Link href={`/help/${help.id}`}>Help · {help.question}</Link>}
            {protocol && <Link href="/protocols">Protocol · {protocol.title}</Link>}
          </div>
          <section className="comment-list">
            {comments.map((comment) => <div className="community-comment" key={comment.id}><strong>{authorName(comment.authorUserId)}</strong><span>{comment.body}</span><time>{formatDate(comment.createdAt)}</time></div>)}
          </section>
          <form className="comment-composer" onSubmit={(event) => submitComment(event, post.id)}><input value={commentDrafts[post.id] ?? ""} maxLength={800} onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.id]: event.target.value }))} placeholder="补充一个判断、经验或追问……" /><button type="submit" className="button secondary" disabled={!commentDrafts[post.id]?.trim()}>回复</button></form>
        </article>;
      })}
    </section>

    <section className="panel-card knowledge-bridge">
      <span className="card-kicker">EXISTING KNOWLEDGE</span><h2>社区不是第二套知识库</h2><p>下面这些 Help Case 和 Protocol 已经是可复用知识，社区只负责把人带到正确的上下文。</p>
      <div className="knowledge-grid">
        {state.helpCases.slice(0, 3).map((item) => <Link href={`/help/${item.id}`} key={item.id}><StatusBadge status={item.status} /><strong>{item.question}</strong><span>{item.contextSummary}</span></Link>)}
        {state.protocols.slice(0, 3).map((item) => <Link href="/protocols" key={item.id}><VisibilityBadge visibility={item.visibility} /><strong>{item.title}</strong><span>{item.summary}</span></Link>)}
      </div>
    </section>
  </>;
}
