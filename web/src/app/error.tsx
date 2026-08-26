"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="system-page"><span className="system-mark">!</span><h1>这条实验链暂时没有加载成功</h1><p>本地数据仍保留。你可以重试，或返回工作台继续其他操作。</p><button className="button primary" type="button" onClick={reset}>重新加载</button></main>;
}
