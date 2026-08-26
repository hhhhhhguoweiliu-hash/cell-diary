import Link from "next/link";

export default function NotFound() {
  return <main className="system-page"><span className="system-mark">404</span><h1>没有找到这条实验记录</h1><p>它可能尚未同步、已撤回分享，或链接已经失效。</p><Link className="button primary" href="/">返回工作台</Link></main>;
}
